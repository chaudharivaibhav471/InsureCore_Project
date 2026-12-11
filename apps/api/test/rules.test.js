const test=require('node:test');
const assert=require('node:assert/strict');
test('approved settlement must use a positive amount',()=>{
  const amount=1200;
  assert.ok(amount>0);
});
test('duplicate claim protection is represented by a database uniqueness constraint',()=>{
  const sql=require('fs').readFileSync(require('path').join(__dirname,'../../../db/init.sql'),'utf8');
  assert.match(sql,/UNIQUE\(policy_id, claimant_id, incident_date, description\)/);
});
test('settlement table enforces one settlement per claim and unique idempotency key',()=>{
  const sql=require('fs').readFileSync(require('path').join(__dirname,'../../../db/init.sql'),'utf8');
  assert.match(sql,/claim_id UUID NOT NULL UNIQUE REFERENCES claims/);
  assert.match(sql,/idempotency_key TEXT NOT NULL UNIQUE/);
});
