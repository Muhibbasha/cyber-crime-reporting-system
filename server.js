// Cyber Crime Reporting System - Backend (Node.js, zero dependencies)
// Run: node server.js   ->  http://localhost:5000
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 5000;
const SECRET = process.env.JWT_SECRET || 'change-this-secret-key';
const DB_FILE = path.join(__dirname, 'database.json');
const FRONTEND = __dirname;

// ---------- Database (JSON file) ----------
function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    const db = { users: [], reports: [], nextUserId: 1, nextReportId: 1 };
    // Default admin account
    db.users.push({
      id: db.nextUserId++, name: 'Admin', email: 'admin@cybercrime.gov',
      password: hashPassword('Admin@123'), role: 'admin', createdAt: new Date().toISOString()
    });
    saveDB(db);
    return db;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
function saveDB(db) { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
let db = loadDB();

// ---------- Password hashing & tokens ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return salt + ':' + hash;
}
function verifyPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), crypto.scryptSync(pw, salt, 64));
}
function makeToken(user) {
  const payload = Buffer.from(JSON.stringify({
    id: user.id, email: user.email, role: user.role, exp: Date.now() + 24 * 60 * 60 * 1000
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}
function authUser(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const [payload, sig] = header.slice(7).split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  if (data.exp < Date.now()) return null;
  return db.users.find(u => u.id === data.id) || null;
}

// ---------- Helpers ----------
function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise(resolve => {
    let data = '';
    req.on('data', c => data += c);
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const CATEGORIES = ['Online Fraud', 'Hacking', 'Phishing', 'Identity Theft', 'Cyber Bullying', 'Social Media Crime', 'Other'];
const STATUSES = ['Pending', 'Under Investigation', 'Resolved', 'Rejected'];

// ---------- API routes ----------
async function handleAPI(req, res, url) {
  const route = url.pathname;
  const method = req.method;

  if (route === '/api/health') return send(res, 200, { status: 'ok' });

  // Register
  if (route === '/api/auth/register' && method === 'POST') {
    const { name, email, password } = await readBody(req);
    if (!name || !email || !password) return send(res, 400, { error: 'Name, email and password are required' });
    if (password.length < 6) return send(res, 400, { error: 'Password must be at least 6 characters' });
    if (db.users.some(u => u.email === email.toLowerCase())) return send(res, 400, { error: 'Email already registered' });
    const user = { id: db.nextUserId++, name, email: email.toLowerCase(), password: hashPassword(password), role: 'user', createdAt: new Date().toISOString() };
    db.users.push(user); saveDB(db);
    return send(res, 201, { token: makeToken(user), user: publicUser(user) });
  }

  // Login
  if (route === '/api/auth/login' && method === 'POST') {
    const { email, password } = await readBody(req);
    const user = db.users.find(u => u.email === (email || '').toLowerCase());
    if (!user || !verifyPassword(password || '', user.password)) return send(res, 401, { error: 'Invalid email or password' });
    return send(res, 200, { token: makeToken(user), user: publicUser(user) });
  }

  // All routes below need login
  const user = authUser(req);
  if (!user) return send(res, 401, { error: 'Login required' });

  if (route === '/api/auth/me' && method === 'GET') return send(res, 200, { user: publicUser(user) });

  // Create report
  if (route === '/api/reports' && method === 'POST') {
    const b = await readBody(req);
    if (!b.title || !b.category || !b.description) return send(res, 400, { error: 'Title, category and description are required' });
    if (!CATEGORIES.includes(b.category)) return send(res, 400, { error: 'Invalid category' });
    const report = {
      id: db.nextReportId++,
      complaintId: 'CC' + new Date().getFullYear() + String(db.nextReportId).padStart(5, '0'),
      userId: user.id, reporterName: user.name, reporterEmail: user.email,
      title: b.title, category: b.category, description: b.description,
      incidentDate: b.incidentDate || '', place: b.place || '', address: b.address || '', phone: b.phone || '', suspectInfo: b.suspectInfo || '',
      evidence: b.evidence || '', status: 'Pending', adminRemark: '',
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    db.reports.push(report); saveDB(db);
    return send(res, 201, { message: 'Report submitted successfully', report });
  }

  // List reports (admin: all, user: own) with search/filter
  if (route === '/api/reports' && method === 'GET') {
    let list = user.role === 'admin' ? db.reports : db.reports.filter(r => r.userId === user.id);
    const q = (url.searchParams.get('search') || '').toLowerCase();
    const status = url.searchParams.get('status');
    const category = url.searchParams.get('category');
    if (q) list = list.filter(r => (r.title + r.complaintId + r.description).toLowerCase().includes(q));
    if (status) list = list.filter(r => r.status === status);
    if (category) list = list.filter(r => r.category === category);
    return send(res, 200, { reports: [...list].reverse() });
  }

  // Single report / update status / delete
  const m = route.match(/^\/api\/reports\/(\d+)(\/status)?$/);
  if (m) {
    const report = db.reports.find(r => r.id === Number(m[1]));
    if (!report) return send(res, 404, { error: 'Report not found' });
    if (user.role !== 'admin' && report.userId !== user.id) return send(res, 403, { error: 'Access denied' });

    if (method === 'GET' && !m[2]) return send(res, 200, { report });

    if (method === 'PATCH' && m[2]) {
      if (user.role !== 'admin') return send(res, 403, { error: 'Admin only' });
      const { status, adminRemark } = await readBody(req);
      if (!STATUSES.includes(status)) return send(res, 400, { error: 'Invalid status' });
      report.status = status;
      if (adminRemark !== undefined) report.adminRemark = adminRemark;
      report.updatedAt = new Date().toISOString();
      saveDB(db);
      return send(res, 200, { message: 'Status updated', report });
    }

    if (method === 'DELETE' && !m[2]) {
      db.reports = db.reports.filter(r => r.id !== report.id); saveDB(db);
      return send(res, 200, { message: 'Report deleted' });
    }
  }

  // Dashboard statistics
  if (route === '/api/stats' && method === 'GET') {
    const list = user.role === 'admin' ? db.reports : db.reports.filter(r => r.userId === user.id);
    const stats = { total: list.length };
    STATUSES.forEach(s => stats[s] = list.filter(r => r.status === s).length);
    stats.byCategory = {};
    CATEGORIES.forEach(c => stats.byCategory[c] = list.filter(r => r.category === c).length);
    return send(res, 200, { stats });
  }

  return send(res, 404, { error: 'Route not found' });
}

// ---------- Static frontend ----------
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) return handleAPI(req, res, url);
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const filePath = path.join(FRONTEND, file);
  if (!filePath.startsWith(FRONTEND) || !fs.existsSync(filePath)) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'text/plain' });
  res.end(fs.readFileSync(filePath));
});

server.listen(PORT, () => console.log(`Cyber Crime Reporting System running at http://localhost:${PORT}`));
