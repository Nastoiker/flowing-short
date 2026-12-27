#!/usr/bin/env bash
# For disposable kind clusters only. Never modify application rows.
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
ctx=kind-flowing-short-review
ns=flowing-short
k() { kubectl --context "$ctx" -n "$ns" "$@"; }
[ "$(k get nodes -o name)" = "node/flowing-short-review-control-plane" ]
k apply -k k8s/recovery
job=check-$(date -u +%s)
k create job "$job" --from=cronjob/verified-backup
if ! k wait --for=condition=complete "job/$job" --timeout=240s; then
  k logs "job/$job" --all-containers || true
  exit 1
fi
log=$(k logs "job/$job")
echo "$log"
id=$(awk '/^BACKUP_OK / {print $2}' <<<"$log")
[[ $id =~ ^short-[0-9]{8}T[0-9]{6}Z-[a-zA-Z0-9]{8}$ ]]
result=$(bash k8s/recovery/restore-local.sh "$ctx" "$id")
echo "$result"
grep -Fx "RESTORE_OK $id" <<<"$result"
grep -Eq '^Video [1-9][0-9]*$' <<<"$result"
grep -Eq '^UserModel [1-9][0-9]*$' <<<"$result"
