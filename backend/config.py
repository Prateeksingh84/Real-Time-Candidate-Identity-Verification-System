"""
Sherlock Configuration
Centralized settings via pydantic-settings + .env file.
"""

from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    # OpenAI
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    # Server
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://localhost:3000",
        "http://localhost:4173",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:3000",
    ]

    # Signal weights (must sum to 1.0)
    weight_name_match: float = 0.30
    weight_join_order: float = 0.15
    weight_speaking: float = 0.15
    weight_role_exclusion: float = 0.15
    weight_behavioral: float = 0.07
    weight_transcript: float = 0.05
    weight_display_name_semantic: float = 0.08
    weight_llm_reasoning: float = 0.05

    # Confidence thresholds
    confidence_high: float = 0.70   # GREEN: Identified
    confidence_medium: float = 0.40  # YELLOW: Likely
    # Below medium = UNCERTAIN

    # LLM reasoning trigger thresholds
    llm_trigger_ambiguity_low: float = 0.35
    llm_trigger_ambiguity_high: float = 0.65
    llm_interval_seconds: int = 30

    # Simulator
    sim_tick_interval_ms: int = 1000  # How often events are emitted in demo

    class Config:
        env_file = ".env"
        case_sensitive = False


settings = Settings()
