"""
Signal Orchestrator
Coordinates all signal analyzers, manages async LLM calls,
and triggers Bayesian fusion on each update cycle.
"""

import asyncio
import logging
from datetime import datetime
from typing import Optional

from config import settings
from models import (
    IdentificationResult,
    MeetingState,
    ParticipantConfidence,
    SignalScore,
)
from signals import (
    BehavioralSignal,
    DisplayNameSemanticSignal,
    JoinOrderSignal,
    LLMReasonerSignal,
    NameMatcherSignal,
    RoleExclusionSignal,
    SpeakingTimeSignal,
    TranscriptMentionSignal,
)
from .fusion import BayesianFusionEngine

logger = logging.getLogger(__name__)


class SignalOrchestrator:
    """
    Orchestrates the full signal processing pipeline:

    1. Collects signals from all rule-based analyzers (synchronous, fast)
    2. Fuses scores using the Bayesian engine
    3. Triggers async LLM reasoning when ambiguity is detected
    4. Updates LLM cache and re-fuses when LLM results arrive
    5. Returns an IdentificationResult ready for WebSocket broadcast

    The LLM is triggered when:
    - Top candidate confidence is in the ambiguous range (0.35–0.65)
    - A significant event occurs (participant joins/leaves, name changes)
    - Every `llm_interval_seconds` regardless of confidence
    """

    def __init__(self):
        self._rule_signals = [
            NameMatcherSignal(),
            JoinOrderSignal(),
            SpeakingTimeSignal(),
            BehavioralSignal(),
            RoleExclusionSignal(),
            TranscriptMentionSignal(),
            DisplayNameSemanticSignal(),
        ]
        self._llm_signal = LLMReasonerSignal()
        self._fusion = BayesianFusionEngine()
        self._last_llm_run: dict[str, datetime] = {}  # participant_id → last LLM time
        self._llm_tasks: dict[str, asyncio.Task] = {}  # Running LLM tasks

    async def process(
        self,
        meeting_state: MeetingState,
        force_llm: bool = False,
    ) -> IdentificationResult:
        """
        Run full signal processing pipeline for the current meeting state.

        Args:
            meeting_state: Current snapshot of the meeting.
            force_llm: If True, trigger LLM even if confidence is not ambiguous.

        Returns:
            IdentificationResult with ranked participants and explanations.
        """
        participant_confidences = []
        event_log = [
            {
                "event_type": e.event_type.value,
                "participant_id": e.participant_id,
                "timestamp": e.timestamp.isoformat(),
                "data": e.data,
            }
            for e in meeting_state.events
        ]

        for participant_id, participant in meeting_state.participants.items():
            if not participant.is_active:
                continue  # Skip participants who have left

            # 1. Run all rule-based signals (fast, synchronous)
            rule_scores: list[SignalScore] = []
            for signal in self._rule_signals:
                try:
                    score = signal.analyze(meeting_state, participant_id)
                    rule_scores.append(score)
                except Exception as exc:
                    logger.warning(f"Signal {signal.signal_name} failed for {participant_id}: {exc}")
                    rule_scores.append(signal._unavailable(f"Error: {str(exc)[:50]}"))

            # 2. Get cached LLM score (or neutral placeholder)
            llm_score = self._llm_signal.analyze(meeting_state, participant_id)
            all_scores = rule_scores + [llm_score]

            # 3. Fuse scores
            pc = self._fusion.fuse(
                participant_id=participant_id,
                display_name=participant.display_name,
                signal_scores=all_scores,
                llm_reasoning=llm_score.explanation if llm_score.is_available else None,
            )
            participant_confidences.append(pc)

        # 4. Rank all participants
        ranked = self._fusion.rank_participants(meeting_state, participant_confidences)

        # 5. Decide whether to trigger LLM reasoning
        if ranked:
            top = ranked[0]
            should_trigger_llm = force_llm or self._should_trigger_llm(
                top, meeting_state
            )
            if should_trigger_llm and settings.openai_api_key:
                for pc in ranked:
                    asyncio.create_task(
                        self._run_llm_for_participant(
                            meeting_state, pc.participant_id, rule_scores
                        )
                    )

        return self._fusion.build_result(
            meeting_id=meeting_state.meeting_id,
            ranked=ranked,
            event_log=event_log,
            meeting_state=meeting_state,
        )

    def _should_trigger_llm(
        self, top: ParticipantConfidence, meeting_state: MeetingState
    ) -> bool:
        """Determine if LLM reasoning should be triggered for the top candidate."""
        from config import settings as s

        pid = top.participant_id
        now = datetime.utcnow()
        last_run = self._last_llm_run.get(pid)

        # Rate limit: don't run more than once per interval
        if last_run and (now - last_run).total_seconds() < s.llm_interval_seconds:
            return False

        # Trigger if ambiguous confidence
        ambiguous = s.llm_trigger_ambiguity_low <= top.overall_confidence <= s.llm_trigger_ambiguity_high
        return ambiguous

    async def _run_llm_for_participant(
        self,
        meeting_state: MeetingState,
        participant_id: str,
        rule_scores: list[SignalScore],
    ) -> None:
        """Run async LLM reasoning and update cache."""
        self._last_llm_run[participant_id] = datetime.utcnow()
        try:
            await self._llm_signal.analyze_async(
                meeting_state, participant_id, rule_scores
            )
            logger.info(f"LLM reasoning complete for participant {participant_id[:8]}")
        except Exception as exc:
            logger.error(f"LLM async reasoning failed: {exc}")

    def trigger_llm_all(self, meeting_state: MeetingState) -> None:
        """Force LLM re-evaluation for all active participants."""
        self._llm_signal.invalidate_cache()
        self._last_llm_run.clear()
        logger.info("LLM cache invalidated — will re-evaluate all participants")
