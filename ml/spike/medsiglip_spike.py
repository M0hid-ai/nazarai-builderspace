"""MedSigLIP second-reader go/no-go spike. Criteria are fixed in DECISIONS.md ("BuilderSpace 2026").

Probe: MedSigLIP image embedding -> logistic regression for referable DR (grade >= 2), trained on IDRiD.
Test: Messidor-2, never seen by either model. The deployed EfficientNet is scored on the same images.

    MEDSIGLIP_MODEL_ID=... HF_TOKEN=... python ml/spike/medsiglip_spike.py \
        --idrid <dir with IDRiD parquets> --messidor <dir with Messidor-2 parquets> --cache <dir> [--limit N]

HF_TOKEN must be able to read MEDSIGLIP_MODEL_ID (gated) and the private NazarAI model repo
(NAZARAI_MODEL_REPO). Embeddings and main-model scores are cached, so re-runs are cheap.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from nazarai_ml.decision import decide  # noqa: E402
from nazarai_ml.preprocess import crop_black_border, decode_image, pad_to_square  # noqa: E402
from nazarai_ml.quality import assess_quality  # noqa: E402

PROBE_TARGET_SPEC = 0.90   # probe threshold: 90% out-of-fold specificity on IDRiD (pre-registered)
GO_MIN_AUC = 0.85          # (a)
GO_MAX_SPEC_DROP = 0.05    # (b)


def env(name: str) -> str:
    v = os.environ.get(name)
    if not v:
        sys.exit(f"set {name}")
    return v


def load_parquets(folder: Path, limit: int | None, seed: int = 0) -> pd.DataFrame:
    files = sorted(folder.rglob("*.parquet"))
    if not files:
        sys.exit(f"no parquet files under {folder}")
    df = pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)
    df["grade"] = df["label"].astype(int)
    df["img"] = df["image"].map(lambda d: d["bytes"])
    df = df[["img", "grade"]]
    if limit and limit < len(df):  # stratified subsample keeps the referable rate
        df = df.groupby(df.grade >= 2, group_keys=False).apply(
            lambda g: g.sample(max(1, round(len(g) * limit / len(df))), random_state=seed))
    return df.reset_index(drop=True)


def fundus_square(data: bytes) -> np.ndarray:
    return pad_to_square(crop_black_border(decode_image(data)))


def embed(df: pd.DataFrame, cache: Path, model_id: str, token: str, batch: int = 8) -> np.ndarray:
    if cache.exists():
        e = np.load(cache)
        if len(e) == len(df):
            return e
    import torch
    from PIL import Image
    from transformers import AutoImageProcessor, AutoModel

    torch.set_num_threads(max(1, (os.cpu_count() or 4) - 2))  # leave headroom so the laptop stays usable
    model = AutoModel.from_pretrained(model_id, token=token).eval()
    proc = AutoImageProcessor.from_pretrained(model_id, token=token)  # images only: no tokenizer needed
    out, t0 = [], time.time()
    for i in range(0, len(df), batch):
        imgs = [Image.fromarray(fundus_square(b)) for b in df.img.iloc[i:i + batch]]
        with torch.inference_mode():
            px = proc(images=imgs, return_tensors="pt")["pixel_values"]
            f = model.get_image_features(pixel_values=px)
            f = getattr(f, "pooler_output", f)  # newer transformers return an output object
        out.append(torch.nn.functional.normalize(f, dim=-1).numpy())
        done = i + len(imgs)
        print(f"  embed {cache.stem}: {done}/{len(df)}  {(time.time() - t0) / done:.2f}s/img", flush=True)
    e = np.concatenate(out)
    np.save(cache, e)
    return e


def main_model_scores(df: pd.DataFrame, cache: Path, token: str) -> pd.DataFrame:
    if cache.exists():
        s = pd.read_csv(cache)
        if len(s) == len(df):
            return s
    from huggingface_hub import hf_hub_download
    from nazarai_ml.scorer import ModelConfig, OnnxScorer

    repo = env("NAZARAI_MODEL_REPO")
    cfg = ModelConfig.load(hf_hub_download(repo, "model_config.json", token=token))
    scorer = OnnxScorer(hf_hub_download(repo, "model.onnx", token=token), cfg)
    rows = []
    for i, b in enumerate(df.img):
        img = decode_image(b)
        q = assess_quality(img)
        score, views, _, _ = scorer.score(img)
        d = decide(score, views, cfg.decision_config())
        rows.append({"score": score, "main_referable": bool(d.referable), "main_grade": d.grade,
                     "quality_ok": bool(q.ok)})
        if (i + 1) % 50 == 0:
            print(f"  main model: {i + 1}/{len(df)}", flush=True)
    s = pd.DataFrame(rows)
    s.to_csv(cache, index=False)
    return s


def sens_spec(y: np.ndarray, pred: np.ndarray) -> tuple[float, float]:
    tp, fn = int((pred & y).sum()), int((~pred & y).sum())
    tn, fp = int((~pred & ~y).sum()), int((pred & ~y).sum())
    return tp / max(tp + fn, 1), tn / max(tn + fp, 1)


def boot_auc(y: np.ndarray, p: np.ndarray, n: int = 1000, seed: int = 0) -> list[float]:
    from sklearn.metrics import roc_auc_score

    rng, vals = np.random.default_rng(seed), []
    for _ in range(n):
        i = rng.integers(0, len(y), len(y))
        if y[i].min() != y[i].max():
            vals.append(roc_auc_score(y[i], p[i]))
    return [round(float(np.percentile(vals, 2.5)), 4), round(float(np.percentile(vals, 97.5)), 4)]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--idrid", type=Path, required=True)
    ap.add_argument("--messidor", type=Path, required=True)
    ap.add_argument("--cache", type=Path, required=True)
    ap.add_argument("--limit", type=int, help="stratified Messidor-2 subsample for a quick look")
    ap.add_argument("--main-only", action="store_true", help="only score the deployed model on Messidor-2 (no MedSigLIP access needed)")
    ap.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "reports" / "medsiglip_spike.json")
    a = ap.parse_args()
    token = env("HF_TOKEN")
    a.cache.mkdir(parents=True, exist_ok=True)
    if a.main_only:
        mess = load_parquets(a.messidor, a.limit)
        tag = f"_n{len(mess)}" if a.limit else ""
        main = main_model_scores(mess, a.cache / f"main_messidor{tag}.csv", token)
        print(f"main model scored on {len(main)} Messidor-2 images -> cached; run without --main-only for the spike")
        return
    model_id = env("MEDSIGLIP_MODEL_ID")

    from sklearn.linear_model import LogisticRegressionCV
    from sklearn.metrics import roc_auc_score, roc_curve
    from sklearn.model_selection import StratifiedKFold, cross_val_predict

    idrid = load_parquets(a.idrid, None)
    mess = load_parquets(a.messidor, a.limit)
    tag = f"_n{len(mess)}" if a.limit else ""
    print(f"IDRiD {len(idrid)} (referable {(idrid.grade >= 2).mean():.1%}), "
          f"Messidor-2 {len(mess)} (referable {(mess.grade >= 2).mean():.1%})")

    x_tr = embed(idrid, a.cache / "emb_idrid.npy", model_id, token)
    y_tr = (idrid.grade >= 2).to_numpy()
    x_te = embed(mess, a.cache / f"emb_messidor{tag}.npy", model_id, token)
    y_te = (mess.grade >= 2).to_numpy()

    # Probe and its threshold come from IDRiD only.
    probe = LogisticRegressionCV(Cs=10, cv=5, scoring="roc_auc", max_iter=5000)
    oof = cross_val_predict(probe, x_tr, y_tr, cv=StratifiedKFold(5, shuffle=True, random_state=0),
                            method="predict_proba")[:, 1]
    fpr, _, thr = roc_curve(y_tr, oof)
    t = float(thr[np.searchsorted(fpr, 1 - PROBE_TARGET_SPEC, side="right") - 1])
    probe.fit(x_tr, y_tr)

    p_te = probe.predict_proba(x_te)[:, 1]
    probe_ref = p_te >= t
    main = main_model_scores(mess, a.cache / f"main_messidor{tag}.csv", token)
    main_ref = main.main_referable.to_numpy()
    combined = main_ref | probe_ref

    def block(mask: np.ndarray) -> dict:
        y, m, pr, c = y_te[mask], main_ref[mask], probe_ref[mask], combined[mask]
        ms, mp = sens_spec(y, m)
        ps, pp = sens_spec(y, pr)
        cs, cp = sens_spec(y, c)
        return {
            "n": int(mask.sum()), "referable": int(y.sum()),
            "probe": {"auc": round(float(roc_auc_score(y, p_te[mask])), 4), "auc_95ci": boot_auc(y, p_te[mask]),
                      "sens": round(ps, 4), "spec": round(pp, 4)},
            "main": {"auc": round(float(roc_auc_score(y, main.score.to_numpy()[mask])), 4),
                     "sens": round(ms, 4), "spec": round(mp, 4)},
            "main_or_probe": {"sens": round(cs, 4), "spec": round(cp, 4)},
            "rescued_referable": int((y & ~m & pr).sum()),
            "extra_false_referrals": int((~y & ~m & pr).sum()),
            "spec_drop": round(mp - cp, 4),
        }

    everything = block(np.ones(len(mess), bool))
    gated = block(main.quality_ok.to_numpy())
    never_downgrades = bool((combined >= main_ref).all())
    go = {"a_auc": everything["probe"]["auc"] >= GO_MIN_AUC,
          "b_spec_drop": everything["spec_drop"] <= GO_MAX_SPEC_DROP,
          "c_never_downgrades": never_downgrades}
    report = {
        "model_id": model_id, "probe_trained_on": f"IDRiD ({len(idrid)} images)",
        "probe_threshold": round(t, 4), "probe_oof_auc_idrid": round(float(roc_auc_score(y_tr, oof)), 4),
        "test_set": "Messidor-2" + (f" (stratified subsample n={len(mess)})" if a.limit else ""),
        "all_images": everything, "quality_gate_accepted": gated,
        "go_criteria": go, "verdict": "GO" if all(go.values()) and not a.limit else
        ("NO-GO" if not all(go.values()) else "provisional GO (subsample)"),
    }
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps(report, indent=2))
    if all(go.values()) and not a.limit:  # the validated probe is the served probe
        import joblib

        joblib.dump({"probe": probe, "threshold": t, "model_id": model_id}, a.cache / "second_reader_probe.joblib")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
