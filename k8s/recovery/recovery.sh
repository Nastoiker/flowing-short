#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
export LC_ALL=C
vault=/backups
scratch=/work
mode=$1
keep=$(printenv KEEP || echo 7)
[[ $keep =~ ^([2-9]|[1-9][0-9])$ ]] || exit 64
exec 9<"$vault"
flock -n 9 || { echo "Another recovery operation is active" >&2; exit 75; }
capture() {
  node --input-type=module - "$1/k8s-demo.db" <<'NODE'
import {DatabaseSync,backup} from 'node:sqlite';
const db=new DatabaseSync('/data/k8s-demo.db',{readOnly:true});
try {
  db.exec('PRAGMA busy_timeout=10000');
  await backup(db,process.argv[2]);
} finally { db.close(); }
NODE
}
restore_database() {
  mkdir "$2/data"
  cp "$1/k8s-demo.db" "$2/data/"
  node --input-type=module - "$2/data/k8s-demo.db" <<'NODE'
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
const db=new DatabaseSync(process.argv[2],{readOnly:true});
try {
  assert.deepEqual(db.prepare('PRAGMA integrity_check').all().map(row=>row.integrity_check),['ok']);
  assert.equal(db.prepare('PRAGMA foreign_key_check').get(),undefined);
  for(const name of ['UserModel','Video','OutboxEvent','EventInbox']){
    console.log(name,db.prepare('SELECT count(*) AS total FROM "' + name + '"').get().total);
  }
} finally { db.close(); }
NODE
}
verify() {
  local src=$1 dest=$2
  [[ -d "$src" && ! -L "$src" && -f "$src/COMPLETE" ]]
  (cd "$src"; sha256sum k8s-demo.db uploads.tar > "$scratch/expected"; cmp -s "$scratch/expected" COMPLETE || { echo "Checksum mismatch" >&2; exit 1; })
  mkdir "$dest"
  mkdir "$dest/uploads"
  tar --no-same-owner --no-same-permissions -xf "$src/uploads.tar" -C "$dest/uploads"
  restore_database "$src" "$dest"
  echo "RESTORE_OK $(basename "$src")"
}
snapshots() {
  find "$vault" -mindepth 1 -maxdepth 1 -type d -name 'short-*' -printf '%f\n' | grep -Ex 'short-[0-9]{8}T[0-9]{6}Z-[a-zA-Z0-9]{8}' | sort -r
}
case "$mode" in
  backup)
    test -d /uploads
    stage=$(mktemp -d "$vault/.pending-XXXXXXXX")
    trap 'rm -rf -- "$stage"' EXIT
    capture "$stage"
    bad=$(find /uploads ! -type f ! -type d -printf x -quit)
    if [[ -n "$bad" ]]; then echo 'Unsupported media type' >&2; exit 1; fi
    tar --hard-dereference -cf "$stage/uploads.tar" -C /uploads .
    (cd "$stage"; sha256sum k8s-demo.db uploads.tar > COMPLETE)
    verify "$stage" "$scratch/check"
    id=short-$(date -u +%Y%m%dT%H%M%SZ)-${stage##*-}
    mv -T "$stage" "$vault/$id"
    trap - EXIT
    echo "BACKUP_OK $id"
    snapshots > "$scratch/inventory"
    n=0
    while read -r old; do
      [[ -f "$vault/$old/COMPLETE" && $old != "$id" ]] || continue
      n=$((n+1))
      if ((n >= keep)); then rm -rf -- "$vault/$old"; fi
    done < "$scratch/inventory"
    ;;
  restore)
    id=$2
    [[ $id =~ ^short-[0-9]{8}T[0-9]{6}Z-[a-zA-Z0-9]{8}$ ]] || exit 64
    verify "$vault/$id" /recovered/result
    ;;
  *) exit 64 ;;
esac
