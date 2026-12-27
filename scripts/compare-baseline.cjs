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
// Stage 5 policy: accumulate all routes; distinguish absence from invalid/timeout;
// the provider label must be represented as a claim, not forced to equal the decoded fixture.
const stage5={
  'race-720-1080-2160':['best-known-quality','all-eligible-probed'],
  'unknown-quality':['best-known-quality','all-eligible-probed'],
  'wrong-title':['reject-explicit-wrong-title-year'],
  'changed-format':['not-misclassified-as-empty'],
  'one-error':['not-misclassified-as-empty'],
  'directory-target':['applicable-directory-route-auto-probed'],
  'empty-vs-timeout':['empty-distinct-from-timeout','unverified-empty-retained'],
  'declared-vs-decoded':['quality-label-is-claim']
};
for(const run of reference)for(const check of run.checks){
  if(check.id==='confirmed-empty-not-main') check.id='unverified-empty-retained';
  if(check.id==='quality-label-matches-decoded-height') check.id='quality-label-is-claim';
  if(stage5[run.name]?.includes(check.id))check.status='PASS';
}
const additions={
  's6-stable':['s6-advancing','s6-stable-interval'],
  's6-reserve':['s6-recovered','s6-bounded-media'],
  's6-chain':['s6-recovered','s6-bounded-media'],
  's6-mirror':['s6-mirror-recovered','s6-mirror-before-other-provider'],
  's6-expired':['s6-expired-recovered','s6-expired-not-retried'],
  's6-unknown':['s6-no-unverified-autoplay'],
  'ui-empty-discovery':['button-before-discovery','duplicate-card-entry-prevented','empty-menu-does-not-block-search'],
  'ui-independent-absent':['no-third-party-launch-entries','own-playback-without-external-plugin'],
  'ui-retry':['empty-before-retry','retry-recovers'],
  'ui-stress':['100-open-close-with-focus','reselect-A','same-source-no-new-operation','stress-no-owned-resource-leak'],
  'ui-during-response':['source-during-loading','response-preserves-menu-and-focus','response-return-focus'],
  'ui-rapid-switch':['choose-B','choose-C','choose-C-again','latest-manual-selection-wins','no-duplicate-manual-request','no-unrequested-playback'],
  'ui-exit-resources':['source-during-loading','exit-cleans-owned-resources','reopen-after-cancel'],
  'ui-playback-return':['advancing-video','player-return-focus-and-state'],
  'stage63-audio-order':['local-audio-order-and-per-row-labels','unknown-is-manually-playable'],
  'stage63-stream-retry':['source-button-stays-visible-and-route-available','retry-same-stream-decodes','l5-does-not-confirm-title-language-or-claimed-quality'],
  'stage63-return-resume':['local-fixture-plays','no-resume-while-playing','resume-only-outstanding-and-preserve-view']
};
for(const name of Object.keys(additions))reference.push({name,iteration:0,checks:additions[name].map(id=>({id,status:'PASS'}))});
reference.sort((a,b)=>a.name.localeCompare(b.name)||a.iteration-b.iteration);
assert.deepEqual(actual,reference);
const present=runs.find(x=>x.name==='external-target'),absent=runs.find(x=>x.name==='ui-independent-absent');
assert.deepEqual(present.final.sources,absent.final.sources);
assert.deepEqual(present.final.items,absent.final.items);
const trace=x=>x.calls.map(c=>[c.type,c.host||'',c.path]).sort();
assert.deepEqual(trace(present),trace(absent));
console.log('INDEPENDENCE MATCH catalogue, listing and fixture request trace');
console.log('STAGE 5 BASELINE MATCH',actual.length,'executions',actual.flatMap(x=>x.checks).length,'assertions',actual.flatMap(x=>x.checks).filter(y=>y.status==='TARGET_FAIL').length,'known target failures');
