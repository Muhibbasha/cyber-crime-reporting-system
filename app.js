function getStarted(){document.getElementById('welcomeSection').classList.add('hidden');document.getElementById('authSection').classList.remove('hidden');}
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

function showTab(tab) {
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
}

function setSession(data) {
  token = data.token; currentUser = data.user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(currentUser));
  render();
}
function logout() {
  token = null; currentUser = null;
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
  const q = new URLSearchParams({ search: search.value, status: statusFilter.value });
  const { reports } = await api('/reports?' + q);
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
  authSection.classList.toggle('hidden', loggedIn); if(loggedIn) document.getElementById('welcomeSection').classList.add('hidden');
  appSection.classList.toggle('hidden', !loggedIn);
  userBar.classList.toggle('hidden', !loggedIn);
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
function showPage(p){
  document.getElementById('pageForm').classList.toggle('hidden',p!=='form');
  document.getElementById('pageAll').classList.toggle('hidden',p!=='all');
  document.getElementById('tabPageForm').classList.toggle('active',p==='form');
  document.getElementById('tabPageAll').classList.toggle('active',p==='all');
  if(p==='all') loadReports();
}
const escHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderAllTable(reports){
  const el=document.getElementById('allTable'); if(!el||!isAdminUser()){if(el)el.innerHTML='';return;}
  if(!reports.length){el.innerHTML='<p class="meta">No complaints stored yet.</p>';return;}
  el.innerHTML='<table class="allTable"><thead><tr><th>Complaint ID</th><th>Who gave complaint</th><th>Phone</th><th>Place / Address</th><th>Date</th><th>Status</th></tr></thead><tbody>'+
   reports.map(r=>`<tr><td><b>${escHtml(r.complaintId)}</b><br>${escHtml(r.title)}</td><td>${escHtml(r.reporterName)}<br><span class="meta">${escHtml(r.reporterEmail)}</span></td><td>${escHtml(r.phone||'-')}</td><td>${escHtml(r.place||'-')}<br><span class="meta">${escHtml(r.address||'')}</span></td><td>${new Date(r.createdAt).toLocaleString()}</td><td><span class="badge ${r.status.split(' ')[0]}">${escHtml(r.status)}</span></td></tr>`).join('')+
   '</tbody></table>';
}
