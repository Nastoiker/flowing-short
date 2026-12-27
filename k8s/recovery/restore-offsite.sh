#!/usr/bin/env bash
# Rehydrate a known offsite snapshot into an entirely new PVC without a local vault.
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
ctx=$1
id=$2
ns=flowing-short
[[ -n $ctx && $ctx != -* ]]
[[ $id =~ ^short-[0-9]{8}T[0-9]{6}Z-[a-zA-Z0-9]{8}$ ]] || exit 64
k() { kubectl --context "$ctx" -n "$ns" "$@"; }
target=restore-$(date -u +%s)-$RANDOM
k create -f - <<YAML
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: $target
spec:
  accessModes: [ReadWriteOnce]
  resources: { requests: { storage: 8Gi } }
YAML
echo "Restore target: $target"
k create -f - <<YAML
apiVersion: batch/v1
kind: Job
metadata:
  name: $target
spec:
  activeDeadlineSeconds: 3600
  backoffLimit: 0
  template:
    spec:
      restartPolicy: Never
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        runAsGroup: 1000
        fsGroup: 1000
        seccompProfile: { type: RuntimeDefault }
      initContainers:
        - name: fetch
          image: restic/restic:0.18.0
          command: [restic, restore, latest, --host, flowing-short, --tag, "$id", --target, "/backups/$id", --verify]
          envFrom:
            - secretRef: { name: offsite }
          env:
            - { name: TMPDIR, value: /work }
            - { name: HOME, value: /work }
          securityContext: &locked
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: [ALL] }
          resources: &limits
            requests: { cpu: 100m, memory: 128Mi, ephemeral-storage: 128Mi }
            limits: { cpu: '1', memory: 768Mi, ephemeral-storage: 8Gi }
          volumeMounts:
            - { name: snapshot, mountPath: /backups }
            - { name: scratch, mountPath: /work }
      containers:
        - name: restore
          image: flowing-short-backend:k8s
          command: [bash, /scripts/recovery.sh, restore, "$id"]
          securityContext: *locked
          resources: *limits
          volumeMounts:
            - { name: scripts, mountPath: /scripts, readOnly: true }
            - { name: snapshot, mountPath: /backups, readOnly: true }
            - { name: scratch, mountPath: /work }
            - { name: recovered, mountPath: /recovered }
      volumes:
        - name: scripts
          configMap: { name: recovery-script }
        - name: snapshot
          emptyDir: { sizeLimit: 6Gi }
        - name: scratch
          emptyDir: { sizeLimit: 1Gi }
        - name: recovered
          persistentVolumeClaim: { claimName: $target }
YAML
k wait --for=condition=complete "job/$target" --timeout=3600s
k logs "job/$target" -c restore | grep -Fx "RESTORE_OK $id"
