#!/usr/bin/env bash
# Generate an image (SVG) from the F13 Espresso API.
#
# Usage:
#   ./scripts/generate_image.sh                 # reads prompt.yaml in the repo root
#   ./scripts/generate_image.sh path/to/x.yaml  # reads another prompt file
#
# The prompt file needs a top-level `prompt` key, e.g.
#   prompt: |
#     a red bicycle
#
# Output is saved as output/<timestamp>.svg, with the prompt file copied next
# to it as output/<timestamp>.yaml so you can tell which prompt made which image.
#
# Requires .env in the repo root with ESPRESSO_API_KEY set (see .env.example).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

for cmd in curl jq uv; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: '$cmd' is required but not installed." >&2
    exit 1
  fi
done

if [ -f "$REPO_ROOT/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$REPO_ROOT/.env"
  set +a
fi

: "${ESPRESSO_BASE_URL:=https://ls-espresso-openai-yezmxbhcwq-ew.a.run.app/v1}"

if [ -z "${ESPRESSO_API_KEY:-}" ]; then
  echo "Error: ESPRESSO_API_KEY is not set. Copy .env.example to .env and fill it in." >&2
  exit 1
fi

if [ $# -gt 1 ]; then
  echo "Usage: $0 [prompt.yaml]" >&2
  exit 1
fi

PROMPT_FILE="${1:-$REPO_ROOT/prompt.yaml}"
if [ ! -f "$PROMPT_FILE" ]; then
  echo "Error: prompt file not found: $PROMPT_FILE" >&2
  exit 1
fi

PROMPT="$(uv run --project "$REPO_ROOT" --quiet python - "$PROMPT_FILE" <<'PY'
import sys
try:
    import yaml
except ImportError:
    sys.exit("Error: PyYAML is missing. Run 'uv sync' in the repo root.")
try:
    with open(sys.argv[1]) as f:
        data = yaml.safe_load(f)
except yaml.YAMLError as e:
    sys.exit(f"Error: {sys.argv[1]} is not valid YAML. Indent every prompt line under 'prompt: |'.\n{e}")
prompt = data.get("prompt") if isinstance(data, dict) else None
if not isinstance(prompt, str) or not prompt.strip():
    sys.exit(f"Error: {sys.argv[1]} has no non-empty 'prompt' key.")
print(prompt.strip())
PY
)"

OUTPUT_DIR="$REPO_ROOT/output"
mkdir -p "$OUTPUT_DIR"

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
OUTPUT_FILE="$OUTPUT_DIR/${TIMESTAMP}.svg"

echo "Requesting prompt from: $PROMPT_FILE" >&2

BODY="$(jq -n --arg model "espresso" --arg content "$PROMPT" \
  '{model: $model, messages: [{role: "user", content: $content}]}')"

RESPONSE="$(curl -sS "$ESPRESSO_BASE_URL/chat/completions" \
  -H "Authorization: Bearer $ESPRESSO_API_KEY" \
  -H "Content-Type: application/json" \
  --max-time 300 \
  -d "$BODY")"

ERROR_MESSAGE="$(echo "$RESPONSE" | jq -r '.error.message // empty')"
if [ -n "$ERROR_MESSAGE" ]; then
  echo "Error from Espresso API: $ERROR_MESSAGE" >&2
  exit 1
fi

echo "$RESPONSE" | jq -r '.choices[0].message.content' > "$OUTPUT_FILE"
cp "$PROMPT_FILE" "$OUTPUT_DIR/${TIMESTAMP}.yaml"

echo "Saved: $OUTPUT_FILE"
