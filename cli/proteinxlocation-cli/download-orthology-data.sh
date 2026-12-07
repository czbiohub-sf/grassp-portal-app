#!/usr/bin/env bash
set -euo pipefail

# --- Magic variable: change this or override via env/CLI ---
VERSION="${1:-${VERSION:-8.2.0}}"

BASE_URL="https://download.alliancegenome.org/${VERSION}/ORTHOLOGY-ALLIANCE-JSON/COMBINED"
FILENAME="ORTHOLOGY-ALLIANCE-JSON_COMBINED_2.json.gz"
URL="${BASE_URL}/${FILENAME}"

echo "Downloading ${URL}"

# Prefer curl, fall back to wget
if command -v curl >/dev/null 2>&1; then
  curl -fL --retry 3 -C - -o "${FILENAME}" "${URL}"
  gzip -df $FILENAME
else
  echo "Error: need 'curl'  installed." >&2
  exit 1
fi

echo "Saved to ${FILENAME}"
