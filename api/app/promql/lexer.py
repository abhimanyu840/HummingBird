"""Pure-Python PromQL tokenizer."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


class PromQLError(ValueError):
    """Raised when PromQL lexing, parsing, validation, or compilation fails."""


class TokenType(StrEnum):
    IDENT = "IDENT"
    STRING = "STRING"
    DURATION = "DURATION"
    NUMBER = "NUMBER"
    LBRACE = "LBRACE"
    RBRACE = "RBRACE"
    LPAREN = "LPAREN"
    RPAREN = "RPAREN"
    LBRACKET = "LBRACKET"
    RBRACKET = "RBRACKET"
    COMMA = "COMMA"
    EQ = "EQ"
    NEQ = "NEQ"
    RE_EQ = "RE_EQ"
    RE_NEQ = "RE_NEQ"
    EOF = "EOF"


@dataclass(frozen=True)
class Token:
    kind: TokenType
    value: str
    pos: int


_SINGLE_CHAR_TOKENS: dict[str, TokenType] = {
    "{": TokenType.LBRACE,
    "}": TokenType.RBRACE,
    "(": TokenType.LPAREN,
    ")": TokenType.RPAREN,
    "[": TokenType.LBRACKET,
    "]": TokenType.RBRACKET,
    ",": TokenType.COMMA,
}

_DURATION_UNITS = frozenset({"s", "m", "h", "d", "w", "y"})


def _is_ident_start(ch: str) -> bool:
    return ch.isalpha() or ch in ("_", ":")


def _is_ident_char(ch: str) -> bool:
    return ch.isalnum() or ch in ("_", ".", ":", "-")


def tokenize(text: str) -> list[Token]:
    """Tokenize a PromQL expression into a list of Tokens ending with EOF."""
    tokens: list[Token] = []
    n = len(text)
    i = 0

    while i < n:
        ch = text[i]
        if ch.isspace():
            i += 1
            continue

        if ch in _SINGLE_CHAR_TOKENS:
            tokens.append(Token(_SINGLE_CHAR_TOKENS[ch], ch, i))
            i += 1
            continue

        if ch == "=":
            if i + 1 < n and text[i + 1] == "~":
                tokens.append(Token(TokenType.RE_EQ, "=~", i))
                i += 2
            else:
                tokens.append(Token(TokenType.EQ, "=", i))
                i += 1
            continue

        if ch == "!":
            if i + 1 < n and text[i + 1] == "=":
                tokens.append(Token(TokenType.NEQ, "!=", i))
                i += 2
                continue
            if i + 1 < n and text[i + 1] == "~":
                tokens.append(Token(TokenType.RE_NEQ, "!~", i))
                i += 2
                continue
            raise PromQLError(f"Unexpected character '!' at position {i}")

        if ch in ('"', "'"):
            quote = ch
            start = i
            i += 1
            buf: list[str] = []
            closed = False
            while i < n:
                c = text[i]
                if c == "\\":
                    if i + 1 >= n:
                        raise PromQLError(f"Unterminated escape in string at position {start}")
                    nxt = text[i + 1]
                    if nxt == "n":
                        buf.append("\n")
                    elif nxt == "t":
                        buf.append("\t")
                    elif nxt == "r":
                        buf.append("\r")
                    elif nxt in ("\\", '"', "'"):
                        buf.append(nxt)
                    else:
                        buf.append("\\" + nxt)
                    i += 2
                    continue
                if c == quote:
                    closed = True
                    i += 1
                    break
                buf.append(c)
                i += 1
            if not closed:
                raise PromQLError(f"Unterminated string literal at position {start}")
            tokens.append(Token(TokenType.STRING, "".join(buf), start))
            continue

        if ch.isdigit():
            start = i
            while i < n and text[i].isdigit():
                i += 1
            if i < n and text[i].lower() in _DURATION_UNITS:
                # Could be compound like 1h30m or simple like 5m
                while i < n and (text[i].isdigit() or text[i].lower() in _DURATION_UNITS):
                    i += 1
                tokens.append(Token(TokenType.DURATION, text[start:i], start))
                continue
            if i < n and text[i] == ".":
                i += 1
                if i >= n or not text[i].isdigit():
                    raise PromQLError(f"Invalid number literal at position {start}")
                while i < n and text[i].isdigit():
                    i += 1
            tokens.append(Token(TokenType.NUMBER, text[start:i], start))
            continue

        if _is_ident_start(ch):
            start = i
            i += 1
            while i < n and _is_ident_char(text[i]):
                i += 1
            tokens.append(Token(TokenType.IDENT, text[start:i], start))
            continue

        raise PromQLError(f"Unexpected character {ch!r} at position {i}")

    tokens.append(Token(TokenType.EOF, "", n))
    return tokens
