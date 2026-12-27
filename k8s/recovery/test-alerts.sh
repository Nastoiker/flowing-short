#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
sed '1,/^spec:/d; s/^  //' alerts.yaml > "$work/rules.yaml"
cp alerts.test.yaml "$work/"
chmod 755 "$work"
chmod 644 "$work"/*.yaml
if command -v cygpath >/dev/null; then export MSYS_NO_PATHCONV=1; workdir=$(cygpath -m "$work"); else workdir=$work; fi
docker run --rm --network none --read-only --tmpfs /tmp:mode=1777,size=128m --entrypoint /bin/promtool \
  -v "$workdir:/tests:ro" -w /tests \
  prom/prometheus:v3.5.0@sha256:63805ebb8d2b3920190daf1cb14a60871b16fd38bed42b857a3182bc621f4996 \
  test rules alerts.test.yaml
