// --- Navigation: Go Back + Home ---
let viewHistory=['welcome'];
let currentView='welcome';
function showView(view,push=true){
  currentView=view;
  const welcome=document.getElementById('welcomeSection');
  const auth=document.getElementById('authSection');
  const app=document.getElementById('appSection');
  welcome.classList.toggle('hidden',view!=='welcome');
  auth.classList.toggle('hidden',!(view==='login'||view==='register'));
  app.classList.toggle('hidden',!(view==='form'||view==='all'||view==='profile'));
  if(view==='login'||view==='register'){
    document.getElementById('loginForm').classList.toggle('hidden',view!=='login');
    document.getElementById('registerForm').classList.toggle('hidden',view!=='register');
    document.getElementById('tabLogin').classList.toggle('active',view==='login');
    document.getElementById('tabRegister').classList.toggle('active',view==='register');
  }
  if(view==='form'||view==='all'||view==='profile'){
    document.getElementById('pageForm').classList.toggle('hidden',view!=='form');
    document.getElementById('pageAll').classList.toggle('hidden',view!=='all');
    document.getElementById('pageProfile').classList.toggle('hidden',view!=='profile');
    document.getElementById('tabPageForm').classList.toggle('active',view==='form');
    document.getElementById('tabPageAll').classList.toggle('active',view==='all');
    document.getElementById('tabPageProfile').classList.toggle('active',view==='profile');
    if(view==='all'&&typeof loadReports==='function'&&token) loadReports();
    if(view==='profile'&&typeof loadProfile==='function'&&token) loadProfile();
  }
  if(push&&viewHistory[viewHistory.length-1]!==view) viewHistory.push(view);
  window.scrollTo(0,0);
}
function goHome(){viewHistory=['welcome'];showView('welcome',false);}
function goBack(){
  if(viewHistory.length>1){viewHistory.pop();showView(viewHistory[viewHistory.length-1],false);}
  else goHome();
}
function getStarted(){
  if(token) showView('form');
  else showView('login');
}
// Cyber Crime Reporting System - Frontend
const API = '/api';
let token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');
let lastReports = [];
const isAdminUser=()=>!!currentUser&&currentUser.role==='admin';

async function api(path, options = {}) {
  const res = await fetch(API + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

function showTab(tab){showView(tab);}

function setSession(data) {
  token = data.token; currentUser = data.user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(currentUser));
  render();
}
function logout() {
  token = null; currentUser = null; viewHistory=['welcome']; currentView='welcome';
  localStorage.removeItem('token'); localStorage.removeItem('user');
  render();
}

document.getElementById('loginForm').onsubmit = async e => {
  e.preventDefault();
  try {
    setSession(await api('/auth/login', { method: 'POST', body: JSON.stringify({
      email: loginEmail.value, password: loginPassword.value }) }));
  } catch (err) { authError.textContent = err.message; }
};
document.getElementById('registerForm').onsubmit = async e => {
  e.preventDefault();
  try {
    setSession(await api('/auth/register', { method: 'POST', body: JSON.stringify({
      name: regName.value, email: regEmail.value, password: regPassword.value }) }));
  } catch (err) { authError.textContent = err.message; }
};

document.getElementById('reportForm').onsubmit = async e => {
  e.preventDefault();
  try {
    const data = await api('/reports', { method: 'POST', body: JSON.stringify({
      title: title.value, category: category.value, description: description.value,
      incidentDate: incidentDate.value, place: place.value, address: address.value, phone: phone.value, suspectInfo: suspectInfo.value, evidence: evidence.value }) });
    reportMsg.textContent = '✅ ' + data.message + '. Complaint ID: ' + data.report.complaintId;
    e.target.reset();
    loadReports(); loadStats();
  } catch (err) { reportMsg.textContent = '❌ ' + err.message; }
};

async function loadStats() {
  const el=document.getElementById('stats');
  if(!isAdminUser()){el.innerHTML='';el.classList.add('hidden');return;}
  el.classList.remove('hidden');
  const { stats } = await api('/stats');
  document.getElementById('stats').innerHTML = [
    ['Total Reports', stats.total], ['Pending', stats.Pending],
    ['Under Investigation', stats['Under Investigation']],
    ['Resolved', stats.Resolved], ['Rejected', stats.Rejected]
  ].map(([label, n]) => `<div class="stat"><b>${n}</b>${label}</div>`).join('');
}

async function loadReports() {
  if(!token||!currentUser) return;
  const q = new URLSearchParams({ search: search.value, status: statusFilter.value });
  const { reports } = await api('/reports?' + q);
  if(!token||!currentUser) return;
  lastReports = reports;
  const isAdmin = isAdminUser();
  document.getElementById('allTable').classList.toggle('hidden',!isAdmin);
  document.getElementById('allHint').classList.toggle('hidden',!isAdmin);
  if(isAdmin) renderAllTable(reports); else document.getElementById('allTable').innerHTML='';
  document.getElementById('backupBtn').classList.toggle('hidden', !isAdmin);
  if (isAdmin && reports.length) {
    const byPlace = {};
    reports.forEach(r => { const p = (r.place || 'No place given').trim(); byPlace[p] = (byPlace[p] || 0) + 1; });
    document.getElementById('placeSummary').innerHTML =
      '<h3>📍 Complaints by Place / Sector</h3>' +
      Object.entries(byPlace).sort((x,y)=>y[1]-x[1])
        .map(([p,n]) => `<p class="meta"><b>${p}</b> — ${n} complaint${n>1?'s':''}</p>`).join('');
  } else {
    document.getElementById('placeSummary').innerHTML = '';
  }
  document.getElementById('listTitle').textContent =
    currentUser.role === 'admin' ? '📋 Page 3: All Complaints (Admin)' : '📋 My Complaints';
  const tabAll=document.getElementById('tabPageAll');tabAll.classList.remove('hidden');tabAll.textContent = isAdmin ? '📋 All Complaints' : '📋 My Complaints';
  reportList.innerHTML = reports.length ? reports.map(r => `
    <div class="report">
      <span class="badge ${r.status.split(' ')[0]}">${r.status}</span>
      <h3>${r.title}</h3>
      <p class="meta">Complaint ID: <b>${r.complaintId}</b> | ${r.category} |
        ${new Date(r.createdAt).toLocaleString()}${currentUser.role === 'admin' ? ' | By: ' + r.reporterName + ' (' + r.reporterEmail + ')' : ''}</p>
      <p>${r.description}</p>
      ${r.place ? `<p class="meta">📍 Place: ${r.place}</p>` : ''}
      ${r.address ? `<p class="meta">🏠 Address: ${r.address}</p>` : ''}
      ${r.phone ? `<p class="meta">📱 Phone: ${r.phone}</p>` : ''}
      ${r.suspectInfo ? `<p class="meta">Suspect: ${r.suspectInfo}</p>` : ''}
      ${r.evidence ? `<p class="meta">Evidence: ${r.evidence}</p>` : ''}
      ${r.adminRemark ? `<p class="meta">Admin remark: ${r.adminRemark}</p>` : ''}
      ${currentUser.role === 'admin' ? `
      <div class="adminRow">
        <select id="status-${r.id}">
          ${['Pending', 'Under Investigation', 'Resolved', 'Rejected']
            .map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
        <input id="remark-${r.id}" placeholder="Admin remark" value="${r.adminRemark || ''}">
        <button onclick="updateStatus(${r.id})">Update</button>
        <button onclick="deleteReport(${r.id})">Delete</button>
      </div>` : ''}
    </div>`).join('') : '<p>No reports found.</p>';
}

async function updateStatus(id) {
  await api('/reports/' + id + '/status', { method: 'PATCH', body: JSON.stringify({
    status: document.getElementById('status-' + id).value,
    adminRemark: document.getElementById('remark-' + id).value }) });
  loadReports(); loadStats();
}
async function deleteReport(id) {
  if (!confirm('Delete this report?')) return;
  await api('/reports/' + id, { method: 'DELETE' });
  loadReports(); loadStats();
}

function render() {
  const loggedIn = !!token;
  userBar.classList.toggle('hidden', !loggedIn);
  if(loggedIn){
    if(currentView==='welcome'||currentView==='login'||currentView==='register'){
      // Fresh login / page load with session: go to complaint form.
      // But if user pressed Home while logged in, render() is not re-called, so Home stays.
      viewHistory=['welcome','form']; showView('form',false);
    } else {
      showView(currentView,false);
    }
  } else {
    if(currentView==='form'||currentView==='all'||currentView==='profile'){viewHistory=['welcome'];showView('welcome',false);}
    else showView(currentView,false);
  }
  if(!loggedIn){document.getElementById('tabPageAll').classList.add('hidden');document.getElementById('stats').classList.add('hidden');document.getElementById('backupBtn').classList.add('hidden');}
  if (loggedIn) {
    userName.textContent = '👤 ' + currentUser.name;
    document.getElementById('stats').classList.toggle('hidden',!isAdminUser());
    if(!isAdminUser()){document.getElementById('stats').innerHTML='';document.getElementById('backupBtn').classList.add('hidden');document.getElementById('placeSummary').innerHTML='';document.getElementById('allTable').innerHTML='';document.getElementById('allTable').classList.add('hidden');document.getElementById('allHint').classList.add('hidden');}
    loadReports(); loadStats();
  }
}
render();

async function downloadBackup() {
  if(!isAdminUser()){alert('Admin only');return;}
  try{
    const res=await fetch(API+'/backup',{headers:{Authorization:'Bearer '+token}});
    if(!res.ok) throw new Error('Admin only');
    const blob=await res.blob();
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='cyber-crime-complaints-backup.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }catch(e){alert(e.message);}
}
function showPage(p){showView(p);}
const escHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderAllTable(reports){
  const el=document.getElementById('allTable'); if(!el||!isAdminUser()){if(el)el.innerHTML='';return;}
  if(!reports.length){el.innerHTML='<p class="meta">No complaints stored yet.</p>';return;}
  el.innerHTML='<table class="allTable"><thead><tr><th>Complaint ID</th><th>Who gave complaint</th><th>Phone</th><th>Place / Address</th><th>Date</th><th>Status</th></tr></thead><tbody>'+
   reports.map(r=>`<tr><td><b>${escHtml(r.complaintId)}</b><br>${escHtml(r.title)}</td><td>${escHtml(r.reporterName)}<br><span class="meta">${escHtml(r.reporterEmail)}</span></td><td>${escHtml(r.phone||'-')}</td><td>${escHtml(r.place||'-')}<br><span class="meta">${escHtml(r.address||'')}</span></td><td>${new Date(r.createdAt).toLocaleString()}</td><td><span class="badge ${r.status.split(' ')[0]}">${escHtml(r.status)}</span></td></tr>`).join('')+
   '</tbody></table>';
}


// --- Profile page (admin sees own admin profile; user sees only own profile) ---
function showProfile(){
  if(!token||!currentUser){showView('login');return;}
  showView('profile');
}
async function loadProfile(){
  const el=document.getElementById('profileContent');
  if(!el||!token||!currentUser) return;
  el.innerHTML='<p class="hint">Loading profile...</p>';
  try{
    // /auth/me returns only the logged-in person's own details.
    const me=await api('/auth/me');
    if(me&&me.user){currentUser=me.user;localStorage.setItem('user',JSON.stringify(currentUser));userName.textContent='👤 '+currentUser.name;}
    const admin=isAdminUser();
    let statsHtml='';
    let actionButtons='';
    if(admin){
      const {stats}=await api('/stats');
      statsHtml='<div class="stats profileStats">'+[
        ['Total Complaints',stats.total],['Pending',stats.Pending],
        ['Under Investigation',stats['Under Investigation']],
        ['Resolved',stats.Resolved],['Rejected',stats.Rejected]
      ].map(([label,n])=>`<div class="stat"><b>${n}</b>${label}</div>`).join('')+'</div>';
      actionButtons=
        '<button type="button" class="primary profileAction" onclick="showPage(\'all\')">📋 All Complaints</button>'+
        '<button type="button" class="profileAction backupAction" onclick="downloadBackup()">⬇ Backup (Excel CSV)</button>';
    }else{
      const {reports}=await api('/reports');
      const pending=reports.filter(r=>r.status==='Pending').length;
      const resolved=reports.filter(r=>r.status==='Resolved').length;
      statsHtml='<div class="stats profileStats">'+[
        ['My Complaints',reports.length],['Pending',pending],['Resolved',resolved]
      ].map(([label,n])=>`<div class="stat"><b>${n}</b>${label}</div>`).join('')+'</div>';
      actionButtons='<button type="button" class="primary profileAction" onclick="showPage(\'all\')">📋 My Complaints</button>';
    }
    const initial=escHtml((currentUser.name||'?').trim().charAt(0).toUpperCase()||'?');
    el.innerHTML=
      '<div class="profileHead">'+
        '<div class="profileAvatar">'+initial+'</div>'+
        '<div><h2>'+escHtml(currentUser.name)+'</h2>'+
        '<p class="meta">'+escHtml(currentUser.email)+'</p>'+
        '<span class="badge '+(admin?'Resolved':'Under')+'">'+(admin?'👑 Admin':'👤 User')+'</span></div>'+
      '</div>'+
      statsHtml+
      '<div class="profileButtons">'+actionButtons+
        '<button type="button" class="profileAction" onclick="goBack()">← Go Back</button>'+
        '<button type="button" class="profileAction homeBtn" onclick="goHome()">🏠 Home</button>'+
        '<button type="button" class="profileAction logoutBtn" onclick="logout()">Logout</button>'+
      '</div>';
  }catch(err){
    el.innerHTML='<p class="error">'+escHtml(err.message)+'</p>';
  }
}
