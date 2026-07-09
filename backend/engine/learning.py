import json
import os
import logging
from typing import Dict
from models import IdentificationResult

logger = logging.getLogger(__name__)

class ContinuousLearningEngine:
    def __init__(self, weights_path: str = "data/learned_weights.json"):
        self.weights_path = weights_path
        self._learned_weights: Dict[str, float] = {}
        self._load_weights()

    def _load_weights(self):
        """Load learned weights from disk if they exist."""
        if os.path.exists(self.weights_path):
            try:
                with open(self.weights_path, "r", encoding="utf-8") as f:
                    self._learned_weights = json.load(f)
                logger.info(f"Loaded learned weights from {self.weights_path}")
            except Exception as e:
                logger.warning(f"Failed to load learned weights: {e}")

    def _save_weights(self):
        """Save the current learned weights to disk."""
        os.makedirs(os.path.dirname(self.weights_path), exist_ok=True)
        try:
            with open(self.weights_path, "w", encoding="utf-8") as f:
                json.dump(self._learned_weights, f, indent=4)
        except Exception as e:
            logger.error(f"Failed to save learned weights: {e}")

    def get_weight(self, signal_name: str, default_weight: float) -> float:
        """
        Return the dynamically learned weight for a signal,
        or its hardcoded default if it hasn't been learned yet.
        """
        return self._learned_weights.get(signal_name, default_weight)

    def tune_weights(self, true_candidate_id: str, result: IdentificationResult):
        """
        Adjust weights based on ground-truth feedback.
        
        Args:
            true_candidate_id: The ID of the actual candidate (verified by human).
            result: The most recent IdentificationResult from the meeting.
        """
        logger.info(f"Tuning weights based on ground truth: candidate={true_candidate_id}")
        
        # Find the candidate's confidence object
        target_conf = next((p for p in result.participants if p.participant_id == true_candidate_id), None)
        if not target_conf:
            logger.warning(f"Could not find candidate {true_candidate_id} in result to tune weights.")
            return

        for signal in target_conf.signal_scores:
            if not signal.is_available:
                continue
                
            current_weight = self.get_weight(signal.signal_name, signal.weight)
            
            # If the signal was strong (>0.5) for the correct candidate, increase its weight.
            # If it was weak (<0.5) for the correct candidate, decrease its weight.
            if signal.score > 0.5:
                # Reward (e.g. signal said 0.8, which is good)
                delta = 0.1 * (signal.score - 0.5) * 2  # Scaled by confidence
            else:
                # Penalize (e.g. signal said 0.2, which is bad)
                delta = -0.1 * (0.5 - signal.score) * 2
                
            new_weight = current_weight + delta
            
            # Clamp between 0.1 and 5.0 to prevent runaway weights
            new_weight = max(0.1, min(5.0, new_weight))
            
            self._learned_weights[signal.signal_name] = new_weight
            logger.info(f"Tuned {signal.signal_name}: {current_weight:.2f} -> {new_weight:.2f}")
            
        self._save_weights()

# Singleton instance
learning_engine = ContinuousLearningEngine()
