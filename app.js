function getStarted(){document.getElementById('welcomeSection').classList.add('hidden');document.getElementById('authSection').classList.remove('hidden');}
// Cyber Crime Reporting System - Frontend
const API = '/api';
let token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');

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
  document.getElementById('listTitle').textContent =
    currentUser.role === 'admin' ? '📋 All Reports (Admin)' : '📋 My Reports';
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
  if (loggedIn) {
    userName.textContent = '👤 ' + currentUser.name + ' (' + currentUser.role + ')';
    loadReports(); loadStats();
  }
}
render();
