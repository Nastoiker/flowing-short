#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
ctx=$1
id=$2
ns=flowing-short
[[ -n $ctx && $ctx != -* ]]
[[ $id =~ ^short-[0-9]{8}T[0-9]{6}Z-[a-zA-Z0-9]{8}$ ]] || exit 64
k() { kubectl --context "$ctx" -n "$ns" "$@"; }
target=recovered-$(date -u +%s)-$RANDOM
render() {
  sed -e "s/SNAPSHOT/$id/" -e "s/recovery-target/$target/g" -e "s/isolated-restore/$target/g" k8s/recovery/restore.template.yaml
}
# Never submit a Job if creation of a fresh volume failed.
render | awk '/^---/{skip=1} !skip' | k create -f -
echo "Restore target: $target"
render | awk 'copy; /^---/{copy=1}' | k create -f -
if ! k wait --for=condition=complete "job/$target" --timeout=2700s; then
  k logs "job/$target" --all-containers || true
  exit 1
fi
result=$(k logs "job/$target")
echo "$result"
grep -Fx "RESTORE_OK $id" <<<"$result"
