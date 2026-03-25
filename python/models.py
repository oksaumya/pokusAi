from pydantic import BaseModel
from typing import Literal, Optional


# ── Reasoning ────────────────────────────────────────────────────────────────

class RideReasoningContext(BaseModel):
    type: Literal["ride"]
    dest: str
    origin: str
    match_count: int
    confidence: float
    day_label: str       # "weekday" | "weekend"
    time_label: str      # "morning" | "afternoon" | "evening"
    traffic_delay_min: int
    has_calendar_signal: bool


class FoodReasoningContext(BaseModel):
    type: Literal["food"]
    restaurant_name: str
    cuisine: str
    recent_count: int
    confidence: float
    day_name: str        # "Friday"
    meal_type: str       # "lunch" | "dinner"
    is_delayed: bool
    delay_minutes: int


class ReasoningRequest(BaseModel):
    context: RideReasoningContext | FoodReasoningContext
    fallback: str


class ReasoningResponse(BaseModel):
    reasoning: str
    source: Literal["llm", "fallback"]
    model: Optional[str] = None
    tokens_used: Optional[int] = None


# ── Pattern Analysis ──────────────────────────────────────────────────────────

class PatternEvent(BaseModel):
    timestamp_ms: int
    day_of_week: int   # 0=Sun … 6=Sat
    hour: int
    minute: int


class PatternAnalysisRequest(BaseModel):
    events: list[PatternEvent]
    query_day_of_week: int
    query_hour: int
    query_minute: int
    query_timestamp_ms: int


class PatternAnalysisResponse(BaseModel):
    confidence: float
    match_count: int
    # Per-event scores for transparency / debugging
    scores: list[float]
