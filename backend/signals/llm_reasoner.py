"""
LLM Reasoner Signal
Uses GPT-4o-mini to perform holistic reasoning over all available signals
and produce a structured confidence score with explanation.

This signal runs asynchronously and caches results to minimize API calls.
It serves as the 'intelligent tie-breaker' when other signals are ambiguous.
"""

import json
import logging
from datetime import datetime, timedelta
from typing import Optional

import openai

from config import settings
from models import MeetingState, SignalScore
from .base import BaseSignalAnalyzer

logger = logging.getLogger(__name__)

# Cache entry: (score, reasoning, short_explanation, timestamp)
_CacheEntry = tuple[float, str, str, datetime]

_CACHE_TTL_SECONDS = 45  # Re-run LLM every 45 seconds max


class LLMReasonerSignal(BaseSignalAnalyzer):
    """
    Uses GPT-4o-mini to reason holistically over meeting context and
    produce an explainable candidate probability score.

    The LLM is given:
    - All participants with their names, speaking time, join order, camera status
    - Candidate metadata (expected name, email, interviewer names)
    - Recent transcript snippets
    - Current rule-based signal scores

    It returns a structured JSON response with score and reasoning.
    """

    def __init__(self):
        self._cache: dict[str, _CacheEntry] = {}
        self._client: Optional[openai.AsyncOpenAI] = None

    def _get_client(self) -> openai.AsyncOpenAI:
        if self._client is None:
            self._client = openai.AsyncOpenAI(api_key=settings.openai_api_key)
        return self._client

    @property
    def signal_name(self) -> str:
        return "llm_reasoning"

    @property
    def weight(self) -> float:
        return settings.weight_llm_reasoning

    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """
        Synchronous analyze — returns cached result or a neutral placeholder.
        The real work happens in analyze_async().
        """
        cached = self._cache.get(participant_id)
        if cached:
            score, reasoning, short_explanation, ts = cached
            if datetime.utcnow() - ts < timedelta(seconds=_CACHE_TTL_SECONDS):
                return self._make_score(score, reasoning)

        # No fresh cache — return neutral until async result arrives
        return self._unavailable("LLM analysis pending (runs asynchronously)")

    async def analyze_async(
        self,
        meeting_state: MeetingState,
        participant_id: str,
        current_signal_scores: Optional[list] = None,
    ) -> SignalScore:
        """
        Perform asynchronous LLM reasoning for a participant.

        Args:
            meeting_state: Current meeting snapshot.
            participant_id: The participant to evaluate.
            current_signal_scores: Pre-computed scores from other signals.

        Returns:
            A SignalScore with LLM-generated reasoning.
        """
        # Check cache first
        cached = self._cache.get(participant_id)
        if cached:
            score, reasoning, short_explanation, ts = cached
            if datetime.utcnow() - ts < timedelta(seconds=_CACHE_TTL_SECONDS):
                return self._make_score(score, reasoning)

        participant = meeting_state.participants.get(participant_id)
        if not participant:
            return self._unavailable("Participant not found")

        if not settings.openai_api_key:
            return self._make_score(
                0.5,
                "OpenAI API key not configured — using rule-based signals only",
                is_available=False,
            )

        try:
            prompt = self._build_prompt(meeting_state, participant_id, current_signal_scores)
            response = await self._call_llm(prompt)
            score = response.get("score", 0.5)
            reasoning = response.get("reasoning", "LLM provided no reasoning")
            short_explanation = response.get("short_explanation", "LLM analysis complete")

            # Cache the result
            self._cache[participant_id] = (score, reasoning, short_explanation, datetime.utcnow())

            signal = self._make_score(score, reasoning)
            # Attach short explanation as extra metadata
            signal.explanation = f"[LLM] {reasoning}"
            return signal

        except openai.RateLimitError:
            logger.warning("OpenAI rate limit hit — using neutral score")
            return self._make_score(0.5, "LLM rate limit — using rule-based signals", is_available=False)
        except openai.AuthenticationError:
            logger.error("OpenAI authentication failed — check API key")
            return self._make_score(0.5, "LLM authentication error", is_available=False)
        except Exception as exc:
            logger.error(f"LLM reasoning failed: {exc}")
            return self._make_score(0.5, f"LLM error: {str(exc)[:100]}", is_available=False)

    def _build_prompt(
        self,
        meeting_state: MeetingState,
        participant_id: str,
        signal_scores: Optional[list] = None,
    ) -> str:
        """Build the LLM prompt with all available meeting context."""
        participant = meeting_state.participants[participant_id]
        meta = meeting_state.candidate_metadata

        # Format all participants
        join_order = meeting_state.join_order
        participants_info = []
        for pid, p in meeting_state.participants.items():
            position = join_order.index(pid) + 1 if pid in join_order else "?"
            total_speaking = sum(
                pp.total_speaking_seconds for pp in meeting_state.participants.values()
            )
            fraction = (
                f"{p.total_speaking_seconds/total_speaking:.0%}"
                if total_speaking > 0 else "0%"
            )
            participants_info.append(
                f"  - {p.display_name} (ID: {pid[:8]}): "
                f"joined #{position}, speaks {fraction} of time, "
                f"camera {'ON' if p.camera_on else 'OFF'}, "
                f"screenshare {'ON' if p.is_screen_sharing else 'OFF'}"
            )

        # Recent transcript
        recent_transcript = ""
        if meeting_state.transcript_segments:
            recent_segs = meeting_state.transcript_segments[-5:]
            for seg in recent_segs:
                speaker = meeting_state.participants.get(seg.get("participant_id", ""), None)
                speaker_name = speaker.display_name if speaker else "Unknown"
                recent_transcript += f"  [{speaker_name}]: {seg.get('text', '')[:100]}\n"

        # Signal scores summary
        signal_summary = ""
        if signal_scores:
            for s in signal_scores:
                if hasattr(s, 'signal_name') and s.is_available:
                    signal_summary += f"  - {s.signal_name}: {s.score:.2f} — {s.explanation[:80]}\n"

        return f"""You are Sherlock, an AI system that identifies interview candidates in live video meetings.

MEETING CONTEXT:
Platform: {meeting_state.platform}
Duration: ~{len(meeting_state.events)} events recorded

EXPECTED CANDIDATE:
Name: {meta.name if meta else 'Unknown'}
Email: {meta.email if meta else 'Unknown'}
Known Interviewers: {', '.join(meta.interviewer_names) if meta and meta.interviewer_names else 'None provided'}

CURRENT PARTICIPANTS ({len(meeting_state.participants)} total):
{chr(10).join(participants_info)}

PARTICIPANT BEING EVALUATED:
Name: {participant.display_name}
Join position: #{join_order.index(participant_id) + 1 if participant_id in join_order else '?'} of {len(join_order)}
Speaking time: {participant.total_speaking_seconds:.0f}s across {participant.speaking_sessions} sessions
Camera: {'ON' if participant.camera_on else 'OFF'}
Name history: {participant.name_history if participant.name_history else 'No name changes'}

ALGORITHMIC SIGNAL SCORES:
{signal_summary if signal_summary else '  No pre-computed signals available'}

RECENT TRANSCRIPT (last 5 segments):
{recent_transcript if recent_transcript else '  No transcript yet'}

TASK:
Based on ALL available evidence, estimate the probability that "{participant.display_name}" is the interview candidate.

Consider:
1. Does the name match the expected candidate? (accounting for nicknames, partial matches)
2. Is this person's speaking pattern consistent with a candidate vs. interviewer vs. observer?
3. Are there behavioral signals (camera, join order) suggesting candidate behavior?
4. Does the transcript reveal any name mentions or role-indicating language?
5. Are they excluded by being a known interviewer?

Respond with ONLY valid JSON in this exact format:
{{
  "score": <float between 0.0 and 1.0>,
  "reasoning": "<2-3 sentences explaining your assessment>",
  "short_explanation": "<12 words max summary>"
}}"""

    async def _call_llm(self, prompt: str) -> dict:
        """Call the OpenAI API and parse the JSON response."""
        client = self._get_client()
        response = await client.chat.completions.create(
            model=settings.openai_model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a precise AI reasoning engine. Always respond with valid JSON only. "
                        "Never include markdown, code blocks, or any text outside the JSON object."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            temperature=0.1,
            max_tokens=300,
            response_format={"type": "json_object"},
        )

        content = response.choices[0].message.content or "{}"
        parsed = json.loads(content)

        # Validate and clamp score
        if "score" in parsed:
            parsed["score"] = max(0.0, min(1.0, float(parsed["score"])))
        else:
            parsed["score"] = 0.5

        return parsed

    def invalidate_cache(self, participant_id: Optional[str] = None) -> None:
        """Force cache invalidation for a participant (or all)."""
        if participant_id:
            self._cache.pop(participant_id, None)
        else:
            self._cache.clear()
