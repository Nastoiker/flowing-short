#!/usr/bin/env bash
# Deploy one stateless workload; never roll back schema changes automatically.
set -Eeuo pipefail
ns=flowing-short
name=frontend
container=frontend
ctx=$1
image=$2
[[ -n $ctx && $ctx != -* ]]
k() { kubectl --context "$ctx" --request-timeout=30s -n "$ns" "$@"; }
target=deployment/$name
current() { k get "$target" -o "jsonpath={.spec.template.spec.containers[0].image}"; }
check() {
  local data
  data=$(k get --raw "/api/v1/namespaces/$ns/services/frontend:3000/proxy/health/live") || return 1
  [[ $data == *'"status":"ok"'* ]]
}
if [[ $image == --drill ]]; then
  [[ $ctx == kind-flowing-short-review || $ctx == kind-flowing-delivery || $ctx == kind-guarantee-review ]]
  [[ $(k get nodes -o name) == "node/${ctx#kind-}-control-plane" ]]
else
  [[ $(k get "$target" -o jsonpath='{.spec.template.spec.containers[0].imagePullPolicy}') != Never ]]
  [[ $image =~ ^ghcr.io/[a-z0-9._/-]+@sha256:[0-9a-f]{64}$ ]]
fi
[[ $(k get "$target" -o jsonpath='{.spec.template.spec.containers[0].name}') == "$container" ]]
k rollout status "$target" --timeout=120s --request-timeout=130s
check
previous=$(current)
if [[ $image == "$previous" ]]; then echo "Already deployed"; exit 0; fi
# Atomic comparison protects a concurrent rollout using a different image.
change() {
  local old=$1 next=$2
  k patch "$target" --type=json --patch "$(printf '[{"op":"test","path":"/spec/template/spec/containers/0/image","value":"%s"},{"op":"replace","path":"/spec/template/spec/containers/0/image","value":"%s"}]' "$old" "$next")"
}
[[ $previous =~ ^[a-zA-Z0-9./_:@-]+$ ]]
if [[ $image == --drill ]]; then
  # A failing readiness probe must leave the previous replica serving traffic.
  old=$(k get "$target" -o jsonpath='{.spec.template.spec.containers[0].readinessProbe.httpGet.port}')
  [[ $old =~ ^[a-zA-Z0-9-]+$ && $old != 1 ]]
  revision=$(k get "$target" -o jsonpath='{.metadata.annotations.deployment\.kubernetes\.io/revision}')
  k patch "$target" --type=json --patch '[{"op":"replace","path":"/spec/template/spec/containers/0/readinessProbe/httpGet/port","value":1}]'
  fail=0
  k rollout status "$target" --timeout=15s && fail=1
  check || fail=1
  k rollout undo "$target" --to-revision="$revision"
  k rollout status "$target" --timeout=120s --request-timeout=130s
  check
  [[ $(current) == "$previous" && $fail == 0 ]]
  echo ROLLBACK_OK
  exit
fi
change "$previous" "$image"
if k rollout status "$target" --timeout=240s --request-timeout=250s && [[ $(current) == "$image" ]] && check; then
  echo DEPLOY_OK
  exit 0
fi
echo 'Post-deploy check failed, reverting candidate image' >&2
change "$image" "$previous"
k rollout status "$target" --timeout=240s --request-timeout=250s
check
echo ROLLBACK_OK
exit 1
