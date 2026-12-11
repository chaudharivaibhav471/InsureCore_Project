const express=require('express');
const cors=require('cors');
const helmet=require('helmet');
const rateLimit=require('express-rate-limit');
const jwt=require('jsonwebtoken');
const bcrypt=require('bcryptjs');
const {Pool}=require('pg');
const {z}=require('zod');
const crypto=require('crypto');

const app=express();
const pool=new Pool({connectionString:process.env.DATABASE_URL});
const SECRET=process.env.JWT_SECRET||'local_only_change_me_please_123456789';
app.use(helmet());
app.use(cors({origin:true}));
app.use(express.json({limit:'1mb'}));
app.use((req,res,next)=>{req.requestId=crypto.randomUUID();res.setHeader('X-Request-Id',req.requestId);next();});
app.use('/api/',rateLimit({windowMs:60000,limit:120,standardHeaders:true,legacyHeaders:false}));
const asyncRoute=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const roles=['policyholder','agent','underwriter','claims_officer','finance_officer','administrator'];
function isValidISODate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d=new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10)===value;
}
function auth(req,res,next){
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
  try{req.user=jwt.verify(token,SECRET);next();}catch{res.status(401).json({error:{code:'UNAUTHENTICATED',message:'Sign in required'}});}
}
const allow=(...r)=>(req,res,next)=>r.includes(req.user.role)||req.user.role==='administrator'?next():res.status(403).json({error:{code:'FORBIDDEN',message:'Insufficient permissions'}});
async function audit(client,actor,action,type,id,details={},requestId=null){
  await client.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,details,request_id) VALUES($1,$2,$3,$4,$5,$6)',[actor,action,type,String(id),JSON.stringify(details),requestId]);
}
app.get('/docs',(req,res)=>res.json({service:'InsureCore API',openapi:'/openapi/openapi.yaml',health:'/health',note:'See openapi/openapi.yaml in repository and Postman collection.'}));
app.get('/health',asyncRoute(async(req,res)=>{await pool.query('SELECT 1');res.json({status:'ok',service:'insurecore-api'});}));
app.post('/api/v1/auth/login',asyncRoute(async(req,res)=>{
  const v=z.object({email:z.string().email(),password:z.string().min(8)}).parse(req.body);
  const q=await pool.query('SELECT id,full_name,email,password_hash,role FROM users WHERE email=$1',[v.email]);
  if(!q.rowCount||!(q.rows[0].password_hash==='DEMO_ONLY_PASSWORD_MARKER' ? v.password==='InsureCore123!' : await bcrypt.compare(v.password,q.rows[0].password_hash)))return res.status(401).json({error:{code:'INVALID_CREDENTIALS',message:'Invalid email or password'}});
  const u=q.rows[0],token=jwt.sign({sub:u.id,role:u.role,email:u.email},SECRET,{expiresIn:'2h'});
  res.json({data:{token,user:{id:u.id,name:u.full_name,email:u.email,role:u.role}}});
}));
app.get('/api/v1/me',auth,(req,res)=>res.json({data:req.user}));
app.get('/api/v1/products',asyncRoute(async(req,res)=>{const q=await pool.query('SELECT id,code,name,description,base_rate,deductible,max_coverage FROM products WHERE active=true ORDER BY name');res.json({data:q.rows});}));
app.post('/api/v1/quotes',auth,asyncRoute(async(req,res)=>{
  const v=z.object({productId:z.string().uuid(),insuredValue:z.number().positive().max(100000000)}).parse(req.body);
  const p=await pool.query('SELECT * FROM products WHERE id=$1 AND active=true',[v.productId]);
  if(!p.rowCount)return res.status(404).json({error:{code:'PRODUCT_NOT_FOUND',message:'Active product not found'}});
  if(v.insuredValue>Number(p.rows[0].max_coverage))return res.status(400).json({error:{code:'COVERAGE_LIMIT',message:'Insured value exceeds product maximum'}});
  const premium=Number((v.insuredValue*Number(p.rows[0].base_rate)).toFixed(2));
  const q=await pool.query('INSERT INTO quotes(user_id,product_id,insured_value,annual_premium) VALUES($1,$2,$3,$4) RETURNING *',[req.user.sub,v.productId,v.insuredValue,premium]);
  await audit(pool,req.user.sub,'QUOTE_CREATED','quote',q.rows[0].id,{premium},req.requestId);
  res.status(201).json({data:q.rows[0]});
}));
app.post('/api/v1/policies/issue',auth,allow('underwriter','agent'),asyncRoute(async(req,res)=>{
  const v=z.object({quoteId:z.string().uuid(),policyholderId:z.string().uuid(),effectiveFrom:z.string(),effectiveTo:z.string()}).parse(req.body);
  if(v.effectiveTo<=v.effectiveFrom)return res.status(400).json({error:{code:'INVALID_DATES',message:'End date must follow start date'}});
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const q=await client.query('SELECT * FROM quotes WHERE id=$1 FOR UPDATE',[v.quoteId]);
    if(!q.rowCount||q.rows[0].status!=='quoted')throw Object.assign(new Error('Quote unavailable'),{status:409,code:'QUOTE_UNAVAILABLE'});
    const p=await client.query('SELECT * FROM products WHERE id=$1',[q.rows[0].product_id]);
    const number='IC-'+crypto.randomBytes(4).toString('hex').toUpperCase();
    const policy=await client.query(`INSERT INTO policies(policy_number,policyholder_id,product_id,quote_id,insured_value,premium,deductible,coverage,effective_from,effective_to,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'active') RETURNING *`,
      [number,v.policyholderId,q.rows[0].product_id,q.rows[0].id,q.rows[0].insured_value,q.rows[0].annual_premium,p.rows[0].deductible,JSON.stringify({limit:Number(p.rows[0].max_coverage)}),v.effectiveFrom,v.effectiveTo]);
    await client.query("UPDATE quotes SET status='accepted' WHERE id=$1",[v.quoteId]);
    await audit(client,req.user.sub,'POLICY_ISSUED','policy',policy.rows[0].id,{policyNumber:number},req.requestId);
    await client.query('COMMIT');res.status(201).json({data:policy.rows[0]});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));
app.get('/api/v1/quotes',auth,allow('agent','underwriter'),asyncRoute(async(req,res)=>{
  const q=await pool.query(`SELECT q.id,q.user_id,q.product_id,q.insured_value,q.annual_premium,q.status,q.created_at,
    u.full_name policyholder_name,u.email policyholder_email,p.name product_name
    FROM quotes q JOIN users u ON u.id=q.user_id JOIN products p ON p.id=q.product_id
    ORDER BY q.created_at DESC LIMIT 100`);
  res.json({data:q.rows});
}));
app.get('/api/v1/policies',auth,asyncRoute(async(req,res)=>{
  const own=req.user.role==='policyholder';
  const q=await pool.query(`SELECT p.*,pr.name product_name FROM policies p JOIN products pr ON pr.id=p.product_id ${own?'WHERE p.policyholder_id=$1':''} ORDER BY p.created_at DESC LIMIT 100`,own?[req.user.sub]:[]);
  res.json({data:q.rows});
}));
app.post('/api/v1/claims',auth,allow('policyholder'),asyncRoute(async(req,res)=>{
  const v=z.object({policyId:z.string().uuid(),incidentDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),description:z.string().trim().min(10).max(2000),claimedAmount:z.number().positive()}).parse(req.body);
  if(!isValidISODate(v.incidentDate))return res.status(400).json({error:{code:'INVALID_INCIDENT_DATE',message:'Enter a valid incident date in YYYY-MM-DD format.'}});
  const pol=await pool.query('SELECT * FROM policies WHERE id=$1 AND policyholder_id=$2',[v.policyId,req.user.sub]);
  if(!pol.rowCount)return res.status(404).json({error:{code:'POLICY_NOT_FOUND',message:'Policy not found'}});
  const p=pol.rows[0];
  // Compare DATE values inside PostgreSQL. The node-postgres driver may parse
  // DATE columns as JavaScript Date objects; String(date).slice(0, 10) is not
  // an ISO date and incorrectly rejects otherwise-valid claims.
  const eligibility=await pool.query(
    `SELECT status='active' AND $2::date BETWEEN effective_from AND effective_to AS eligible
       FROM policies WHERE id=$1`,
    [p.id,v.incidentDate]
  );
  if(!eligibility.rows[0]?.eligible)
    return res.status(409).json({error:{code:'POLICY_INELIGIBLE',message:'The selected policy must be active and the incident date must fall within its coverage dates.'}});
  if(v.claimedAmount>Number(p.insured_value))return res.status(400).json({error:{code:'AMOUNT_EXCEEDS_INSURED_VALUE',message:'Claim amount exceeds insured value'}});
  const number='CL-'+crypto.randomBytes(4).toString('hex').toUpperCase();
  const q=await pool.query('INSERT INTO claims(claim_number,policy_id,claimant_id,incident_date,description,claimed_amount) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[number,p.id,req.user.sub,v.incidentDate,v.description,v.claimedAmount]);
  await audit(pool,req.user.sub,'CLAIM_SUBMITTED','claim',q.rows[0].id,{claimNumber:number},req.requestId);
  res.status(201).json({data:q.rows[0]});
}));
app.get('/api/v1/claims',auth,asyncRoute(async(req,res)=>{
  const own=req.user.role==='policyholder';
  const q=await pool.query(`SELECT c.*,p.policy_number FROM claims c JOIN policies p ON p.id=c.policy_id ${own?'WHERE c.claimant_id=$1':''} ORDER BY c.created_at DESC LIMIT 100`,own?[req.user.sub]:[]);
  res.json({data:q.rows});
}));
app.post('/api/v1/claims/:id/decision',auth,allow('claims_officer','underwriter'),asyncRoute(async(req,res)=>{
  const v=z.object({decision:z.enum(['approved','rejected']),reason:z.string().min(5),approvedAmount:z.number().positive().optional()}).parse(req.body);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const c=await client.query('SELECT * FROM claims WHERE id=$1 FOR UPDATE',[req.params.id]);
    if(!c.rowCount)throw Object.assign(new Error('Claim not found'),{status:404,code:'NOT_FOUND'});
    if(!['submitted','in_review','appealed'].includes(c.rows[0].status))throw Object.assign(new Error('Claim is not in a decision-ready state'),{status:409,code:'INVALID_STATE'});
    if(v.decision==='approved'&&(!v.approvedAmount||v.approvedAmount>Number(c.rows[0].claimed_amount)))throw Object.assign(new Error('Approved amount must be positive and no greater than claimed amount'),{status:400,code:'INVALID_APPROVED_AMOUNT'});
    await client.query('INSERT INTO claim_decisions(claim_id,decided_by,decision,reason,approved_amount) VALUES($1,$2,$3,$4,$5)',[req.params.id,req.user.sub,v.decision,v.reason,v.approvedAmount||null]);
    await client.query('UPDATE claims SET status=$1 WHERE id=$2',[v.decision,req.params.id]);
    await audit(client,req.user.sub,'CLAIM_DECIDED','claim',req.params.id,{decision:v.decision},req.requestId);
    await client.query('COMMIT');res.json({data:{claimId:req.params.id,status:v.decision}});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));
app.post('/api/v1/claims/:id/appeals',auth,allow('policyholder'),asyncRoute(async(req,res)=>{
  const v=z.object({reason:z.string().min(10)}).parse(req.body);
  const c=await pool.query("SELECT * FROM claims WHERE id=$1 AND claimant_id=$2 AND status='rejected'",[req.params.id,req.user.sub]);
  if(!c.rowCount)return res.status(409).json({error:{code:'APPEAL_NOT_ALLOWED',message:'Only your rejected claims can be appealed'}});
  const a=await pool.query('INSERT INTO appeals(claim_id,requested_by,reason) VALUES($1,$2,$3) RETURNING *',[req.params.id,req.user.sub,v.reason]);
  await pool.query("UPDATE claims SET status='appealed' WHERE id=$1",[req.params.id]);
  await audit(pool,req.user.sub,'APPEAL_SUBMITTED','appeal',a.rows[0].id,{},req.requestId);
  res.status(201).json({data:a.rows[0]});
}));
app.post('/api/v1/settlements',auth,allow('finance_officer'),asyncRoute(async(req,res)=>{
  const v=z.object({claimId:z.string().uuid(),idempotencyKey:z.string().min(12),amount:z.number().positive()}).parse(req.body);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const c=await client.query('SELECT * FROM claims WHERE id=$1 FOR UPDATE',[v.claimId]);
    if(!c.rowCount||c.rows[0].status!=='approved')throw Object.assign(new Error('Only approved claims can be settled'),{status:409,code:'CLAIM_NOT_APPROVED'});
    const existing=await client.query('SELECT * FROM settlements WHERE claim_id=$1 OR idempotency_key=$2',[v.claimId,v.idempotencyKey]);
    if(existing.rowCount){await client.query('COMMIT');return res.json({data:existing.rows[0],idempotentReplay:true});}
    const d=await client.query('SELECT approved_amount FROM claim_decisions WHERE claim_id=$1',[v.claimId]);
    if(!d.rowCount||v.amount>Number(d.rows[0].approved_amount))throw Object.assign(new Error('Settlement exceeds approved amount'),{status:400,code:'SETTLEMENT_LIMIT'});
    const s=await client.query("INSERT INTO settlements(claim_id,idempotency_key,amount,created_by) VALUES($1,$2,$3,$4) RETURNING *",[v.claimId,v.idempotencyKey,v.amount,req.user.sub]);
    await client.query("UPDATE claims SET status='settled' WHERE id=$1",[v.claimId]);
    await audit(client,req.user.sub,'SETTLEMENT_RECORDED','settlement',s.rows[0].id,{amount:v.amount,mode:'sandbox'},req.requestId);
    await client.query('COMMIT');res.status(201).json({data:s.rows[0],mode:'sandbox'});
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}));
app.post('/api/v1/evidence',auth,allow('policyholder','claims_officer'),asyncRoute(async(req,res)=>{
  const v=z.object({claimId:z.string().uuid(),fileName:z.string().min(1).max(255),mimeType:z.string().min(3),storageKey:z.string().min(5)}).parse(req.body);
  const c=await pool.query('SELECT * FROM claims WHERE id=$1',[v.claimId]);
  if(!c.rowCount)return res.status(404).json({error:{code:'CLAIM_NOT_FOUND',message:'Claim not found'}});
  if(req.user.role==='policyholder'&&c.rows[0].claimant_id!==req.user.sub)return res.status(403).json({error:{code:'FORBIDDEN',message:'Not your claim'}});
  const q=await pool.query('INSERT INTO evidence(claim_id,uploaded_by,file_name,storage_key,mime_type) VALUES($1,$2,$3,$4,$5) RETURNING id,claim_id,file_name,mime_type,created_at',[v.claimId,req.user.sub,v.fileName,v.storageKey,v.mimeType]);
  await audit(pool,req.user.sub,'EVIDENCE_METADATA_ADDED','evidence',q.rows[0].id,{},req.requestId);
  res.status(201).json({data:q.rows[0],storage:'metadata-only adapter'});
}));
app.get('/api/v1/audit',auth,allow('administrator','underwriter'),asyncRoute(async(req,res)=>{
  const q=await pool.query('SELECT id,actor_id,action,entity_type,entity_id,details,request_id,created_at FROM audit_events ORDER BY created_at DESC LIMIT 200');res.json({data:q.rows});
}));
app.get('/api/v1/reports/summary',auth,allow('administrator','claims_officer','finance_officer'),asyncRoute(async(req,res)=>{
  const q=await pool.query(`SELECT status,count(*)::int count,coalesce(sum(claimed_amount),0)::numeric(14,2) claimed_amount FROM claims GROUP BY status ORDER BY status`);
  res.json({data:q.rows});
}));
app.use((err,req,res,next)=>{
  const dbConflict=err.code==='23505';
  const invalidDate=err.code==='22008' || err.code==='22007';
  const status=err.status || (err.name==='ZodError'||invalidDate?400:dbConflict?409:500);
  const code=err.code || (err.name==='ZodError'?'VALIDATION_ERROR':invalidDate?'INVALID_DATE':dbConflict?'DUPLICATE_RECORD':'INTERNAL_ERROR');
  const message= dbConflict ? 'This record already exists. Check the existing claims or try a different incident description/date.'
    : invalidDate ? 'A supplied date is invalid.'
    : status>=500 ? 'An unexpected server error occurred' : err.message;
  if(status>=500)console.error(JSON.stringify({level:'error',requestId:req.requestId,message:err.message}));
  res.status(status).json({error:{code,message,requestId:req.requestId}});
});
const port=process.env.PORT||4000;
app.listen(port,()=>console.log(`InsureCore API listening on ${port}`));
