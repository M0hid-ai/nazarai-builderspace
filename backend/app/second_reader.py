"""MedSigLIP second reader (Google Health AI Developer Foundations, google/medsiglip-448).

MedSigLIP's vision tower turns the fundus photo into an embedding; a logistic probe trained on IDRiD turns
that into a probability of referable DR. Validated on Messidor-2 before shipping (ml/reports/medsiglip_spike.json,
DECISIONS.md): probe AUC 0.945, and "refer if either model says refer" lifted sensitivity 93.9% -> 96.3% for a
3.4-point specificity cost.

It can only escalate. The flag is applied in the database (public.apply_second_read), which never lowers a
grade, urgency or referral. Preprocessing matches the validation exactly: decode -> crop_black_border ->
pad_to_square -> MedSigLIP's own image processor (448 px).
"""
from __future__ import annotations

import json
import logging
import threading
import time
from pathlib import Path

import numpy as np

from nazarai_ml.preprocess import crop_black_border, pad_to_square

log = logging.getLogger("nazarai.second_reader")


class SecondReader:
    def __init__(self, model_dir: Path, probe_path: Path, threads: int):
        self.model_dir, self.probe_path, self.threads = model_dir, probe_path, threads
        self.model = None
        self.processor = None
        self._warm = False
        self.error: str | None = None
        self._lock = threading.Lock()  # one read at a time: it already uses every thread it is given
        self._load_lock = threading.Lock()
        probe = json.loads(probe_path.read_text(encoding="utf-8")) if probe_path.exists() else {}
        self.model_id: str = probe.get("model_id", "")
        self.coef = np.asarray(probe.get("coef", []), dtype=np.float64)
        self.intercept = float(probe.get("intercept", 0.0))
        self.threshold = float(probe.get("threshold", 1.0))

    @property
    def ready(self) -> bool:
        return self.model is not None and self._warm

    @property
    def available(self) -> bool:
        """Weights and probe are present and loading has not failed (it may not be loaded yet)."""
        return bool(self.coef.size) and (self.model_dir / "config.json").exists() and self.error is None

    def ensure_loaded(self) -> bool:
        """Loads on first use, inside a request. Cloud Run gives an instance CPU only while it handles a
        request, so a background load after startup would crawl. Returns whether the reader is ready."""
        if self.ready or self.error:
            return self.ready
        with self._load_lock:
            if not self.ready and not self.error:
                self.load()
        return self.ready

    def load(self) -> None:
        """Blocking. Call through ensure_loaded()."""
        try:
            if not self.coef.size:
                raise FileNotFoundError(f"probe missing: {self.probe_path}")
            if not (self.model_dir / "config.json").exists():
                raise FileNotFoundError(f"MedSigLIP vision weights missing in {self.model_dir}")
            import torch
            from transformers import AutoImageProcessor, SiglipVisionModel

            t0 = time.perf_counter()
            model = SiglipVisionModel.from_pretrained(str(self.model_dir)).eval()
            processor = AutoImageProcessor.from_pretrained(str(self.model_dir))
            if model.config.hidden_size != self.coef.size:
                raise ValueError(f"probe expects {self.coef.size}-d embeddings, model gives {model.config.hidden_size}")
            self.processor, self.model = processor, model
            torch.set_num_threads(self.threads)
            self._warm = True  # the first real read doubles as the warm-up
            log.info("second reader %s ready in %.1f s", self.model_id, time.perf_counter() - t0)
        except Exception as exc:
            self.model = None
            self.error = f"{type(exc).__name__}: {exc}"
            log.error("second reader not loaded: %s", self.error)

    def read(self, img_rgb: np.ndarray) -> float:
        """Probability of referable DR from the probe on the MedSigLIP embedding."""
        import torch
        from PIL import Image

        square = Image.fromarray(pad_to_square(crop_black_border(img_rgb)))
        with self._lock, torch.inference_mode():
            px = self.processor(images=[square], return_tensors="pt")["pixel_values"]
            emb = self.model(pixel_values=px).pooler_output
            emb = torch.nn.functional.normalize(emb, dim=-1)[0].double().numpy()
        return float(1.0 / (1.0 + np.exp(-(emb @ self.coef + self.intercept))))
