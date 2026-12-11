#!/usr/bin/env bash
# Build and deploy the NazarAI ML service to Google Cloud Run.
#
#   HF_TOKEN=... NAZARAI_MODEL_REPO=owner/repo bash scripts/deploy_cloud_run.sh            # build + deploy
#   SETUP=1 HF_TOKEN=... NAZARAI_MODEL_REPO=owner/repo bash scripts/deploy_cloud_run.sh    # first run: registry, cleanup policy, secret
#
# HF_TOKEN is used only on this machine to fetch the private model artefacts, which are baked into the
# private image. The service's X-API-Key lives in Secret Manager as $SECRET.
# Cost guards: min 0 / max 1 instance, Artifact Registry keeps the 3 newest images.
set -euo pipefail

PROJECT="${GCP_PROJECT:-nazarai-gdg}"
REGION="${GCP_REGION:-asia-southeast1}"   # Singapore, next to Vercel sin1 and Supabase
SERVICE="${SERVICE:-nazarai-ml}"
REPO="${AR_REPO:-nazarai}"
SECRET="${SECRET:-nazarai-ml-api-key}"
PYTHON="${PYTHON:-python}"
: "${HF_TOKEN:?set HF_TOKEN (read access to the model repo)}"
: "${NAZARAI_MODEL_REPO:?set NAZARAI_MODEL_REPO}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TAG="$(git -C "$ROOT" rev-parse --short HEAD)-$(date +%Y%m%d%H%M%S)"
IMAGE="$REGION-docker.pkg.dev/$PROJECT/$REPO/$SERVICE:$TAG"
G=(--project="$PROJECT" --quiet)

if [[ "${SETUP:-0}" == "1" ]]; then
  gcloud artifacts repositories describe "$REPO" --location="$REGION" "${G[@]}" >/dev/null 2>&1 ||
    gcloud artifacts repositories create "$REPO" --repository-format=docker --location="$REGION" "${G[@]}"
  policy="$(mktemp)"
  cat >"$policy" <<'EOF'
[{"name": "keep-newest-3", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 3}},
 {"name": "delete-older", "action": {"type": "Delete"}, "condition": {"olderThan": "86400s"}}]
EOF
  gcloud artifacts repositories set-cleanup-policies "$REPO" --location="$REGION" --policy="$policy" --no-dry-run "${G[@]}"
  if ! gcloud secrets describe "$SECRET" "${G[@]}" >/dev/null 2>&1; then
    "$PYTHON" -c "import secrets; print(secrets.token_urlsafe(32), end='')" |
      gcloud secrets create "$SECRET" --data-file=- --replication-policy=automatic "${G[@]}"
  fi
  number="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
  gcloud secrets add-iam-policy-binding "$SECRET" "${G[@]}" \
    --member="serviceAccount:$number-compute@developer.gserviceaccount.com" \
    --role=roles/secretmanager.secretAccessor >/dev/null
fi

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/backend" "$STAGE/ml" "$STAGE/weights" "$STAGE/medsiglip"
cp "$ROOT/backend/Dockerfile.cloudrun" "$STAGE/Dockerfile"
cp "$ROOT/backend/requirements.txt" "$STAGE/backend/"
cp -r "$ROOT/backend/app" "$STAGE/backend/app"
cp -r "$ROOT/ml/src" "$ROOT/ml/reports" "$ROOT/ml/second_reader" "$STAGE/ml/"
# MedSigLIP vision tower. Without it the second reader stays off and grading is unaffected. Two ways in:
#   MEDSIGLIP_SECRET=medsiglip-hf-token  Cloud Build downloads it with the HF token kept in Secret Manager
#                                        (fast: the 3.5 GB download stays inside Google's network);
#   MEDSIGLIP_DIR=<local export>         or upload a local export from this machine (slow).
if [[ -n "${MEDSIGLIP_DIR:-}" ]]; then cp "$MEDSIGLIP_DIR"/{config.json,model.safetensors,preprocessor_config.json} "$STAGE/medsiglip/"; fi
mkdir -p "$STAGE/scripts" "$STAGE/ml/second_reader"
cp "$ROOT/scripts/fetch_medsiglip_vision.py" "$STAGE/scripts/"
find "$STAGE" -name __pycache__ -type d -prune -exec rm -rf {} +
"$PYTHON" - "$STAGE/weights" <<'EOF'
import os, sys
from huggingface_hub import hf_hub_download
for name in ("model_config.json", "model.onnx", "model.pt"):
    hf_hub_download(os.environ["NAZARAI_MODEL_REPO"], name, token=os.environ["HF_TOKEN"], local_dir=sys.argv[1])
    print("fetched", name)
EOF
rm -rf "$STAGE/weights/.cache"

if [[ -n "${MEDSIGLIP_SECRET:-}" ]]; then
  cat >"$STAGE/cloudbuild.yaml" <<YAML
steps:
- name: python:3.12-slim
  entrypoint: bash
  args: ["-c", "pip install -q huggingface_hub==2.7.0 safetensors==0.8.0 numpy && python scripts/fetch_medsiglip_vision.py medsiglip"]
  secretEnv: ["HF_TOKEN"]
- name: gcr.io/cloud-builders/docker
  args: ["build", "-t", "$IMAGE", "."]
images: ["$IMAGE"]
availableSecrets:
  secretManager:
  - versionName: projects/$PROJECT/secrets/$MEDSIGLIP_SECRET/versions/latest
    env: HF_TOKEN
options:
  diskSizeGb: 100
timeout: 3600s
YAML
  gcloud builds submit "$STAGE" --config="$STAGE/cloudbuild.yaml" --region="$REGION" "${G[@]}"
else
  gcloud builds submit "$STAGE" --tag="$IMAGE" --region="$REGION" "${G[@]}"
fi
gcloud run deploy "$SERVICE" --image="$IMAGE" --region="$REGION" "${G[@]}" \
  --cpu=8 --memory=8Gi --min-instances=0 --max-instances=1 --concurrency=4 --timeout=120 \
  --cpu-boost --allow-unauthenticated \
  --set-secrets="ML_SERVICE_API_KEY=$SECRET:latest"
gcloud run services describe "$SERVICE" --region="$REGION" --format='value(status.url)' "${G[@]}"
