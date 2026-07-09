"""
Base Signal Analyzer
Abstract base class for all Sherlock signal analyzers.
"""

from abc import ABC, abstractmethod
from typing import TYPE_CHECKING

from models import MeetingState, SignalScore
from engine.learning import learning_engine


class BaseSignalAnalyzer(ABC):
    """
    Abstract base class for all signal analyzers.

    Each signal analyzer is responsible for computing a single probability
    score (0.0–1.0) indicating how likely a given participant is the
    interview candidate, based on one specific signal.
    """

    @property
    @abstractmethod
    def signal_name(self) -> str:
        """Unique identifier for this signal."""
        ...

    @property
    @abstractmethod
    def weight(self) -> float:
        """Contribution weight of this signal in the fusion engine (default static weight)."""
        ...

    @property
    def dynamic_weight(self) -> float:
        """The actual weight to use in fusion (learned weight if available, else static)."""
        return learning_engine.get_weight(self.signal_name, self.weight)

    @abstractmethod
    def analyze(self, meeting_state: MeetingState, participant_id: str) -> SignalScore:
        """
        Compute the signal score for a given participant.

        Args:
            meeting_state: Current snapshot of the meeting.
            participant_id: The participant to evaluate.

        Returns:
            A SignalScore with score, weight, explanation, and availability flag.
        """
        ...

    def _make_score(
        self,
        score: float,
        explanation: str,
        is_available: bool = True,
    ) -> SignalScore:
        """
        Convenience factory for creating a SignalScore.

        Args:
            score: Probability value between 0.0 and 1.0.
            explanation: Human-readable explanation for this score.
            is_available: Whether the signal had enough data to compute.

        Returns:
            A fully populated SignalScore instance.
        """
        return SignalScore(
            signal_name=self.signal_name,
            score=max(0.0, min(1.0, score)),
            weight=self.dynamic_weight,
            explanation=explanation,
            is_available=is_available,
        )

    def _unavailable(self, reason: str = "Insufficient data") -> SignalScore:
        """Return a neutral unavailable score with explanation."""
        return self._make_score(0.5, reason, is_available=False)
