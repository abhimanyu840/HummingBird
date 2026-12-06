"""Typed PromQL AST and recursive-descent parser with identifier and ReDoS guards."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Literal

from app.promql.lexer import PromQLError, Token, TokenType, tokenize

IDENTIFIER_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_.:-]*$")
MAX_IDENTIFIER_LENGTH = 256
MAX_REGEX_LENGTH = 256

_DURATION_MULTIPLIERS: dict[str, int] = {
    "s": 1,
    "m": 60,
    "h": 3600,
    "d": 86400,
    "w": 604800,
    "y": 31536000,
}

_DURATION_PART_RE = re.compile(r"(\d+)([smhdwy])")
_AGGREGATORS = frozenset({"sum", "avg", "min", "max", "quantile"})
_RANGE_FUNCTIONS = frozenset({"rate", "avg_over_time"})


def validate_identifier(name: str, kind: str = "identifier") -> str:
    """Validate metric or label identifier against strict allowlist."""
    if not name or len(name) > MAX_IDENTIFIER_LENGTH or not IDENTIFIER_RE.match(name):
        raise PromQLError(f"Invalid {kind} {name!r}")
    return name


def validate_regex(pattern: str) -> str:
    """Validate a PromQL =~ / !~ regex for length, syntax, and ReDoS patterns."""
    if len(pattern) > MAX_REGEX_LENGTH:
        raise PromQLError(
            f"Regex matcher exceeds maximum length of {MAX_REGEX_LENGTH} characters"
        )

    # Reject backreferences and named backreferences
    if re.search(r"\\[1-9]", pattern) or "(?P=" in pattern:
        raise PromQLError("Regex backreferences are not permitted")

    # Structural scan for nested quantifiers and adjacent quantifiers
    in_char_class = False
    escaped = False
    group_has_quantifier: list[bool] = []
    last_was_quantifier = False
    last_closed_group_had_quantifier = False

    i = 0
    n = len(pattern)
    while i < n:
        ch = pattern[i]
        if escaped:
            escaped = False
            last_was_quantifier = False
            last_closed_group_had_quantifier = False
            i += 1
            continue

        if ch == "\\":
            escaped = True
            last_was_quantifier = False
            last_closed_group_had_quantifier = False
            i += 1
            continue

        if ch == "[" and not in_char_class:
            in_char_class = True
            last_was_quantifier = False
            last_closed_group_had_quantifier = False
            i += 1
            continue

        if ch == "]" and in_char_class:
            in_char_class = False
            last_was_quantifier = False
            last_closed_group_had_quantifier = False
            i += 1
            continue

        if in_char_class:
            i += 1
            continue

        if ch == "(":
            group_has_quantifier.append(False)
            last_was_quantifier = False
            last_closed_group_had_quantifier = False
            i += 1
            continue

        if ch == ")":
            had_q = group_has_quantifier.pop() if group_has_quantifier else False
            if had_q and group_has_quantifier:
                group_has_quantifier[-1] = True
            last_closed_group_had_quantifier = had_q
            last_was_quantifier = False
            i += 1
            continue

        is_quant = False
        if ch in ("*", "+"):
            is_quant = True
            i += 1
        elif ch == "?":
            # Lazy quantifier modifier (e.g. *?, +?, ??) is allowed once on a quantifier
            if last_was_quantifier:
                last_was_quantifier = False
                last_closed_group_had_quantifier = False
                i += 1
                continue
            is_quant = True
            i += 1
        elif ch == "{":
            m = re.match(r"\{\d+(?:,\d*)?\}", pattern[i:])
            if m:
                is_quant = True
                i += len(m.group(0))
            else:
                last_was_quantifier = False
                last_closed_group_had_quantifier = False
                i += 1
                continue
        else:
            last_was_quantifier = False
            last_closed_group_had_quantifier = False
            i += 1
            continue

        if is_quant:
            if last_was_quantifier or last_closed_group_had_quantifier:
                raise PromQLError("Nested or stacked regex quantifiers are not permitted")
            if group_has_quantifier:
                group_has_quantifier[-1] = True
            last_was_quantifier = True
            last_closed_group_had_quantifier = False

    try:
        re.compile(pattern)
    except re.error as exc:
        raise PromQLError(f"Invalid regex pattern {pattern!r}: {exc}") from exc

    return pattern


def parse_duration_seconds(raw: str) -> int:
    """Parse a PromQL duration string (e.g. '5m', '1h30m') or numeric seconds into int >= 1."""
    cleaned = raw.strip()
    if not cleaned:
        raise PromQLError("Duration cannot be empty")

    if re.fullmatch(r"\d+(?:\.\d+)?", cleaned):
        secs = int(float(cleaned))
        if secs <= 0:
            raise PromQLError(f"Duration must be > 0, got {raw!r}")
        return secs

    total = 0
    pos = 0
    for match in _DURATION_PART_RE.finditer(cleaned):
        if match.start() != pos:
            raise PromQLError(f"Invalid duration {raw!r}")
        total += int(match.group(1)) * _DURATION_MULTIPLIERS[match.group(2)]
        pos = match.end()

    if pos != len(cleaned) or total <= 0:
        raise PromQLError(f"Invalid duration {raw!r}")
    return total


@dataclass(frozen=True)
class LabelMatcher:
    name: str
    op: Literal["=", "!=", "=~", "!~"]
    value: str


@dataclass(frozen=True)
class VectorSelector:
    metric_name: str | None
    matchers: tuple[LabelMatcher, ...] = ()


@dataclass(frozen=True)
class MatrixSelector:
    selector: VectorSelector
    range_seconds: int


@dataclass(frozen=True)
class CallExpr:
    func: Literal["rate", "avg_over_time"]
    arg: MatrixSelector


@dataclass(frozen=True)
class AggrExpr:
    op: Literal["sum", "avg", "min", "max", "quantile"]
    grouping: tuple[str, ...]
    expr: VectorSelector | CallExpr
    quantile: float | None = None


PromQLExpr = VectorSelector | MatrixSelector | CallExpr | AggrExpr


class _Parser:
    def __init__(self, tokens: list[Token]) -> None:
        self._tokens = tokens
        self._pos = 0

    def _peek(self, offset: int = 0) -> Token:
        idx = self._pos + offset
        if idx >= len(self._tokens):
            return self._tokens[-1]
        return self._tokens[idx]

    def _advance(self) -> Token:
        tok = self._tokens[self._pos]
        self._pos += 1
        return tok

    def _expect(self, kind: TokenType, msg: str | None = None) -> Token:
        tok = self._peek()
        if tok.kind != kind:
            raise PromQLError(
                msg or f"Expected {kind}, got {tok.kind} ({tok.value!r}) at {tok.pos}"
            )
        return self._advance()

    def parse(self) -> PromQLExpr:
        expr = self._parse_expr()
        if self._peek().kind != TokenType.EOF:
            tok = self._peek()
            raise PromQLError(f"Unexpected trailing token {tok.value!r} at position {tok.pos}")
        return expr

    def _parse_expr(self) -> PromQLExpr:
        tok = self._peek()
        if tok.kind == TokenType.IDENT:
            ident_lower = tok.value.lower()
            if ident_lower in _AGGREGATORS and (
                self._peek(1).kind == TokenType.LPAREN
                or (
                    self._peek(1).kind == TokenType.IDENT
                    and self._peek(1).value.lower() == "by"
                )
            ):
                return self._parse_aggr()
            if ident_lower in _RANGE_FUNCTIONS and self._peek(1).kind == TokenType.LPAREN:
                return self._parse_call()
        return self._parse_matrix_or_vector()

    def _parse_by_clause(self) -> tuple[str, ...]:
        self._expect(TokenType.IDENT)  # 'by'
        self._expect(TokenType.LPAREN, "Expected '(' after 'by'")
        labels: list[str] = []
        while self._peek().kind != TokenType.RPAREN:
            lbl_tok = self._expect(TokenType.IDENT, "Expected label name in 'by (...)'")
            lbl = validate_identifier(lbl_tok.value, kind="grouping label")
            if lbl == "tenant_id":
                raise PromQLError("tenant_id cannot be used in grouping clause")
            labels.append(lbl)
            if self._peek().kind == TokenType.COMMA:
                self._advance()
            elif self._peek().kind != TokenType.RPAREN:
                raise PromQLError(
                    f"Expected ',' or ')' in 'by (...)' at position {self._peek().pos}"
                )
        self._expect(TokenType.RPAREN)
        return tuple(labels)

    def _parse_aggr(self) -> AggrExpr:
        op_tok = self._advance()
        op_name = op_tok.value.lower()
        if op_name not in _AGGREGATORS:
            raise PromQLError(f"Unsupported aggregation operator {op_tok.value!r}")

        grouping: tuple[str, ...] = ()
        if self._peek().kind == TokenType.IDENT and self._peek().value.lower() == "by":
            grouping = self._parse_by_clause()

        self._expect(TokenType.LPAREN, f"Expected '(' after {op_name}")
        quantile_val: float | None = None
        if op_name == "quantile":
            q_tok = self._expect(
                TokenType.NUMBER,
                "quantile() requires a numeric parameter between 0 and 1 (exclusive)",
            )
            try:
                q_num = float(q_tok.value)
            except ValueError as exc:
                raise PromQLError(
                    f"Invalid quantile parameter {q_tok.value!r}"
                ) from exc
            if not math.isfinite(q_num) or not (0.0 < q_num < 1.0):
                raise PromQLError(
                    f"quantile() parameter must be strictly between 0 and 1, got {q_tok.value!r}"
                )
            quantile_val = q_num
            self._expect(TokenType.COMMA, "Expected ',' after quantile parameter")

        inner = self._parse_expr()
        if not isinstance(inner, (VectorSelector, CallExpr)):
            raise PromQLError(
                f"Aggregation {op_name}() expects a vector selector or range function call"
            )
        self._expect(TokenType.RPAREN, f"Expected ')' closing {op_name}(...)")

        if (
            not grouping
            and self._peek().kind == TokenType.IDENT
            and self._peek().value.lower() == "by"
        ):
            grouping = self._parse_by_clause()

        return AggrExpr(
            op=op_name,
            grouping=grouping,
            expr=inner,
            quantile=quantile_val,
        )  # type: ignore[arg-type]

    def _parse_call(self) -> CallExpr:
        fn_tok = self._advance()
        fn_name = fn_tok.value.lower()
        if fn_name not in _RANGE_FUNCTIONS:
            raise PromQLError(f"Unsupported function {fn_tok.value!r}")

        self._expect(TokenType.LPAREN, f"Expected '(' after {fn_name}")
        arg = self._parse_matrix_or_vector()
        if not isinstance(arg, MatrixSelector):
            raise PromQLError(f"{fn_name}() requires a range vector selector, e.g. metric[5m]")
        self._expect(TokenType.RPAREN, f"Expected ')' closing {fn_name}(...)")
        return CallExpr(func=fn_name, arg=arg)  # type: ignore[arg-type]

    def _parse_matrix_or_vector(self) -> VectorSelector | MatrixSelector:
        selector = self._parse_vector_selector()
        if self._peek().kind == TokenType.LBRACKET:
            self._advance()
            dur_tok = self._expect(TokenType.DURATION, "Expected range duration inside '[...]'")
            range_s = parse_duration_seconds(dur_tok.value)
            self._expect(TokenType.RBRACKET, "Expected ']' after range duration")
            return MatrixSelector(selector=selector, range_seconds=range_s)
        return selector

    def _parse_vector_selector(self) -> VectorSelector:
        metric_name: str | None = None
        if self._peek().kind == TokenType.IDENT:
            raw_name = self._advance().value
            metric_name = validate_identifier(raw_name, kind="metric name")

        matchers: list[LabelMatcher] = []
        if self._peek().kind == TokenType.LBRACE:
            self._advance()
            while self._peek().kind != TokenType.RBRACE:
                lbl_tok = self._expect(TokenType.IDENT, "Expected label name in matcher")
                lbl_name = validate_identifier(lbl_tok.value, kind="label name")
                if lbl_name == "tenant_id":
                    raise PromQLError("tenant_id matcher is not permitted")

                op_tok = self._peek()
                if op_tok.kind == TokenType.EQ:
                    op: Literal["=", "!=", "=~", "!~"] = "="
                elif op_tok.kind == TokenType.NEQ:
                    op = "!="
                elif op_tok.kind == TokenType.RE_EQ:
                    op = "=~"
                elif op_tok.kind == TokenType.RE_NEQ:
                    op = "!~"
                else:
                    raise PromQLError(
                        f"Expected matcher operator (=, !=, =~, !~), got {op_tok.value!r}"
                    )
                self._advance()

                val_tok = self._expect(TokenType.STRING, "Expected string literal in matcher")
                if op in ("=~", "!~"):
                    validate_regex(val_tok.value)

                if lbl_name == "__name__" and op == "=" and metric_name is None:
                    metric_name = validate_identifier(val_tok.value, kind="metric name")
                else:
                    matchers.append(LabelMatcher(name=lbl_name, op=op, value=val_tok.value))

                if self._peek().kind == TokenType.COMMA:
                    self._advance()
                elif self._peek().kind != TokenType.RBRACE:
                    raise PromQLError(
                        f"Expected ',' or '}}' in label matchers at position {self._peek().pos}"
                    )
            self._expect(TokenType.RBRACE)

        if metric_name is None and not matchers:
            raise PromQLError("Selector must specify a metric name or at least one label matcher")

        return VectorSelector(metric_name=metric_name, matchers=tuple(matchers))


def parse_promql(query: str) -> PromQLExpr:
    """Parse a PromQL query string into a typed AST."""
    if not query or not query.strip():
        raise PromQLError("PromQL query cannot be empty")
    tokens = tokenize(query)
    return _Parser(tokens).parse()


def parse_matchers(match_expr: str) -> VectorSelector:
    """Parse a Prometheus series match[] selector string into a VectorSelector."""
    expr = parse_promql(match_expr)
    if not isinstance(expr, VectorSelector):
        raise PromQLError(f"match[] must be a vector selector, got {type(expr).__name__}")
    return expr
