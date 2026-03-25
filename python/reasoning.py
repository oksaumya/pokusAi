"""
LLM-powered reasoning generator.

Uses Claude Haiku to produce a 1-2 sentence natural language explanation
for why a suggestion was triggered. Falls back to the provided template
string if ANTHROPIC_API_KEY is not set or the API call fails.
"""

import asyncio
import os
import logging
from anthropic import AsyncAnthropic, APIError
from models import ReasoningRequest, ReasoningResponse

logger = logging.getLogger("reasoning")

_client: AsyncAnthropic | None = None
_MODEL = "claude-haiku-4-5-20251001"


def _get_client() -> AsyncAnthropic | None:
    global _client
    if _client is None and os.getenv("ANTHROPIC_API_KEY"):
        _client = AsyncAnthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
    return _client


def _build_prompt(req: ReasoningRequest) -> str:
    ctx = req.context

    if ctx.type == "ride":
        return (
            "You are PokusAI, a proactive assistant. Write exactly 1-2 short sentences "
            "explaining why you are suggesting a ride right now. Be specific and conversational. "
            "Do not start with 'I'.\n\n"
            f"Destination: {ctx.dest}\n"
            f"Past rides: {ctx.match_count} recent {ctx.day_label} {ctx.time_label}s to {ctx.dest}\n"
            f"Confidence: {round(ctx.confidence * 100)}%\n"
            f"Traffic: {f'{ctx.traffic_delay_min} min heavier than average' if ctx.traffic_delay_min > 5 else 'normal'}\n"
            f"Calendar event: {'recurring schedule detected' if ctx.has_calendar_signal else 'none'}\n\n"
            "Output only the reasoning, no labels or preamble."
        )

    return (
        "You are PokusAI, a proactive assistant. Write exactly 1-2 short sentences "
        "explaining why you are suggesting this food order right now. Be specific and conversational. "
        "Do not start with 'I'.\n\n"
        f"Restaurant: {ctx.restaurant_name} ({ctx.cuisine})\n"
        f"Recent {ctx.day_name} {ctx.meal_type} orders here: {ctx.recent_count}\n"
        f"Confidence: {round(ctx.confidence * 100)}%\n"
        f"Delivery: {f'{ctx.delay_minutes} min longer than usual' if ctx.is_delayed else 'on time'}\n\n"
        "Output only the reasoning, no labels or preamble."
    )


async def generate_reasoning(req: ReasoningRequest) -> ReasoningResponse:
    client = _get_client()

    if client is None:
        logger.debug("No ANTHROPIC_API_KEY — returning template fallback")
        return ReasoningResponse(reasoning=req.fallback, source="fallback")

    try:
        response = await asyncio.wait_for(
            client.messages.create(
                model=_MODEL,
                max_tokens=120,
                messages=[{"role": "user", "content": _build_prompt(req)}],
            ),
            timeout=10.0,
        )
        text = response.content[0].text.strip() if response.content else req.fallback
        logger.info(
            "LLM reasoning generated (%d input / %d output tokens)",
            response.usage.input_tokens,
            response.usage.output_tokens,
        )
        return ReasoningResponse(
            reasoning=text or req.fallback,
            source="llm",
            model=_MODEL,
            tokens_used=response.usage.input_tokens + response.usage.output_tokens,
        )
    except asyncio.TimeoutError:
        logger.warning("Claude API timed out after 10s — using fallback")
        return ReasoningResponse(reasoning=req.fallback, source="fallback")
    except APIError as e:
        logger.warning("Anthropic API error (%s) — using fallback", e)
        return ReasoningResponse(reasoning=req.fallback, source="fallback")
    except Exception as e:
        logger.error("Unexpected error in reasoning generator: %s", e, exc_info=True)
        return ReasoningResponse(reasoning=req.fallback, source="fallback")
