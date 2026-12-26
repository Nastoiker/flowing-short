import { execFileSync } from 'node:child_process';

const files = execFileSync('git', ['ls-files', '-z', '--full-name', '--', ':/'], { encoding: 'utf8' }).split('\0');
const blocked = files.filter(path =>
  /(?:^|\/)(?:codex\.md|dump\.sql|id_(?:rsa|ed25519|ecdsa|dsa)|.*\.env|\.env\.(?!example$|sample$).+|.*\.(?:key|p12|pfx|pem|sqlite3?|db))$/i.test(path)
);
if (blocked.length) {
  console.error('Remove local files from the Git index before publishing:', blocked);
  process.exitCode = 1;
}
