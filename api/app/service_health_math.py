"""Pure-Python deterministic analytics for Phase 35 (U14: Service Health, SLOs, Capacity).

Zero external statistical dependencies (stdlib only — no numpy/scipy) and zero LLM calls.
Never fabricates missing data: insufficient or missing telemetry always returns
``None`` and explicit ``"no_data"`` / ``"insufficient_data"`` states.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from typing import Any, Literal

SliIndicator = Literal["availability", "latency", "errors"]
SliComparator = Literal["<=", "<", ">=", ">"]
BudgetStatus = Literal["no_data", "healthy", "warning", "breached"]
ForecastStatus = Literal["insufficient_data", "stable", "ok", "warning", "critical"]
MatchScope = Literal["service", "host", "tenant"]

# Exact two-sided 95% Student-t critical values (t_{0.975, df}) for df = 1..30.
# For df > 30, falls back to 1.96 (normal approximation).
_STUDENT_T_95: dict[int, float] = {
    1: 12.706,
    2: 4.303,
    3: 3.182,
    4: 2.776,
    5: 2.571,
    6: 2.447,
    7: 2.365,
    8: 2.306,
    9: 2.262,
    10: 2.228,
    11: 2.201,
    12: 2.179,
    13: 2.160,
    14: 2.145,
    15: 2.131,
    16: 2.120,
    17: 2.110,
    18: 2.101,
    19: 2.093,
    20: 2.086,
    21: 2.080,
    22: 2.074,
    23: 2.069,
    24: 2.064,
    25: 2.060,
    26: 2.056,
    27: 2.052,
    28: 2.048,
    29: 2.045,
    30: 2.042,
}


def student_t_95(df: int) -> float:
    """Return two-sided 95% Student-t critical value for degrees of freedom ``df``."""
    if df <= 0:
        return _STUDENT_T_95[1]
    return _STUDENT_T_95.get(df, 1.96)


@dataclass(frozen=True)
class SliEvaluation:
    indicator: SliIndicator
    observed_pct: float | None
    good_buckets: int
    total_buckets: int
    status: Literal["ok", "no_data"]

    def model_dump(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ErrorBudgetResult:
    target_pct: float
    observed_pct: float | None
    budget_total_pct: float
    budget_consumed_pct: float | None
    error_budget_remaining_pct: float | None
    burn_rate: float | None
    status: BudgetStatus

    def model_dump(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class ForecastPoint:
    day_offset: int
    predicted_pct: float
    lower_pct: float
    upper_pct: float

    def model_dump(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class CapacityForecast:
    status: ForecastStatus
    current_pct: float | None
    slope_per_day: float | None
    r_squared: float | None
    days_to_full: float | None
    days_to_full_low: float | None
    days_to_full_high: float | None
    sample_count: int
    span_days: float
    projection: tuple[ForecastPoint, ...]
    message: str

    def model_dump(self) -> dict[str, Any]:
        data = asdict(self)
        data["projection"] = [asdict(p) for p in self.projection]
        return data


@dataclass(frozen=True)
class ChangeCorrelation:
    incident_id: str
    change_id: str
    event_type: str
    title: str
    version: str
    occurred_at: str
    delta_minutes: int
    match_scope: MatchScope
    annotation: str

    def model_dump(self) -> dict[str, Any]:
        return asdict(self)


def _passes_comparator(value: float, threshold: float, comparator: SliComparator) -> bool:
    if comparator == "<=":
        return value <= threshold
    if comparator == "<":
        return value < threshold
    if comparator == ">=":
        return value >= threshold
    return value > threshold


def compute_sli(
    indicator: SliIndicator,
    values: Sequence[float],
    *,
    expected_buckets: int | None = None,
    threshold_value: float | None = None,
    comparator: SliComparator = "<=",
) -> SliEvaluation:
    """Compute a deterministic SLI observation from bucketed metric values.

    Returns ``observed_pct=None`` and ``status="no_data"`` when no finite samples exist.
    """
    finite = [float(v) for v in values if isinstance(v, (int, float)) and math.isfinite(float(v))]
    if not finite:
        return SliEvaluation(
            indicator=indicator,
            observed_pct=None,
            good_buckets=0,
            total_buckets=0,
            status="no_data",
        )

    if indicator == "availability":
        if threshold_value is not None:
            good = sum(1 for v in finite if _passes_comparator(v, threshold_value, comparator))
            total = max(len(finite), expected_buckets or 0)
            pct = round(max(0.0, min(100.0, (good / total) * 100.0)), 4)
            return SliEvaluation(
                indicator=indicator,
                observed_pct=pct,
                good_buckets=good,
                total_buckets=total,
                status="ok",
            )
        if expected_buckets is not None and expected_buckets > 0:
            good = sum(1 for v in finite if v > 0.0)
            total = max(len(finite), expected_buckets)
            pct = round(max(0.0, min(100.0, (good / total) * 100.0)), 4)
            return SliEvaluation(
                indicator=indicator,
                observed_pct=pct,
                good_buckets=good,
                total_buckets=total,
                status="ok",
            )
        if all(v in (0.0, 1.0) for v in finite):
            good = sum(1 for v in finite if v == 1.0)
            total = len(finite)
            pct = round((good / total) * 100.0, 4)
            return SliEvaluation(
                indicator=indicator,
                observed_pct=pct,
                good_buckets=good,
                total_buckets=total,
                status="ok",
            )
        # Percentage samples (0..100)
        clamped = [max(0.0, min(100.0, v)) for v in finite]
        pct = round(sum(clamped) / len(clamped), 4)
        good = sum(1 for v in clamped if v >= 100.0)
        return SliEvaluation(
            indicator=indicator,
            observed_pct=pct,
            good_buckets=good,
            total_buckets=len(clamped),
            status="ok",
        )

    if indicator == "latency":
        if threshold_value is None:
            return SliEvaluation(
                indicator=indicator,
                observed_pct=None,
                good_buckets=0,
                total_buckets=0,
                status="no_data",
            )
        good = sum(1 for v in finite if _passes_comparator(v, threshold_value, comparator))
        total = len(finite)
        pct = round((good / total) * 100.0, 4)
        return SliEvaluation(
            indicator=indicator,
            observed_pct=pct,
            good_buckets=good,
            total_buckets=total,
            status="ok",
        )

    # indicator == "errors"
    if threshold_value is not None:
        good = sum(1 for v in finite if _passes_comparator(v, threshold_value, comparator))
        total = len(finite)
        pct = round((good / total) * 100.0, 4)
        return SliEvaluation(
            indicator=indicator,
            observed_pct=pct,
            good_buckets=good,
            total_buckets=total,
            status="ok",
        )

    avg_err = sum(max(0.0, v) for v in finite) / len(finite)
    if all(0.0 <= v <= 1.0 for v in finite):
        pct = round(max(0.0, min(100.0, (1.0 - avg_err) * 100.0)), 4)
        good = sum(1 for v in finite if v == 0.0)
    else:
        pct = round(max(0.0, min(100.0, 100.0 - avg_err)), 4)
        good = sum(1 for v in finite if v <= 0.0)
    return SliEvaluation(
        indicator=indicator,
        observed_pct=pct,
        good_buckets=good,
        total_buckets=len(finite),
        status="ok",
    )


def compute_error_budget(
    target_pct: float,
    observed_pct: float | None,
) -> ErrorBudgetResult:
    """Compute SLO error-budget remaining (0..100%), burn rate, and budget status."""
    clamped_target = max(0.0, min(100.0, float(target_pct)))
    raw_budget = max(1e-9, 100.0 - clamped_target)
    budget_total_pct = round(max(0.0, 100.0 - clamped_target), 6)

    if observed_pct is None or not math.isfinite(float(observed_pct)):
        return ErrorBudgetResult(
            target_pct=clamped_target,
            observed_pct=None,
            budget_total_pct=budget_total_pct,
            budget_consumed_pct=None,
            error_budget_remaining_pct=None,
            burn_rate=None,
            status="no_data",
        )

    clamped_obs = max(0.0, min(100.0, float(observed_pct)))
    bad_pct = max(0.0, 100.0 - clamped_obs)
    if bad_pct <= 1e-12:
        burn_rate = 0.0
        remaining_pct = 100.0
        consumed_pct = 0.0
    else:
        burn_rate = round(bad_pct / raw_budget, 2)
        remaining_pct = round(max(0.0, min(100.0, (1.0 - bad_pct / raw_budget) * 100.0)), 2)
        consumed_pct = round(100.0 - remaining_pct, 2)

    if clamped_obs < clamped_target:
        budget_status: BudgetStatus = "breached"
    elif remaining_pct <= 50.0 or burn_rate > 1.0:
        budget_status = "warning"
    else:
        budget_status = "healthy"

    return ErrorBudgetResult(
        target_pct=clamped_target,
        observed_pct=round(clamped_obs, 4),
        budget_total_pct=budget_total_pct,
        budget_consumed_pct=consumed_pct,
        error_budget_remaining_pct=remaining_pct,
        burn_rate=burn_rate,
        status=budget_status,
    )


def _normalize_points(
    points: Sequence[tuple[float | int | datetime, float | int]],
) -> list[tuple[float, float]]:
    parsed_dt: list[tuple[datetime, float]] = []
    parsed_num: list[tuple[float, float]] = []

    for x_raw, y_raw in points:
        if not isinstance(y_raw, (int, float)) or not math.isfinite(float(y_raw)):
            continue
        y_val = float(y_raw)
        if isinstance(x_raw, datetime):
            dt = x_raw if x_raw.tzinfo is not None else x_raw.replace(tzinfo=UTC)
            parsed_dt.append((dt, y_val))
        elif isinstance(x_raw, (int, float)) and math.isfinite(float(x_raw)):
            parsed_num.append((float(x_raw), y_val))

    if parsed_dt:
        parsed_dt.sort(key=lambda item: item[0])
        t0 = parsed_dt[0][0]
        return [((dt - t0).total_seconds() / 86400.0, val) for dt, val in parsed_dt]

    parsed_num.sort(key=lambda item: item[0])
    return parsed_num


def _find_crossing_day(
    fn: Any,
    target: float = 100.0,
    max_days: float = 365.0,
) -> float:
    """Find smallest d in [0, max_days] where fn(d) >= target via scan + bisection."""
    if fn(0.0) >= target:
        return 0.0

    steps = int(max_days)
    prev_d = 0.0
    for step in range(1, steps + 1):
        d = float(step)
        if fn(d) >= target:
            lo, hi = prev_d, d
            for _ in range(24):
                mid = (lo + hi) * 0.5
                if fn(mid) >= target:
                    hi = mid
                else:
                    lo = mid
            return round(hi, 1)
        prev_d = d
    return float(max_days)


def compute_capacity_forecast(
    points: Sequence[tuple[float | int | datetime, float | int]],
    *,
    horizon_days: int = 30,
    max_horizon_days: int = 90,
    min_points: int = 6,
    min_span_days: float = 0.25,
) -> CapacityForecast:
    """Fit OLS regression on (t_days, pct_value) with Student-t 95% prediction interval.

    Never fabricates forecasts when data is sparse (< 6 points or < 6 hours span).
    """
    bounded_horizon = max(1, min(int(horizon_days), int(max_horizon_days)))
    clean = _normalize_points(points)
    n = len(clean)
    span_days = (clean[-1][0] - clean[0][0]) if n >= 2 else 0.0
    current_pct = round(clean[-1][1], 2) if n >= 1 else None

    if n < min_points or span_days < min_span_days:
        return CapacityForecast(
            status="insufficient_data",
            current_pct=current_pct,
            slope_per_day=None,
            r_squared=None,
            days_to_full=None,
            days_to_full_low=None,
            days_to_full_high=None,
            sample_count=n,
            span_days=round(span_days, 4),
            projection=(),
            message=(
                f"Not enough historical data (need at least {min_points} points "
                f"over {int(round(min_span_days * 24))}+ hours)"
            ),
        )

    x_mean = sum(x for x, _ in clean) / n
    y_mean = sum(y for _, y in clean) / n
    sxx = sum((x - x_mean) ** 2 for x, _ in clean)
    if sxx <= 1e-12:
        return CapacityForecast(
            status="insufficient_data",
            current_pct=current_pct,
            slope_per_day=None,
            r_squared=None,
            days_to_full=None,
            days_to_full_low=None,
            days_to_full_high=None,
            sample_count=n,
            span_days=round(span_days, 4),
            projection=(),
            message="Not enough distinct timestamps for regression",
        )

    sxy = sum((x - x_mean) * (y - y_mean) for x, y in clean)
    slope = sxy / sxx
    intercept = y_mean - slope * x_mean

    sst = sum((y - y_mean) ** 2 for _, y in clean)
    sse = sum((y - (intercept + slope * x)) ** 2 for x, y in clean)
    r_squared = round(max(0.0, min(1.0, 1.0 - (sse / sst) if sst > 1e-12 else 1.0)), 4)

    df = max(1, n - 2)
    se = math.sqrt(max(0.0, sse) / df)
    t_crit = student_t_95(df)
    x_last = clean[-1][0]
    raw_current = clean[-1][1]

    def _pred_bounds(day_offset: float) -> tuple[float, float, float]:
        x_future = x_last + day_offset
        y_hat = intercept + slope * x_future
        pred_se = se * math.sqrt(1.0 + (1.0 / n) + ((x_future - x_mean) ** 2) / sxx)
        margin = t_crit * pred_se
        return y_hat, y_hat - margin, y_hat + margin

    projection = tuple(
        ForecastPoint(
            day_offset=d,
            predicted_pct=round(max(0.0, min(100.0, _pred_bounds(float(d))[0])), 2),
            lower_pct=round(max(0.0, min(100.0, _pred_bounds(float(d))[1])), 2),
            upper_pct=round(max(0.0, min(100.0, _pred_bounds(float(d))[2])), 2),
        )
        for d in range(0, bounded_horizon + 1)
    )

    if raw_current >= 100.0:
        return CapacityForecast(
            status="critical",
            current_pct=round(raw_current, 2),
            slope_per_day=round(slope, 4),
            r_squared=r_squared,
            days_to_full=0.0,
            days_to_full_low=0.0,
            days_to_full_high=0.0,
            sample_count=n,
            span_days=round(span_days, 4),
            projection=projection,
            message="Resource is already at or above 100% capacity",
        )

    if slope <= 0.001:
        return CapacityForecast(
            status="stable",
            current_pct=round(raw_current, 2),
            slope_per_day=round(slope, 4),
            r_squared=r_squared,
            days_to_full=None,
            days_to_full_low=None,
            days_to_full_high=None,
            sample_count=n,
            span_days=round(span_days, 4),
            projection=projection,
            message="Usage is flat or decreasing",
        )

    days_to_full = round(max(0.0, min(365.0, (100.0 - raw_current) / slope)), 1)
    if se <= 1e-12:
        low_days = days_to_full
        high_days = days_to_full
    else:
        raw_low = _find_crossing_day(lambda d: _pred_bounds(d)[2], target=100.0, max_days=365.0)
        raw_high = _find_crossing_day(lambda d: _pred_bounds(d)[1], target=100.0, max_days=365.0)
        low_days = round(max(0.0, min(days_to_full, raw_low)), 1)
        high_days = round(min(365.0, max(days_to_full, raw_high)), 1)

    if days_to_full <= 14.0:
        f_status: ForecastStatus = "critical"
    elif days_to_full <= 30.0:
        f_status = "warning"
    else:
        f_status = "ok"

    approx_days = int(round(days_to_full))
    if low_days != high_days:
        low_i = int(round(low_days))
        high_i = int(round(high_days))
        msg = f"Full in ~{approx_days} days (95% range {low_i}-{high_i} days)"
    else:
        msg = f"Full in ~{approx_days} days"

    return CapacityForecast(
        status=f_status,
        current_pct=round(raw_current, 2),
        slope_per_day=round(slope, 4),
        r_squared=r_squared,
        days_to_full=days_to_full,
        days_to_full_low=low_days,
        days_to_full_high=high_days,
        sample_count=n,
        span_days=round(span_days, 4),
        projection=projection,
        message=msg,
    )


def format_correlation_annotation(
    delta_minutes: int,
    event_type: str,
    title: str,
    version: str = "",
) -> str:
    """Format deterministic change-correlation phrasing (e.g. 'started 4 min after deploy Y')."""
    clean_title = (title or "change").strip()
    clean_ver = (version or "").strip()
    if clean_ver and clean_ver not in clean_title:
        label = f"{clean_title} {clean_ver}".strip()
    else:
        label = clean_title
    clean_type = (event_type or "change").strip().lower()
    if clean_title.lower().startswith(clean_type):
        subject = label
    else:
        subject = f"{clean_type} {label}".strip()

    if delta_minutes >= 0:
        return f"started {delta_minutes} min after {subject}"
    return f"started {abs(delta_minutes)} min before {subject}"


def _parse_dt(val: Any) -> datetime | None:
    if isinstance(val, datetime):
        return val if val.tzinfo is not None else val.replace(tzinfo=UTC)
    if isinstance(val, str) and val.strip():
        raw = val.strip()
        if raw.endswith("Z"):
            raw = raw[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(raw)
            return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
        except ValueError:
            return None
    return None


def _get_field(obj: Any, key: str, default: Any = None) -> Any:
    if isinstance(obj, Mapping):
        return obj.get(key, default)
    return getattr(obj, key, default)


def _as_str_set(val: Any) -> set[str]:
    if not val:
        return set()
    if isinstance(val, str):
        return {val.strip()} if val.strip() else set()
    if isinstance(val, Iterable):
        return {str(v).strip() for v in val if v is not None and str(v).strip()}
    return set()


def correlate_incidents_with_changes(
    incidents: Sequence[Any],
    changes: Sequence[Any],
    *,
    before_minutes: int = 120,
    after_minutes: int = 15,
) -> dict[str, list[ChangeCorrelation]]:
    """Correlate incidents against change events in [-before_minutes, +after_minutes].

    Precedence order: ``service_id`` > ``host_id`` > tenant-wide (unscoped change),
    with ties broken by smallest absolute time delta.
    """
    results: dict[str, list[ChangeCorrelation]] = {}
    before_sec = max(0, int(before_minutes)) * 60.0
    after_sec = max(0, int(after_minutes)) * 60.0

    for inc in incidents:
        inc_id = str(_get_field(inc, "id", "") or "")
        inc_dt = _parse_dt(_get_field(inc, "created_at"))
        if not inc_id or inc_dt is None:
            continue

        inc_service_ids = _as_str_set(_get_field(inc, "service_ids")) | _as_str_set(
            _get_field(inc, "service_id")
        )
        inc_host_ids = _as_str_set(_get_field(inc, "host_ids")) | _as_str_set(
            _get_field(inc, "host_id")
        )

        ranked: list[tuple[int, float, ChangeCorrelation]] = []
        for chg in changes:
            chg_id = str(_get_field(chg, "id", "") or "")
            chg_dt = _parse_dt(_get_field(chg, "occurred_at"))
            if not chg_id or chg_dt is None:
                continue

            # delta_seconds > 0 means incident occurred AFTER change
            delta_sec = (inc_dt - chg_dt).total_seconds()
            if delta_sec < -after_sec or delta_sec > before_sec:
                continue

            chg_service_id = str(_get_field(chg, "service_id", "") or "").strip()
            chg_host_id = str(_get_field(chg, "host_id", "") or "").strip()

            scope: MatchScope | None = None
            rank = 99
            if chg_service_id and chg_service_id in inc_service_ids:
                scope = "service"
                rank = 0
            elif chg_host_id and chg_host_id in inc_host_ids:
                scope = "host"
                rank = 1
            elif not chg_service_id and not chg_host_id:
                scope = "tenant"
                rank = 2

            if scope is None:
                continue

            delta_min = int(round(delta_sec / 60.0))
            ev_type = str(_get_field(chg, "event_type", "deploy") or "deploy")
            title = str(_get_field(chg, "title", "") or "")
            version = str(_get_field(chg, "version", "") or "")
            annotation = format_correlation_annotation(delta_min, ev_type, title, version)

            ranked.append(
                (
                    rank,
                    abs(delta_sec),
                    ChangeCorrelation(
                        incident_id=inc_id,
                        change_id=chg_id,
                        event_type=ev_type,
                        title=title,
                        version=version,
                        occurred_at=chg_dt.isoformat(),
                        delta_minutes=delta_min,
                        match_scope=scope,
                        annotation=annotation,
                    ),
                )
            )

        if ranked:
            ranked.sort(key=lambda item: (item[0], item[1]))
            results[inc_id] = [item[2] for item in ranked]

    return results
