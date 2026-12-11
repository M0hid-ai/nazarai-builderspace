#!/usr/bin/env bash
# Build and deploy the voice counsellor relay (live/) to Cloud Run in us-central1, where Vertex AI serves
# the Gemini Live models.
#
#   SETUP=1 bash scripts/deploy_live_relay.sh   # first run: ticket secret + access for the service identity
#   bash scripts/deploy_live_relay.sh           # build + deploy
#
# The relay runs as the nazarai-vertex service account (roles/aiplatform.user only), so it holds no Google
# key. The ticket secret is shared with the Vercel gateway (LIVE_TICKET_SECRET), which signs tickets.
# Cost guards: min 0 / max 1 instance, sessions capped by length, concurrency and a daily count in relay.py.
set -euo pipefail

PROJECT="${GCP_PROJECT:-nazarai-gdg}"
REGION="${LIVE_REGION:-us-central1}"
AR_REGION="${AR_REGION:-asia-southeast1}"   # reuse the existing registry (and its cleanup policy)
SERVICE="${SERVICE:-nazarai-live}"
REPO="${AR_REPO:-nazarai}"
SECRET="${SECRET:-nazarai-live-ticket-key}"
SA="${LIVE_SA:-nazarai-vertex@$PROJECT.iam.gserviceaccount.com}"
MODEL="${LIVE_MODEL:-gemini-3.8-live}"
ORIGINS="${ALLOWED_ORIGINS:-https://nazarai-builderspace.vercel.app}"
PYTHON="${PYTHON:-python}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TAG="$(git -C "$ROOT" rev-parse --short HEAD)-$(date +%Y%m%d%H%M%S)"
IMAGE="$AR_REGION-docker.pkg.dev/$PROJECT/$REPO/$SERVICE:$TAG"
G=(--project="$PROJECT" --quiet)

if [[ "${SETUP:-0}" == "1" ]]; then
  if ! gcloud secrets describe "$SECRET" "${G[@]}" >/dev/null 2>&1; then
    "$PYTHON" -c "import secrets; print(secrets.token_urlsafe(48), end='')" |
      gcloud secrets create "$SECRET" --data-file=- --replication-policy=automatic "${G[@]}"
  fi
  gcloud secrets add-iam-policy-binding "$SECRET" "${G[@]}" \
    --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor >/dev/null
  number="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
  gcloud artifacts repositories add-iam-policy-binding "$REPO" --location="$AR_REGION" "${G[@]}" \
    --member="serviceAccount:service-$number@serverless-robot-prod.iam.gserviceaccount.com" \
    --role=roles/artifactregistry.reader >/dev/null
fi

gcloud builds submit "$ROOT/live" --tag="$IMAGE" --region="$AR_REGION" "${G[@]}"
gcloud run deploy "$SERVICE" --image="$IMAGE" --region="$REGION" "${G[@]}" \
  --service-account="$SA" \
  --cpu=1 --memory=512Mi --min-instances=0 --max-instances=1 --concurrency=20 --timeout=600 \
  --allow-unauthenticated \
  --set-env-vars="^@^VERTEX_PROJECT=$PROJECT@LIVE_MODEL=$MODEL@LIVE_LOCATION=$REGION@ALLOWED_ORIGINS=$ORIGINS" \
  --set-secrets="LIVE_TICKET_SECRET=$SECRET:latest"
gcloud run services describe "$SERVICE" --region="$REGION" --format='value(status.url)' "${G[@]}"
