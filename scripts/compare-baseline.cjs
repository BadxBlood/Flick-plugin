'use strict';
// Behavior-neutral refactor gate: exact assertion identities/outcomes, not totals alone.
// A new failure, missing/duplicate test or unexpected behavior change fails the gate.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const reference=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../tests/stage2-signature.json'),'utf8'));
const log=fs.readFileSync(process.argv[2],'utf8');
const runs=log.split(/\r?\n/).filter(l=>l.startsWith('REGRESSION {')).map(l=>JSON.parse(l.slice(11)));
for(const run of runs){
  assert.ok(!run.harnessError,run.harnessError);
  assert.deepEqual(run.errors,[]);
  assert.deepEqual(run.routeErrors,[]);
}
const actual=runs.map(x=>({name:x.name,iteration:x.iteration,checks:x.checks.map(y=>({id:y.id,status:y.status}))})).sort((a,b)=>a.name.localeCompare(b.name)||a.iteration-b.iteration);
// Stage 4: independence reverses one historical target failure; all other
// identities/outcomes remain frozen until a separately documented policy change.
for(const run of reference)if(run.name==='external-target')for(const check of run.checks)
  if(check.id==='no-third-party-launch-entries')check.status='PASS';
const additions={
  'ui-stress':['100-open-close-with-focus','reselect-A','same-source-no-new-operation','stress-no-owned-resource-leak'],
  'ui-during-response':['source-during-loading','response-preserves-menu-and-focus','response-return-focus'],
  'ui-rapid-switch':['choose-B','choose-C','choose-C-again','latest-manual-selection-wins','no-duplicate-manual-request','no-unrequested-playback'],
  'ui-exit-resources':['source-during-loading','exit-cleans-owned-resources','reopen-after-cancel'],
  'ui-playback-return':['advancing-video','player-return-focus-and-state']
};
for(const name of Object.keys(additions))reference.push({name,iteration:0,checks:additions[name].map(id=>({id,status:'PASS'}))});
reference.sort((a,b)=>a.name.localeCompare(b.name)||a.iteration-b.iteration);
assert.deepEqual(actual,reference);
console.log('STAGE 4 BASELINE MATCH',actual.length,'executions',actual.flatMap(x=>x.checks).length,'assertions',actual.flatMap(x=>x.checks).filter(y=>y.status==='TARGET_FAIL').length,'known target failures');
