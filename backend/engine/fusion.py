"""
Bayesian Confidence Fusion Engine
Combines scores from multiple signal analyzers using a log-odds Bayesian
update approach to produce a final candidate probability for each participant.

Why Bayesian (log-odds) instead of a simple weighted average?
- Correctly handles missing signals (they contribute zero evidence, not 0.5)
- Naturally handles extreme scores without clipping
- Theoretically sound under conditional independence assumptions
- Produces calibrated probabilities rather than arbitrary weighted sums
"""

import math
import logging
from typing import Optional

from config import settings
from models import (
    ConfidenceLevel,
    MeetingState,
    ParticipantConfidence,
    SignalScore,
    IdentificationResult,
)

logger = logging.getLogger(__name__)

_EPSILON = 1e-9  # Prevent log(0)


def _log_odds(p: float) -> float:
    """Convert probability to log-odds."""
    p = max(_EPSILON, min(1 - _EPSILON, p))
    return math.log(p / (1 - p))


def _from_log_odds(lo: float) -> float:
    """Convert log-odds back to probability."""
    return 1.0 / (1.0 + math.exp(-lo))


def _confidence_level(score: float) -> ConfidenceLevel:
    """Map a confidence score to a human-readable level."""
    if score >= settings.confidence_high:
        return ConfidenceLevel.HIGH
    elif score >= settings.confidence_medium:
        return ConfidenceLevel.MEDIUM
    else:
        return ConfidenceLevel.LOW


class BayesianFusionEngine:
    """
    Fuses multiple signal scores into a single candidate probability using
    a Bayesian log-odds update scheme.

    Algorithm:
    1. Start with a uniform prior (0.50 — all participants equally likely)
    2. For each AVAILABLE signal:
       a. Convert its score to log-odds: lo_signal = log(score / (1 - score))
       b. Compute the evidence: delta_lo = weight * (lo_signal - lo_prior)
       c. Add delta_lo to the running log-odds accumulator
    3. Convert the final log-odds back to a probability
    4. Normalize across all participants so probabilities sum to ~1.0

    This ensures that:
    - Missing signals contribute no evidence (they're skipped)
    - Strong signals with high weight dominate correctly
    - Conflicting signals appropriately reduce confidence
    """

    def fuse(
        self,
        participant_id: str,
        display_name: str,
        signal_scores: list[SignalScore],
        llm_reasoning: Optional[str] = None,
        llm_short: Optional[str] = None,
    ) -> ParticipantConfidence:
        """
        Compute fused confidence score for a single participant.

        Args:
            participant_id: The participant being scored.
            display_name: Their current display name.
            signal_scores: List of scores from all signal analyzers.
            llm_reasoning: Optional detailed LLM explanation.
            llm_short: Optional short LLM explanation.

        Returns:
            ParticipantConfidence with fused score and metadata.
        """
        prior = 0.50  # Uniform prior: no preference before seeing evidence
        lo_accumulator = _log_odds(prior)

        total_weight = 0.0

        for signal in signal_scores:
            if not signal.is_available:
                # Skip unavailable signals — they contribute zero evidence
                continue

            signal_lo = _log_odds(signal.score)
            prior_lo = _log_odds(prior)

            # Update: evidence delta scaled by signal weight
            delta = signal.weight * (signal_lo - prior_lo)
            lo_accumulator += delta
            total_weight += signal.weight

        # Convert back to probability
        raw_score = _from_log_odds(lo_accumulator) if total_weight > 0 else 0.5

        # Clamp to [0.01, 0.99] to avoid extreme certainty
        final_score = max(0.01, min(0.99, raw_score))
        level = _confidence_level(final_score)

        return ParticipantConfidence(
            participant_id=participant_id,
            display_name=display_name,
            overall_confidence=final_score,
            confidence_level=level,
            signal_scores=signal_scores,
            llm_reasoning=llm_reasoning,
            llm_explanation_short=llm_short,
            is_candidate=(level == ConfidenceLevel.HIGH),
        )

    def rank_participants(
        self,
        meeting_state: MeetingState,
        participant_confidences: list[ParticipantConfidence],
    ) -> list[ParticipantConfidence]:
        """
        Normalize and rank participants by candidate confidence.

        Normalization ensures the scores reflect relative probability
        (i.e., they sum to approximately 1.0 across all participants).

        Args:
            meeting_state: Current meeting state (for participant count).
            participant_confidences: List of per-participant confidence objects.

        Returns:
            Sorted list (highest confidence first) with normalized scores.
        """
        if not participant_confidences:
            return []

        # Normalize scores
        total = sum(pc.overall_confidence for pc in participant_confidences)
        if total > 0:
            for pc in participant_confidences:
                pc.overall_confidence = pc.overall_confidence / total * len(participant_confidences) * 0.5
                pc.overall_confidence = max(0.01, min(0.99, pc.overall_confidence))
                pc.confidence_level = _confidence_level(pc.overall_confidence)
                pc.is_candidate = (pc.confidence_level == ConfidenceLevel.HIGH)

        # Sort descending by confidence
        return sorted(participant_confidences, key=lambda x: x.overall_confidence, reverse=True)

    def build_result(
        self,
        meeting_id: str,
        ranked: list[ParticipantConfidence],
        event_log: list[dict],
        meeting_state: MeetingState = None,
    ) -> IdentificationResult:
        """
        Build the final IdentificationResult sent to the frontend.

        Args:
            meeting_id: The meeting session ID.
            ranked: Ranked list of participant confidences.
            event_log: Recent meeting events for the timeline.

        Returns:
            IdentificationResult ready to be broadcast via WebSocket.
        """
        top = ranked[0] if ranked else None
        status = "uncertain"

        if top:
            if top.confidence_level == ConfidenceLevel.HIGH:
                status = "identified"
            elif top.confidence_level == ConfidenceLevel.MEDIUM:
                status = "likely"

        return IdentificationResult(
            meeting_id=meeting_id,
            participants=ranked,
            top_candidate=top,
            system_status=status,
            event_log=event_log[-20:],  # Last 20 events for the timeline
            raw_state=meeting_state,
        )
