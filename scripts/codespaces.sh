#!/usr/bin/env bash
# Private demo, separate from the local development and tunnel stacks.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
unset JWT_SECRET COMPOSE_PROFILES
export DEMO_PORT=13010
node - <<'NODE'
const fs = require('node:fs');
fs.mkdirSync('.runtime', { recursive: true });
try {
  fs.writeFileSync('.runtime/codespaces.env',
    'JWT_SECRET=' + require('node:crypto').randomBytes(48).toString('hex') + '\n',
    { flag: 'wx', mode: 0o600 });
} catch (error) { if (error.code !== 'EEXIST') throw error; }
NODE
for attempt in {1..60}; do
  if docker info >/dev/null 2>&1; then break; fi
  sleep 2
done
stack=(docker compose --env-file .runtime/codespaces.env -p short-codespaces -f compose.yaml -f compose.demo.yaml)
"${stack[@]}" build backend
"${stack[@]}" build frontend
"${stack[@]}" up -d --wait --wait-timeout 300 frontend
"${stack[@]}" exec -T -e NODE_ENV=demo -e ALLOW_DEMO_SEED=true backend npx prisma db seed
node - <<'NODE'
(async () => {
  for (const path of ['/health/live', '/api/health/ready', '/']) {
    const response = await fetch('http://127.0.0.1:13010' + path, {signal: AbortSignal.timeout(10000)});
    if (!response.ok || (path !== '/' && (await response.json()).status !== 'ok')) {
      throw new Error('Demo check failed for ' + path);
    }
  }
  const login = await fetch('http://127.0.0.1:13010/api/auth/login', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({email: 'demo@example.test', password: 'DemoPassword123!'}),
    signal: AbortSignal.timeout(10000),
  });
  if (!login.ok) throw new Error('Demo login failed: ' + login.status);
  console.log('Demo ready. Open port 13010 in the Ports tab. Stop the codespace when finished.');
})();
NODE
