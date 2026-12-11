"""Download google/medsiglip-448 (gated, HAI-DEF terms) and keep only the vision tower.

    HF_TOKEN=... python scripts/fetch_medsiglip_vision.py <out_dir>

Writes <out_dir>/model.safetensors with the "vision_model.*" tensors, unchanged, so the embeddings match the
validated ones exactly. config.json and preprocessor_config.json come from ml/second_reader/medsiglip/
(SiglipVisionModel's own save_pretrained output). Needs only huggingface_hub + safetensors + numpy, so it runs
in a light Cloud Build step: the 3.5 GB download stays inside Google's network instead of leaving a laptop.
"""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

from huggingface_hub import hf_hub_download
from safetensors import safe_open
from safetensors.numpy import save_file

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
src = hf_hub_download("google/medsiglip-448", "model.safetensors", token=os.environ["HF_TOKEN"])
with safe_open(src, framework="numpy") as f:
    vision = {k: f.get_tensor(k) for k in f.keys() if k.startswith("vision_model.")}
save_file(vision, str(out / "model.safetensors"), metadata={"format": "pt"})
here = Path(__file__).resolve().parents[1] / "ml" / "second_reader" / "medsiglip"
for name in ("config.json", "preprocessor_config.json"):
    shutil.copy(here / name, out / name)
print(f"kept {len(vision)} vision tensors -> {out}")
