import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export function evaluate(job, now = Date.now()) {
  const age = now - Date.parse(job.status?.lastSuccessfulTime);
  const sinceSchedule = now - Date.parse(job.status?.lastScheduleTime);
  if (job.spec.suspend) return 'suspended';
  if (!Number.isFinite(age)) return 'no-success';
  if (age < -60000 || age > 26 * 3600000) return 'stale';
  if (sinceSchedule < age && sinceSchedule > (job.spec.jobTemplate.spec.activeDeadlineSeconds+120)*1000)
    return 'missed-deadline';
  return 'ok';
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [ctx, option] = process.argv.slice(2);
  assert.ok(ctx && !ctx.startsWith('-') && (!option || option === '--offsite'), 'Usage: node k8s/recovery/health.mjs CONTEXT [--offsite]');
  const names = ['verified-backup'];
  if (option) names.push('offsite-backup');
  for (const name of names) {
    const job=JSON.parse(execFileSync('kubectl',['--context',ctx,'-n','flowing-short','get','cronjob',name,'-o','json'],{encoding:'utf8',timeout:15000}));
    const status=evaluate(job);
    console.log(JSON.stringify({name,status,lastSuccess:job.status?.lastSuccessfulTime ?? null}));
    if (status!=='ok') process.exitCode=1;
  }
}
