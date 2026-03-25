"""
PokusAI — Python ML service
Handles pattern scoring (NumPy) and LLM reasoning (Claude API).
The Next.js backend calls this service for AI/ML work;
SSE streaming, SQLite, and trigger loop stay in Node.js.

Run:
    uvicorn main:app --host 0.0.0.0 --port 8000 --reload
"""

import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from models import PatternAnalysisRequest, PatternAnalysisResponse, ReasoningRequest, ReasoningResponse
from pattern_engine import analyze_pattern
from reasoning import generate_reasoning

load_dotenv("../.env.local")      # share the same .env.local as Next.js

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s — %(message)s",
)
logger = logging.getLogger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    key_set = bool(os.getenv("ANTHROPIC_API_KEY"))
    logger.info("PokusAI ML service starting up")
    logger.info("Claude API key: %s", "✓ set" if key_set else "✗ missing — LLM reasoning disabled")
    yield
    logger.info("ML service shutting down")


app = FastAPI(
    title="PokusAI ML Service",
    description="Pattern scoring + LLM reasoning for the PokusAI proactive assistant",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "pokusai-ml"}


@app.post("/analyze", response_model=PatternAnalysisResponse)
def analyze(req: PatternAnalysisRequest) -> PatternAnalysisResponse:
    """
    Recency-weighted frequency scorer (NumPy).
    Accepts raw event data from the Node.js trigger loop and returns
    a confidence score + per-event breakdown.
    """
    result = analyze_pattern(req)
    logger.info(
        "Pattern analysis: %d events → confidence=%.2f (match_count=%d)",
        len(req.events),
        result.confidence,
        result.match_count,
    )
    return result


@app.post("/reasoning", response_model=ReasoningResponse)
async def reasoning(req: ReasoningRequest) -> ReasoningResponse:
    """
    LLM reasoning generator (Claude Haiku).
    Generates a natural language explanation for why a suggestion fired.
    Falls back to template string if ANTHROPIC_API_KEY is not set.
    """
    result = await generate_reasoning(req)
    logger.info("Reasoning: source=%s", result.source)
    return result
