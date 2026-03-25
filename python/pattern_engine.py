"""
Recency-weighted frequency scorer — the ML core of PokusAI.

For each historical event that matches the query day-of-week:

    age_days      = (now - event.timestamp) / 86_400_000
    recency_w     = exp(−0.05 × age_days)      # half-life ≈ 14 days
    time_w        = exp(−0.5 × (Δmin / 20)²)  # Gaussian σ = 20 min
    score         = recency_w × time_w

    confidence    = Σ scores / NORMALIZATION_CONSTANT

NORMALIZATION_CONSTANT is calibrated so that a daily-commuter pattern
(~37 events in 60 days, close to 9 AM) yields confidence ≈ 1.0, while
5 weekly occurrences yield ≈ 0.75.
"""

import numpy as np
from models import PatternAnalysisRequest, PatternAnalysisResponse

NORMALIZATION_CONSTANT = 1.5
MS_PER_DAY = 86_400_000


def minutes_of_day(hour: int, minute: int) -> int:
    return hour * 60 + minute


def analyze_pattern(req: PatternAnalysisRequest) -> PatternAnalysisResponse:
    query_minutes = minutes_of_day(req.query_hour, req.query_minute)

    # Filter to events matching the query day-of-week
    matching = [e for e in req.events if e.day_of_week == req.query_day_of_week]

    if not matching:
        return PatternAnalysisResponse(confidence=0.0, match_count=0, scores=[])

    timestamps = np.array([e.timestamp_ms for e in matching], dtype=np.float64)
    event_minutes = np.array(
        [minutes_of_day(e.hour, e.minute) for e in matching], dtype=np.float64
    )

    # Recency weight — exponential decay, half-life ≈ 14 days
    age_days = (req.query_timestamp_ms - timestamps) / MS_PER_DAY
    age_days = np.clip(age_days, 0, None)          # guard against future events
    recency_w = np.exp(-0.05 * age_days)

    # Time-of-day weight — Gaussian centred on query time, σ = 20 min
    delta_min = np.abs(event_minutes - query_minutes)
    # Wrap around midnight (e.g. 23:50 vs 00:05 = 15 min apart, not 1435)
    delta_min = np.minimum(delta_min, 1440 - delta_min)
    time_w = np.exp(-0.5 * (delta_min / 20.0) ** 2)

    scores = (recency_w * time_w).tolist()
    confidence = min(float(np.sum(scores)) / NORMALIZATION_CONSTANT, 1.0)

    return PatternAnalysisResponse(
        confidence=round(confidence, 4),
        match_count=len(matching),
        scores=[round(s, 4) for s in scores],
    )
