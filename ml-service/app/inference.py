import hashlib
import json
import re
from pathlib import Path

import joblib
import numpy as np

from app.text import LABELS


class Predictor:
    def __init__(self, path: Path):
        # A hash detects accidental mismatch, NOT a malicious artifact+manifest pair.
        # Both files must be trusted deployment inputs. Never accept upload/download paths.
        metadata = json.loads(path.with_name("metadata.json").read_text(encoding="utf-8"))
        if hashlib.sha256(path.read_bytes()).hexdigest() != metadata["artifactSha256"]:
            raise ValueError("Artifact mismatch")
        bundle = joblib.load(path)
        self.model = bundle["pipeline"]
        self.version = bundle["modelVersion"]
        if set(self.model.classes_) != set(LABELS) or bundle["labels"] != list(LABELS) or not re.fullmatch(r"[A-Za-z0-9._-]{1,64}", self.version):
            raise ValueError("Invalid model contract")
        self.predict("Startup model readiness probe")

    def predict(self, description: str) -> dict:
        probabilities = self.model.predict_proba([description])[0]
        if not np.isfinite(probabilities).all() or (probabilities < 0).any() or (probabilities > 1).any():
            raise ValueError("Invalid probabilities")
        index = int(np.argmax(probabilities))
        return {"categoryCode": str(self.model.classes_[index]), "confidence": float(probabilities[index]), "modelVersion": self.version}
