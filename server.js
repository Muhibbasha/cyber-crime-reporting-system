
// Cyber Crime Reporting System - Permanent Postgres (Neon) + JSON fallback
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||5000, SECRET=process.env.JWT_SECRET||'change-this-secret-key';
const DB_FILE=path.join(__dirname,'database.json'), FRONTEND=__dirname;
const CATEGORIES=['Online Fraud','Hacking','Phishing','Identity Theft','Cyber Bullying','Social Media Crime','Other'];
const STATUSES=['Pending','Under Investigation','Resolved','Rejected'];
function hashPassword(pw){const s=crypto.randomBytes(16).toString('hex');return s+':'+crypto.scryptSync(pw,s,64).toString('hex');}
function verifyPassword(pw,stored){try{const[s,h]=stored.split(':');return crypto.timingSafeEqual(Buffer.from(h,'hex'),crypto.scryptSync(pw,s,64));}catch{return false;}}
function makeToken(u){const p=Buffer.from(JSON.stringify({id:u.id,email:u.email,role:u.role,exp:Date.now()+86400000})).toString('base64url');return p+'.'+crypto.createHmac('sha256',SECRET).update(p).digest('base64url');}
function tokenData(req){const h=req.headers.authorization||'';if(!h.startsWith('Bearer '))return null;const[p,s]=h.slice(7).split('.');if(!p||!s)return null;if(s!==crypto.createHmac('sha256',SECRET).update(p).digest('base64url'))return null;try{const d=JSON.parse(Buffer.from(p,'base64url').toString());return d.exp<Date.now()?null:d;}catch{return null;}}
const publicUser=u=>({id:u.id,name:u.name,email:u.email,role:u.role});

// ---------- Storage ----------
let pool=null, jsonDb=null;
function saveJson(){fs.writeFileSync(DB_FILE,JSON.stringify(jsonDb,null,2));}
async function initStore(){
  if(process.env.DATABASE_URL){
    const {Pool}=require('pg');
    pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:false}});
    await pool.query(`CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,name TEXT,email TEXT UNIQUE,password TEXT,role TEXT DEFAULT 'user',created_at TIMESTAMPTZ DEFAULT now())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS reports(id SERIAL PRIMARY KEY,complaint_id TEXT,user_id INT,reporter_name TEXT,reporter_email TEXT,title TEXT,category TEXT,description TEXT,incident_date TEXT,place TEXT,address TEXT,phone TEXT,suspect_info TEXT,evidence TEXT,status TEXT DEFAULT 'Pending',admin_remark TEXT DEFAULT '',created_at TIMESTAMPTZ DEFAULT now(),updated_at TIMESTAMPTZ DEFAULT now())`);
    const a=await pool.query('SELECT id FROM users WHERE email=$1',['admin@cybercrime.gov']);
    if(!a.rows.length) await pool.query('INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4)',['Admin','admin@cybercrime.gov',hashPassword('Admin@123'),'admin']);
    console.log('Permanent Postgres database connected');
  }else{
    if(fs.existsSync(DB_FILE)) jsonDb=JSON.parse(fs.readFileSync(DB_FILE,'utf8'));
    else{jsonDb={users:[{id:1,name:'Admin',email:'admin@cybercrime.gov',password:hashPassword('Admin@123'),role:'admin',createdAt:new Date().toISOString()}],reports:[],nextUserId:2,nextReportId:1};saveJson();}
    console.log('Local JSON database (set DATABASE_URL for permanent storage)');
  }
}
const mapReport=r=>({id:r.id,complaintId:r.complaint_id||r.complaintId,userId:r.user_id??r.userId,reporterName:r.reporter_name||r.reporterName,reporterEmail:r.reporter_email||r.reporterEmail,title:r.title,category:r.category,description:r.description,incidentDate:r.incident_date||r.incidentDate||'',place:r.place||'',address:r.address||'',phone:r.phone||'',suspectInfo:r.suspect_info||r.suspectInfo||'',evidence:r.evidence||'',status:r.status,adminRemark:r.admin_remark||r.adminRemark||'',createdAt:r.created_at||r.createdAt,updatedAt:r.updated_at||r.updatedAt});
async function userByEmail(email){if(pool){const r=await pool.query('SELECT * FROM users WHERE email=$1',[email]);return r.rows[0]||null;}return jsonDb.users.find(u=>u.email===email)||null;}
async function userById(id){if(pool){const r=await pool.query('SELECT * FROM users WHERE id=$1',[id]);return r.rows[0]||null;}return jsonDb.users.find(u=>u.id===id)||null;}
async function createUser(name,email,password){if(pool){const r=await pool.query('INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4) RETURNING *',[name,email,hashPassword(password),'user']);return r.rows[0];}const u={id:jsonDb.nextUserId++,name,email,password:hashPassword(password),role:'user',createdAt:new Date().toISOString()};jsonDb.users.push(u);saveJson();return u;}
async function createReport(user,b){
  if(pool){const r=await pool.query(`INSERT INTO reports(user_id,reporter_name,reporter_email,title,category,description,incident_date,place,address,phone,suspect_info,evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,[user.id,user.name,user.email,b.title,b.category,b.description,b.incidentDate||'',b.place||'',b.address||'',b.phone||'',b.suspectInfo||'',b.evidence||'']);let rep=r.rows[0];const cid='CC'+new Date().getFullYear()+String(rep.id).padStart(5,'0');const u=await pool.query('UPDATE reports SET complaint_id=$1 WHERE id=$2 RETURNING *',[cid,rep.id]);return mapReport(u.rows[0]);}
  const id=jsonDb.nextReportId++;const rep={id,complaintId:'CC'+new Date().getFullYear()+String(id).padStart(5,'0'),userId:user.id,reporterName:user.name,reporterEmail:user.email,title:b.title,category:b.category,description:b.description,incidentDate:b.incidentDate||'',place:b.place||'',address:b.address||'',phone:b.phone||'',suspectInfo:b.suspectInfo||'',evidence:b.evidence||'',status:'Pending',adminRemark:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};jsonDb.reports.push(rep);saveJson();return rep;
}
async function listReports(user){if(pool){const r=user.role==='admin'?await pool.query('SELECT * FROM reports ORDER BY id DESC'):await pool.query('SELECT * FROM reports WHERE user_id=$1 ORDER BY id DESC',[user.id]);return r.rows.map(mapReport);}const l=user.role==='admin'?jsonDb.reports:jsonDb.reports.filter(r=>r.userId===user.id);return [...l].reverse();}
async function getReport(id){if(pool){const r=await pool.query('SELECT * FROM reports WHERE id=$1',[id]);return r.rows[0]?mapReport(r.rows[0]):null;}return jsonDb.reports.find(r=>r.id===id)||null;}
async function updateReport(id,status,remark){if(pool){const r=await pool.query('UPDATE reports SET status=$1,admin_remark=COALESCE($2,admin_remark),updated_at=now() WHERE id=$3 RETURNING *',[status,remark??null,id]);return mapReport(r.rows[0]);}const r=jsonDb.reports.find(x=>x.id===id);r.status=status;if(remark!==undefined)r.adminRemark=remark;r.updatedAt=new Date().toISOString();saveJson();return r;}
async function deleteReport(id){if(pool)await pool.query('DELETE FROM reports WHERE id=$1',[id]);else{jsonDb.reports=jsonDb.reports.filter(r=>r.id!==id);saveJson();}}

function send(res,s,o){res.writeHead(s,{'Content-Type':'application/json'});res.end(JSON.stringify(o));}
function readBody(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d||'{}'));}catch{r({});}});});}

async function handleAPI(req,res,url){
 const route=url.pathname,method=req.method;
 if(route==='/api/health')return send(res,200,{status:'ok',database:pool?'postgres-permanent':'json-local'});
 if(route==='/api/auth/register'&&method==='POST'){const{name,email,password}=await readBody(req);if(!name||!email||!password)return send(res,400,{error:'Name, email and password are required'});if(password.length<6)return send(res,400,{error:'Password must be at least 6 characters'});if(await userByEmail(email.toLowerCase()))return send(res,400,{error:'Email already registered'});const u=await createUser(name,email.toLowerCase(),password);return send(res,201,{token:makeToken(u),user:publicUser(u)});}
 if(route==='/api/auth/login'&&method==='POST'){const{email,password}=await readBody(req);const u=await userByEmail((email||'').toLowerCase());if(!u||!verifyPassword(password||'',u.password))return send(res,401,{error:'Invalid email or password'});return send(res,200,{token:makeToken(u),user:publicUser(u)});}
 const td=tokenData(req);const user=td?await userById(td.id):null;
 if(!user)return send(res,401,{error:'Login required'});
 if(route==='/api/auth/me')return send(res,200,{user:publicUser(user)});
 if(route==='/api/admin/reports'&&method==='GET'){if(user.role!=='admin')return send(res,403,{error:'Admin only'});return send(res,200,{reports:await listReports(user)});}
 if(route==='/api/reports'&&method==='POST'){const b=await readBody(req);if(!b.title||!b.category||!b.description)return send(res,400,{error:'Title, category and description are required'});if(!CATEGORIES.includes(b.category))return send(res,400,{error:'Invalid category'});const report=await createReport(user,b);return send(res,201,{message:'Report submitted successfully',report});}
 if(route==='/api/reports'&&method==='GET'){if(url.searchParams.get('scope')==='all'&&user.role!=='admin')return send(res,403,{error:'Admin only'});let list=await listReports(user);const q=(url.searchParams.get('search')||'').toLowerCase(),st=url.searchParams.get('status'),cat=url.searchParams.get('category');if(q)list=list.filter(r=>[r.title,r.complaintId,r.description,r.reporterName,r.reporterEmail,r.phone,r.place,r.address].join(' ').toLowerCase().includes(q));if(st)list=list.filter(r=>r.status===st);if(cat)list=list.filter(r=>r.category===cat);return send(res,200,{reports:list});}
 const m=route.match(/^\/api\/reports\/(\d+)(\/status)?$/);
 if(m){const report=await getReport(Number(m[1]));if(!report)return send(res,404,{error:'Report not found'});if(user.role!=='admin'&&report.userId!==user.id)return send(res,403,{error:'Access denied'});
  if(method==='GET'&&!m[2])return send(res,200,{report});
  if(method==='PATCH'&&m[2]){if(user.role!=='admin')return send(res,403,{error:'Admin only'});const{status,adminRemark}=await readBody(req);if(!STATUSES.includes(status))return send(res,400,{error:'Invalid status'});return send(res,200,{message:'Status updated',report:await updateReport(report.id,status,adminRemark)});}
  if(method==='DELETE'&&!m[2]){if(user.role!=='admin')return send(res,403,{error:'Admin only'});await deleteReport(report.id);return send(res,200,{message:'Report deleted'});}}
 if(route==='/api/stats'){if(user.role!=='admin')return send(res,403,{error:'Admin only'});const list=await listReports(user);const stats={total:list.length};STATUSES.forEach(s=>stats[s]=list.filter(r=>r.status===s).length);stats.byCategory={};CATEGORIES.forEach(c=>stats.byCategory[c]=list.filter(r=>r.category===c).length);return send(res,200,{stats});}
 if(route==='/api/backup'&&method==='GET'){if(user.role!=='admin')return send(res,403,{error:'Admin only'});const list=await listReports(user);const cols=['complaintId','title','category','status','reporterName','reporterEmail','phone','place','address','description','suspectInfo','evidence','incidentDate','createdAt'];const esc=v=>'"'+String(v??'').replaceAll('"','""')+'"';const csv=[cols.join(',')].concat(list.map(r=>cols.map(c=>esc(r[c])).join(','))).join('\n');res.writeHead(200,{'Content-Type':'text/csv','Content-Disposition':'attachment; filename="cyber-crime-complaints-backup.csv"'});return res.end(csv);}
 return send(res,404,{error:'Route not found'});
}
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.json':'application/json'};
initStore().then(()=>{
 const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');if(url.pathname.startsWith('/api/'))return await handleAPI(req,res,url);const file=url.pathname==='/'?'index.html':url.pathname.slice(1);const ALLOWED=['index.html','app.js','style.css','icon.svg','manifest.json','sw.js'];const fp=path.join(FRONTEND,file);if(!ALLOWED.includes(file)||!fs.existsSync(fp)){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':MIME[path.extname(fp)]||'text/plain'});res.end(fs.readFileSync(fp));}catch(e){console.error(e);res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Server error'}));}});
 server.listen(PORT,()=>console.log(`Cyber Crime Reporting System running at http://localhost:${PORT}`));
}).catch(e=>{console.error('Database init failed',e);process.exit(1);});
