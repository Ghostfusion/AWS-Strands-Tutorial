#!/usr/bin/env bash
# Deploy the real Python lab runner as a public Google Cloud Function (gen2).
#
# Usage:
#   scripts/deploy_lab_runner.sh [project-id] [region]
#
# Override defaults with GCP_PROJECT, GCP_REGION, FUNCTION_NAME, GCLOUD_BIN.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT="${1:-${GCP_PROJECT:-gen-lang-client-0223527689}}"
REGION="${2:-${GCP_REGION:-us-central1}}"
FUNCTION="${FUNCTION_NAME:-strands-lab-runner}"
GCLOUD="${GCLOUD_BIN:-gcloud}"
STAGE="$ROOT/.deploy/lab_runner"

rm -rf "$STAGE"
mkdir -p "$STAGE"
cp "$ROOT/serverless/lab_runner/main.py" "$STAGE/main.py"
cp "$ROOT/serverless/lab_runner/requirements.txt" "$STAGE/requirements.txt"
cp -R "$ROOT/labs" "$STAGE/labs"
find "$STAGE/labs" -name '__pycache__' -type d -prune -exec rm -rf {} +

SOURCE_PATH="$STAGE"
if command -v cygpath >/dev/null 2>&1; then
  SOURCE_PATH="$(cygpath -w "$STAGE")"
fi

"$GCLOUD" functions deploy "$FUNCTION" \
  --gen2 \
  --project="$PROJECT" \
  --region="$REGION" \
  --runtime=python314 \
  --entry-point=lab_runner \
  --trigger-http \
  --allow-unauthenticated \
  --source="$SOURCE_PATH" \
  --memory=512Mi \
  --cpu=1 \
  --timeout=60s \
  --max-instances=2 \
  --concurrency=2

URL=$("$GCLOUD" functions describe "$FUNCTION" --gen2 --project="$PROJECT" --region="$REGION" --format='value(serviceConfig.uri)')
echo "Lab runner URL: $URL"
