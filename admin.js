/**
 * Micro TasksPay • Admin Control Panel Engine
 */
'use strict';

const AdminState = {
  tab: 'dashboard',
  subTaskTab: 'reports',
  wdFilter: 'pending',
  depFilter: 'pending',
  totalUsers: 0,
  usersMap: {},
  deposits: [],
  withdrawals: [],
  reports: [],
  tasks: [],
  taskSearch: '',
  userSearch: '',
  wdProofImage: '',
  loaded: false
};

window.goBackFromAdmin = function() {
  haptic('light');
  if (window.history.length > 1) {
    window.history.back();
  } else {
    window.location.href = 'index.html';
  }
};

window.initAdminPage = async function() {
  if (!AppState.isAdmin) {
    setElVisible($('admin-denied-box'), true);
    setElVisible($('admin-content'), false);
    return;
  }

  setElVisible($('admin-denied-box'), false);
  setElVisible($('admin-content'), true);

  bindAdminEvents();
  await window.renderAdminPanelData();
};

window.refreshAdminPageUI = function() {
  if (!AppState.isAdmin || !AdminState.loaded) return;
  paintDashboard();
  paintWithdrawals();
  paintDeposits();
  paintReports();
  paintAdminTasks();
  paintUsers();
};

window.refreshAdminAll = async function() {
  haptic('light');
  const btn = $('admin-refresh-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'লোড হচ্ছে...'; }
  try {
    await window.renderAdminPanelData();
    showToast('অ্যাডমিন ডেটা আপডেট হয়েছে!');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '↻ রিফ্রেশ'; }
  }
};

window.switchAdminTab = function(tabName) {
  haptic('light');
  AdminState.tab = tabName;
  document.querySelectorAll('#admin-tab-nav .admin-tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.adminTab === tabName);
  });
  document.querySelectorAll('.admin-tab-pane').forEach(p => {
    setElVisible(p, p.id === `admin-tab-${tabName}`, 'block');
  });
};

function bindAdminEvents() {
  const nav = $('admin-tab-nav');
  if (nav && !nav.dataset.bound) {
    nav.dataset.bound = '1';
    nav.addEventListener('click', e => {
      const btn = e.target.closest('[data-admin-tab]');
      if (btn) switchAdminTab(btn.dataset.adminTab);
    });
  }

  const wdFilters = $('admin-wd-filters');
  if (wdFilters && !wdFilters.dataset.bound) {
    wdFilters.dataset.bound = '1';
    wdFilters.addEventListener('click', e => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      haptic('light');
      AdminState.wdFilter = btn.dataset.filter;
      wdFilters.querySelectorAll('.sub-filter-btn').forEach(b => b.classList.toggle('active', b === btn));
      paintWithdrawals();
    });
  }

  const depFilters = $('admin-dep-filters');
  if (depFilters && !depFilters.dataset.bound) {
    depFilters.dataset.bound = '1';
    depFilters.addEventListener('click', e => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      haptic('light');
      AdminState.depFilter = btn.dataset.filter;
      depFilters.querySelectorAll('.sub-filter-btn').forEach(b => b.classList.toggle('active', b === btn));
      paintDeposits();
    });
  }

  document.querySelectorAll('[data-sub-tab]').forEach(btn => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      haptic('light');
      AdminState.subTaskTab = btn.dataset.subTab;
      document.querySelectorAll('[data-sub-tab]').forEach(b => b.classList.toggle('active', b === btn));
      setElVisible($('admin-sub-reports'), AdminState.subTaskTab === 'reports', 'block');
      setElVisible($('admin-sub-all-tasks'), AdminState.subTaskTab === 'all-tasks', 'block');
    });
  });

  const taskSearch = $('admin-task-search');
  if (taskSearch && !taskSearch.dataset.bound) {
    taskSearch.dataset.bound = '1';
    taskSearch.addEventListener('input', () => {
      AdminState.taskSearch = taskSearch.value.trim().toLowerCase();
      paintAdminTasks();
    });
  }

  const userSearch = $('admin-user-search');
  if (userSearch && !userSearch.dataset.bound) {
    userSearch.dataset.bound = '1';
    userSearch.addEventListener('input', () => {
      AdminState.userSearch = userSearch.value.trim().toLowerCase();
      paintUsers();
    });
  }

  const wdFile = $('awd-proof-file');
  if (wdFile && !wdFile.dataset.bound) {
    wdFile.dataset.bound = '1';
    wdFile.addEventListener('change', async () => {
      const prev = $('awd-proof-preview');
      if (!wdFile.files?.[0]) {
        AdminState.wdProofImage = '';
        if (prev) { prev.src = ''; prev.style.display = 'none'; }
        return;
      }
      try {
        const { dataUrl } = await compressImage(wdFile.files[0]);
        AdminState.wdProofImage = dataUrl;
        if (prev) { prev.src = dataUrl; prev.style.display = 'block'; }
      } catch (err) {
        wdFile.value = '';
        AdminState.wdProofImage = '';
        if (prev) prev.style.display = 'none';
        showToast(err.message || 'ছবি রিড করা যায়নি', true);
      }
    });
  }

  const wdForm = $('admin-wd-approve-form');
  if (wdForm && !wdForm.dataset.bound) {
    wdForm.dataset.bound = '1';
    wdForm.addEventListener('submit', async e => {
      e.preventDefault();
      await submitWdApprove();
    });
  }

  const balForm = $('admin-bal-form');
  if (balForm && !balForm.dataset.bound) {
    balForm.dataset.bound = '1';
    balForm.addEventListener('submit', async e => {
      e.preventDefault();
      await submitBalanceAdjust();
    });
  }

  const setForm = $('admin-settings-form');
  if (setForm && !setForm.dataset.bound) {
    setForm.dataset.bound = '1';
    setForm.addEventListener('submit', async e => {
      e.preventDefault();
      await saveAdminSettings();
    });
  }

  ['admin-wd-approve-modal', 'admin-bal-modal'].forEach(id => {
    const m = $(id);
    if (m && !m.dataset.boundClose) {
      m.dataset.boundClose = '1';
      m.addEventListener('click', e => {
        if (e.target === m) m.style.display = 'none';
      });
    }
  });
}

window.renderAdminPanelData = async function() {
  if (!AppState.isAdmin || !AppState.authReady) return;

  const listIds = ['admin-kpi-grid', 'admin-withdrawals-list', 'admin-deposits-list', 'admin-reports-list'];
  if (!AdminState.loaded) {
    listIds.forEach(id => { if ($(id)) $(id).innerHTML = renderSkeletonCards(2); });
  }

  try {
    const [depSnap, wdSnap, repSnap, taskSnap, userSnap, totalUserSnap, setSnap] = await withTimeout(
      Promise.all([
        rtdb.ref('deposits').orderByChild('createdAt').limitToLast(100).once('value'),
        rtdb.ref('withdrawals').orderByChild('createdAt').limitToLast(100).once('value'),
        rtdb.ref('reports').orderByChild('createdAt').limitToLast(80).once('value'),
        rtdb.ref('tasks').orderByChild('createdAt').limitToLast(100).once('value'),
        rtdb.ref('users').limitToLast(150).once('value'),
        rtdb.ref('stats/totalUsers').once('value'),
        rtdb.ref('settings').once('value')
      ]),
      12000,
      'অ্যাডমিন ডেটা লোড হতে সময় বেশি লাগছে'
    );

    const sortDesc = snap => Object.values(snap.val() || {}).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    AdminState.deposits = sortDesc(depSnap);
    AdminState.withdrawals = sortDesc(wdSnap);
    AdminState.reports = sortDesc(repSnap);
    AdminState.tasks = sortDesc(taskSnap);
    AdminState.tasks.forEach(tItem => { AppState.tasksMap[tItem.id] = tItem; });

    const usersObj = userSnap.val() || {};
    AdminState.usersMap = { ...AdminState.usersMap, ...usersObj };
    AdminState.totalUsers = Number(totalUserSnap.val()) || Object.keys(AdminState.usersMap).length;

    if (setSnap.exists()) {
      AppState.settings = { ...DEFAULT_SETTINGS, ...setSnap.val() };
    }
    fillSettingsForm();

    AdminState.loaded = true;
    updateTabBadges();
    window.refreshAdminPageUI();
  } catch (err) {
    console.error('Admin data load error:', err);
    showToast(err.message || 'ডেটা লোড করা যায়নি', true);
  }
};

function updateTabBadges() {
  const pendWd = AdminState.withdrawals.filter(w => (w.status || 'pending') === 'pending').length;
  const pendDep = AdminState.deposits.filter(d => (d.status || 'pending') === 'pending').length;
  const pendRep = AdminState.reports.filter(r => (r.status || 'pending') === 'pending').length;

  if ($('badge-wd-count')) $('badge-wd-count').innerHTML = pendWd > 0 ? `<span class="admin-count-pill">${pendWd}</span>` : '';
  if ($('badge-dep-count')) $('badge-dep-count').innerHTML = pendDep > 0 ? `<span class="admin-count-pill">${pendDep}</span>` : '';
  if ($('badge-rep-count')) $('badge-rep-count').innerHTML = pendRep > 0 ? `<span class="admin-count-pill">${pendRep}</span>` : '';
}

function paintDashboard() {
  const kpi = $('admin-kpi-grid');
  if (!kpi) return;

  const pendWds = AdminState.withdrawals.filter(w => w.status === 'pending');
  const pendDeps = AdminState.deposits.filter(d => d.status === 'pending');
  const pendReps = AdminState.reports.filter(r => r.status === 'pending');
  const activeTasks = AdminState.tasks.filter(x => x.status === 'active');

  const pendWdSum = round2(pendWds.reduce((s, w) => s + Number(w.netAmount ?? w.amount ?? 0), 0));
  const pendDepSum = round2(pendDeps.reduce((s, d) => s + Number(d.amount || 0), 0));

  kpi.innerHTML = `
    <div class="admin-kpi-box">
      <div class="admin-kpi-num">${AdminState.totalUsers}</div>
      <div class="admin-kpi-sub">মোট রেজিস্টার্ড ইউজার</div>
    </div>
    <div class="admin-kpi-box">
      <div class="admin-kpi-num">${activeTasks.length} / ${AdminState.tasks.length}</div>
      <div class="admin-kpi-sub">চলমান / মোট কাজ</div>
    </div>
    <div class="admin-kpi-box">
      <div class="admin-kpi-num text-warning-bold">${pendWds.length}টি (${money(pendWdSum)})</div>
      <div class="admin-kpi-sub">পেন্ডিং উইথড্র</div>
    </div>
    <div class="admin-kpi-box">
      <div class="admin-kpi-num text-success-bold">${pendDeps.length}টি (${money(pendDepSum)})</div>
      <div class="admin-kpi-sub">পেন্ডিং ডিপোজিট</div>
    </div>
    <div class="admin-kpi-box">
      <div class="admin-kpi-num text-danger-bold">${pendReps.length}টি</div>
      <div class="admin-kpi-sub">পেন্ডিং রিপোর্ট</div>
    </div>
    <div class="admin-kpi-box">
      <div class="admin-kpi-num">৳ ${getUsdtRate()}</div>
      <div class="admin-kpi-sub">USDT রেট ($1)</div>
    </div>
  `;

  const quick = $('admin-quick-pending');
  if (!quick) return;

  const topItems = [
    ...pendWds.slice(0, 3).map(w => ({ kind: 'wd', createdAt: w.createdAt || 0, item: w })),
    ...pendDeps.slice(0, 3).map(d => ({ kind: 'dep', createdAt: d.createdAt || 0, item: d }))
  ].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);

  quick.innerHTML = topItems.length
    ? topItems.map(x => x.kind === 'wd' ? buildWithdrawCardHtml(x.item) : buildDepositCardHtml(x.item)).join('')
    : '<div class="empty-state">বর্তমানে কোনো পেন্ডিং উইথড্র বা ডিপোজিট নেই 🎉</div>';
}

function buildWithdrawCardHtml(w) {
  const isPending = w.status === 'pending';
  const netAmt = round2(w.netAmount ?? w.amount ?? 0);
  const feeAmt = round2(w.fee || 0);
  const dt = w.createdAt ? new Date(w.createdAt).toLocaleString('bn-BD') : '';
  const safeId = escapeHtml(w.id);

  return `
    <div class="admin-item-card ${isPending ? 'is-pending' : ''}">
      <div class="admin-item-head">
        <div class="pm-inline-row">
          ${getPaymentLogoSvg(w.method, 22)}
          <div>
            <div class="review-worker-name">${escapeHtml(w.userName || 'User')}</div>
            <div class="small-desc">UID: ${escapeHtml(w.userId)}</div>
          </div>
        </div>
        ${statusPill(w.status)}
      </div>

      <div class="admin-kv-list">
        <div class="admin-kv-row">
          <span class="admin-kv-label">মেথড</span>
          <span class="admin-kv-val">${escapeHtml(w.method)}${w.operator ? ` (${escapeHtml(w.operator)})` : ''}</span>
        </div>
        <div class="admin-kv-row">
          <span class="admin-kv-label">অ্যাকাউন্ট</span>
          <span class="admin-kv-val">
            ${escapeHtml(w.account)}
            <button type="button" class="copy-mini-btn" onclick="copyTextValue('${escapeHtml(w.account)}', 'Account')">কপি</button>
          </span>
        </div>
        <div class="admin-kv-row">
          <span class="admin-kv-label">মোট / ফি</span>
          <span class="admin-kv-val">${moneyBdt(w.amount)} / ${moneyBdt(feeAmt)}</span>
        </div>
        <div class="admin-kv-row">
          <span class="admin-kv-label">পাঠাতে হবে</span>
          <span class="admin-kv-val text-success-bold">${moneyDual(netAmt)}</span>
        </div>
        ${w.trxId ? `<div class="admin-kv-row"><span class="admin-kv-label">TrxID</span><span class="admin-kv-val">${escapeHtml(w.trxId)}</span></div>` : ''}
        ${w.adminNote ? `<div class="admin-kv-row"><span class="admin-kv-label">নোট</span><span class="admin-kv-val">${escapeHtml(w.adminNote)}</span></div>` : ''}
        <div class="admin-kv-row">
          <span class="admin-kv-label">সময়</span>
          <span class="admin-kv-val">${dt}</span>
        </div>
      </div>

      ${isSafeProofImage(w.proofImage) ? `<div style="margin-bottom:9px"><img src="${w.proofImage}" class="proof-thumb" onclick="zoomProof(this.src)"></div>` : ''}

      ${isPending ? `
        <div class="two-col">
          <button type="button" class="btn btn-success btn-sm" onclick="openWdApproveModal('${safeId}')">পেইড / অনুমোদন</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="rejectWithdrawal('${safeId}', this)">বাতিল ও রিফান্ড</button>
        </div>
      ` : ''}
    </div>`;
}

function paintWithdrawals() {
  const container = $('admin-withdrawals-list');
  if (!container) return;
  const f = AdminState.wdFilter;
  const list = f === 'all'
    ? AdminState.withdrawals
    : AdminState.withdrawals.filter(w => (w.status || 'pending') === f);

  container.innerHTML = list.length
    ? list.map(buildWithdrawCardHtml).join('')
    : '<div class="card empty-state">এই ফিল্টারে কোনো উইথড্র রিকোয়েস্ট নেই।</div>';
}

function buildDepositCardHtml(d) {
  const isPending = d.status === 'pending';
  const dt = d.createdAt ? new Date(d.createdAt).toLocaleString('bn-BD') : '';
  const safeId = escapeHtml(d.id);

  return `
    <div class="admin-item-card ${isPending ? 'is-pending' : ''}">
      <div class="admin-item-head">
        <div class="pm-inline-row">
          ${getPaymentLogoSvg(d.method, 22)}
          <div>
            <div class="review-worker-name">${escapeHtml(d.userName || 'User')}</div>
            <div class="small-desc">UID: ${escapeHtml(d.userId)}</div>
          </div>
        </div>
        ${statusPill(d.status)}
      </div>

      <div class="admin-kv-list">
        <div class="admin-kv-row">
          <span class="admin-kv-label">মেথড</span>
          <span class="admin-kv-val">${escapeHtml(d.method)}</span>
        </div>
        <div class="admin-kv-row">
          <span class="admin-kv-label">প্রেরক</span>
          <span class="admin-kv-val">${escapeHtml(d.sender)}</span>
        </div>
        <div class="admin-kv-row">
          <span class="admin-kv-label">TrxID / Hash</span>
          <span class="admin-kv-val">
            ${escapeHtml(d.trxId)}
            <button type="button" class="copy-mini-btn" onclick="copyTextValue('${escapeHtml(d.trxId)}', 'TrxID')">কপি</button>
          </span>
        </div>
        <div class="admin-kv-row">
          <span class="admin-kv-label">পরিমাণ</span>
          <span class="admin-kv-val text-success-bold">${moneyDual(d.amount)}</span>
        </div>
        <div class="admin-kv-row">
          <span class="admin-kv-label">সময়</span>
          <span class="admin-kv-val">${dt}</span>
        </div>
      </div>

      ${isPending ? `
        <div class="two-col">
          <button type="button" class="btn btn-success btn-sm" onclick="processDeposit('${safeId}', true, this)">অনুমোদন দিন</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="processDeposit('${safeId}', false, this)">বাতিল করুন</button>
        </div>
      ` : ''}
    </div>`;
}

function paintDeposits() {
  const container = $('admin-deposits-list');
  if (!container) return;
  const f = AdminState.depFilter;
  const list = f === 'all'
    ? AdminState.deposits
    : AdminState.deposits.filter(d => (d.status || 'pending') === f);

  container.innerHTML = list.length
    ? list.map(buildDepositCardHtml).join('')
    : '<div class="card empty-state">এই ফিল্টারে কোনো ডিপোজিট রিকোয়েস্ট নেই।</div>';
}

window.openWdApproveModal = function(wdId) {
  const wd = AdminState.withdrawals.find(x => x.id === wdId);
  if (!wd) return;
  const netAmt = round2(wd.netAmount ?? wd.amount ?? 0);

  $('awd-id').value = wd.id;
  $('awd-trx').value = '';
  $('awd-note').value = '';
  if ($('awd-proof-file')) $('awd-proof-file').value = '';
  AdminState.wdProofImage = '';
  if ($('awd-proof-preview')) {
    $('awd-proof-preview').src = '';
    $('awd-proof-preview').style.display = 'none';
  }
  $('awd-summary').innerHTML = `
    <b>ইউজার:</b> ${escapeHtml(wd.userName)} (${escapeHtml(wd.userId)})<br>
    <b>মেথড:</b> ${escapeHtml(wd.method)}${wd.operator ? ` (${escapeHtml(wd.operator)})` : ''}<br>
    <b>অ্যাকাউন্ট:</b> ${escapeHtml(wd.account)}<br>
    <b>পাঠাতে হবে:</b> <span class="text-success-bold">${moneyDual(netAmt)}</span>
  `;
  $('admin-wd-approve-modal').style.display = 'flex';
};

window.closeWdApproveModal = function() {
  $('admin-wd-approve-modal').style.display = 'none';
};

async function submitWdApprove() {
  const wdId = $('awd-id').value;
  if (!wdId || AppState.inFlight.has(`wd_${wdId}`)) return;

  const btn = $('awd-confirm-btn');
  AppState.inFlight.add(`wd_${wdId}`);
  if (btn) { btn.disabled = true; btn.textContent = 'প্রসেস হচ্ছে...'; }

  try {
    await apiCall('/api/admin/withdraw', {
      wdId,
      approve: true,
      trxId: $('awd-trx').value.trim(),
      adminNote: $('awd-note').value.trim(),
      proofImage: AdminState.wdProofImage || ''
    });
    closeWdApproveModal();
    showToast('উইথড্র পেইড হিসেবে অনুমোদিত হয়েছে!');
    await window.renderAdminPanelData();
  } catch (err) {
    showToast(err.message || 'অ্যাকশন ব্যর্থ হয়েছে', true);
  } finally {
    AppState.inFlight.delete(`wd_${wdId}`);
    if (btn) { btn.disabled = false; btn.textContent = 'পেইড কনফার্ম করুন'; }
  }
}

window.rejectWithdrawal = async function(wdId, btn) {
  if (AppState.inFlight.has(`wd_${wdId}`)) return;
  const reason = await showPrompt('উইথড্র বাতিলের কারণ লিখুন (ইউজারের টাকা রিফান্ড হবে):', 'উইথড্র বাতিল', 'যেমন: ভুল নম্বর / নিয়ম ভঙ্গ');
  if (reason === null) return;

  AppState.inFlight.add(`wd_${wdId}`);
  if (btn) btn.disabled = true;
  try {
    await apiCall('/api/admin/withdraw', {
      wdId,
      approve: false,
      adminNote: reason || 'অ্যাডমিন কর্তৃক বাতিল'
    });
    showToast('উইথড্র বাতিল ও ব্যালেন্স রিফান্ড করা হয়েছে!');
    await window.renderAdminPanelData();
  } catch (err) {
    showToast(err.message || 'বাতিল করতে সমস্যা হয়েছে', true);
  } finally {
    AppState.inFlight.delete(`wd_${wdId}`);
    if (btn) btn.disabled = false;
  }
};

window.processDeposit = async function(depId, approve, btn) {
  if (AppState.inFlight.has(`dep_${depId}`)) return;
  const ok = await showConfirm(
    approve ? 'এই ডিপোজিটটি অনুমোদন করে ইউজারের ব্যালেন্সে টাকা যোগ করবেন?' : 'এই ডিপোজিট রিকোয়েস্টটি বাতিল করবেন?',
    approve ? 'ডিপোজিট অনুমোদন' : 'ডিপোজিট বাতিল'
  );
  if (!ok) return;

  AppState.inFlight.add(`dep_${depId}`);
  if (btn) btn.disabled = true;
  try {
    await apiCall('/api/admin/deposit', { depId, approve });
    showToast(approve ? 'ডিপোজিট অনুমোদিত হয়েছে!' : 'ডিপোজিট বাতিল করা হয়েছে!');
    await window.renderAdminPanelData();
  } catch (err) {
    showToast(err.message || 'অ্যাকশন ব্যর্থ হয়েছে', true);
  } finally {
    AppState.inFlight.delete(`dep_${depId}`);
    if (btn) btn.disabled = false;
  }
};

function paintReports() {
  const container = $('admin-reports-list');
  if (!container) return;

  if (!AdminState.reports.length) {
    container.innerHTML = '<div class="card empty-state">কোনো রিপোর্ট নেই।</div>';
    return;
  }

  container.innerHTML = AdminState.reports.map(r => {
    const isPending = r.status === 'pending';
    const dt = r.createdAt ? new Date(r.createdAt).toLocaleString('bn-BD') : '';
    const safeRepId = escapeHtml(r.id);
    const safeTaskId = escapeHtml(r.taskId);

    return `
      <div class="admin-item-card ${isPending ? 'is-pending' : ''}">
        <div class="admin-item-head">
          <div>
            <div class="review-worker-name">${escapeHtml(r.taskTitle || 'Task')}</div>
            <div class="small-desc">Task ID: ${safeTaskId} • ক্রেতা: ${escapeHtml(r.creatorId || '')}</div>
          </div>
          ${statusPill(r.status === 'resolved' ? 'approved' : 'pending')}
        </div>
        <div class="info-box">
          <b>রিপোর্টার:</b> ${escapeHtml(r.reporterName)} (${escapeHtml(r.reporterId)})<br>
          <b>কারণ:</b> ${escapeHtml(r.reason)}<br>
          <span class="small-desc">${dt}</span>
        </div>
        ${isPending ? `
          <div class="two-col">
            <button type="button" class="btn btn-danger btn-sm" onclick="resolveReport('${safeRepId}', '${safeTaskId}', true, this)">টাস্ক ডিলিট ও রিজলভ</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="resolveReport('${safeRepId}', '${safeTaskId}', false, this)">শুধু রিজলভ</button>
          </div>
        ` : ''}
      </div>`;
  }).join('');
}

window.resolveReport = async function(reportId, taskId, deleteTask, btn) {
  if (AppState.inFlight.has(`rep_${reportId}`)) return;
  if (deleteTask) {
    const ok = await showConfirm('টাস্কটি ডিলিট করে বাকি স্লটের টাকা ক্রেতাকে রিফান্ড করা হবে। নিশ্চিত?', 'টাস্ক ডিলিট');
    if (!ok) return;
  }

  AppState.inFlight.add(`rep_${reportId}`);
  if (btn) btn.disabled = true;
  try {
    await apiCall('/api/admin/resolve-report', { reportId, taskId, deleteTask });
    invalidateTasksCache();
    showToast(deleteTask ? 'টাস্ক ডিলিট ও রিপোর্ট রিজলভ হয়েছে!' : 'রিপোর্ট রিজলভ করা হয়েছে!');
    await window.renderAdminPanelData();
  } catch (err) {
    showToast(err.message || 'সমস্যা হয়েছে', true);
  } finally {
    AppState.inFlight.delete(`rep_${reportId}`);
    if (btn) btn.disabled = false;
  }
};

function paintAdminTasks() {
  const container = $('admin-tasks-list');
  if (!container) return;

  const q = AdminState.taskSearch;
  const list = q
    ? AdminState.tasks.filter(x => (x.title || '').toLowerCase().includes(q) || (x.id || '').toLowerCase().includes(q) || (x.creatorId || '').toLowerCase().includes(q))
    : AdminState.tasks;

  if (!list.length) {
    container.innerHTML = '<div class="card empty-state">কোনো কাজ পাওয়া যায়নি।</div>';
    return;
  }

  container.innerHTML = list.slice(0, 60).map(tItem => {
    const safeId = escapeHtml(tItem.id);
    const isPaused = tItem.status === 'paused';
    const isDone = tItem.status === 'completed' || (tItem.approvedCount || 0) >= tItem.quantity;
    const canReview = tItem.creatorId === 'admin' || tItem.creatorId === AppState.user?.id;

    return `
      <div class="admin-item-card">
        <div class="admin-item-head">
          ${renderPlatformBadgeHtml(tItem.platform, tItem.action)}
          <div class="tdv-reward-row">${statusPill(tItem.status)}<span class="reward-pill-soft">${money(tItem.reward)}</span></div>
        </div>
        <div class="compact-title pro-card-title">${escapeHtml(tItem.title)}</div>
        <div class="small-desc" style="margin-bottom:8px">
          ID: ${safeId} • ক্রেতা: ${escapeHtml(tItem.creatorId)} • সম্পন্ন: ${tItem.approvedCount || 0}/${tItem.quantity}
        </div>
        ${canReview ? `<div id="admin-task-subs-${safeId}"></div>` : ''}
        <div class="two-col">
          ${!isDone
            ? `<button type="button" class="btn ${isPaused ? 'btn-success' : 'btn-outline'} btn-sm" onclick="adminToggleTask('${safeId}', this)">${isPaused ? 'চালু করুন' : 'পজ করুন'}</button>`
            : `<button type="button" class="btn btn-sm" disabled>সম্পন্ন</button>`}
          <button type="button" class="btn btn-danger btn-sm" onclick="adminDeleteTask('${safeId}', this)">ডিলিট ও রিফান্ড</button>
        </div>
        ${canReview && (Number(tItem.pendingCount) > 0 || (tItem.pendingCount === undefined && !isDone))
          ? `<button type="button" class="btn btn-outline btn-sm" style="margin-top:8px" onclick="loadAdminTaskSubmissions('${safeId}', this)">পেন্ডিং প্রুফ রিভিউ করুন</button>`
          : ''}
      </div>`;
  }).join('');
}

window.loadAdminTaskSubmissions = async function(taskId, btn) {
  const box = $(`admin-task-subs-${taskId}`);
  if (!box) return;
  if (btn) { btn.disabled = true; btn.textContent = 'লোড হচ্ছে...'; }
  try {
    const snap = await withTimeout(rtdb.ref(`submissions/${taskId}`).once('value'), 7000);
    const pending = Object.values(snap.val() || {}).filter(s => s.status === 'pending');
    if (!pending.length) {
      box.innerHTML = '<div class="small-desc" style="margin-bottom:8px">কোনো পেন্ডিং প্রুফ নেই।</div>';
      if (btn) btn.style.display = 'none';
      return;
    }
    const safeId = escapeHtml(taskId);
    box.innerHTML = pending.map(s => `
      <div class="review-card" style="margin-bottom:9px">
        <div class="review-worker-name">${escapeHtml(s.workerName)} (UID: ${escapeHtml(s.workerId)})</div>
        <div class="proof-thumbs">
          ${(s.proofs || []).map((p, idx) => `
            <div class="proof-entry">
              ${isSafeProofImage(p.image) ? `<img src="${p.image}" class="proof-thumb" onclick="zoomProof(this.src)">` : ''}
              ${p.text ? `<div><b>#${idx + 1}:</b> ${escapeHtml(p.text)}</div>` : ''}
            </div>`).join('')}
        </div>
        <div class="two-col">
          <button type="button" class="btn btn-success btn-sm" onclick="adminApproveSub('${safeId}', '${escapeHtml(s.workerId)}', this)">অনুমোদন</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="adminRejectSub('${safeId}', '${escapeHtml(s.workerId)}', this)">বাতিল</button>
        </div>
      </div>`).join('');
    if (btn) btn.style.display = 'none';
  } catch (err) {
    showToast(err.message || 'প্রুফ লোড করা যায়নি', true);
    if (btn) { btn.disabled = false; btn.textContent = 'পেন্ডিং প্রুফ রিভিউ করুন'; }
  }
};

window.adminApproveSub = (taskId, workerId, btn) => runOwnerTaskAction(`approve_${taskId}_${workerId}`, btn, '/api/tasks/approve', { taskId, workerId }, () => showToast('প্রুফ অনুমোদিত হয়েছে!'));
window.adminRejectSub = async (taskId, workerId, btn) => {
  const reason = await showPrompt('প্রুফ বাতিলের কারণ লিখুন:', 'বাতিলের কারণ', 'ভুল স্ক্রিনশট / জয়েন করেননি');
  if (reason !== null) await runOwnerTaskAction(`reject_${taskId}_${workerId}`, btn, '/api/tasks/reject', { taskId, workerId, reason: reason || 'সঠিক প্রুফ দেওয়া হয়নি' }, () => showToast('প্রুফ বাতিল হয়েছে!'));
};
window.adminToggleTask = (taskId, btn) => runOwnerTaskAction(`pause_${taskId}`, btn, '/api/tasks/toggle', { taskId }, res => showToast(res.status === 'paused' ? 'কাজ পজ করা হয়েছে' : 'কাজ চালু করা হয়েছে'));
window.adminDeleteTask = async (taskId, btn) => {
  if (await showConfirm('নিশ্চিতভাবে এই কাজটি ডিলিট করে ক্রেতাকে রিফান্ড দেবেন?', 'টাস্ক ডিলিট')) {
    await runOwnerTaskAction(`delete_${taskId}`, btn, '/api/tasks/delete', { taskId }, res => showToast(`ডিলিট সম্পন্ন! রিফান্ড: ${moneyDual(res.refund || 0)}`));
  }
};

function paintUsers() {
  const container = $('admin-users-list');
  if (!container) return;

  const q = AdminState.userSearch;
  const all = Object.values(AdminState.usersMap || {}).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const filtered = q
    ? all.filter(u =>
        String(u.id || '').includes(q) ||
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.username || '').toLowerCase().includes(q)
      )
    : all;

  if (!filtered.length) {
    container.innerHTML = '<div class="card empty-state">তালিকায় কোনো ইউজার মেলেনি। সঠিক UID লিখে "খুঁজুন" চাপুন।</div>';
    return;
  }

  container.innerHTML = filtered.slice(0, 60).map(u => {
    const safeUid = escapeHtml(u.id);
    const isBanned = u.banned === true;
    return `
      <div class="admin-item-card ${isBanned ? 'is-banned' : ''}">
        <div class="admin-item-head">
          <div>
            <div class="review-worker-name">${escapeHtml(u.name || 'User')} ${isBanned ? '<span class="status-pill status-rejected">BANNED</span>' : ''}</div>
            <div class="small-desc">@${escapeHtml(u.username || 'user')} • UID: ${safeUid}</div>
          </div>
          <span class="reward-pill-soft">${money(u.balance || 0)}</span>
        </div>
        <div class="task-chips-row" style="margin-bottom:10px">
          <span class="soft-chip chip-slots">কাজ: ${u.tasksDone || 0}</span>
          <span class="soft-chip chip-photo">পোস্ট: ${u.tasksCreated || 0}</span>
          <span class="soft-chip chip-highpay">রেফার: ${u.referrals || 0}</span>
          <span class="soft-chip ${u.botStarted ? 'chip-time' : 'chip-urgent'}">${u.botStarted ? 'Bot ✓' : 'Bot ✕'}</span>
        </div>
        <div class="two-col">
          <button type="button" class="btn btn-outline btn-sm" onclick="openBalModal('${safeUid}')">± ব্যালেন্স</button>
          <button type="button" class="btn ${isBanned ? 'btn-success' : 'btn-danger'} btn-sm" onclick="toggleBanUser('${safeUid}', ${!isBanned}, this)">
            ${isBanned ? 'আনব্যান করুন' : 'ব্যান করুন'}
          </button>
        </div>
      </div>`;
  }).join('');
}

window.searchUserByExactUid = async function() {
  const raw = ($('admin-user-search')?.value || '').trim();
  if (!/^\d{4,20}$/.test(raw)) {
    AdminState.userSearch = raw.toLowerCase();
    return paintUsers();
  }
  const btn = $('admin-user-uid-btn');
  if (btn) btn.disabled = true;
  try {
    const snap = await withTimeout(rtdb.ref(`users/${raw}`).once('value'), 6000);
    if (!snap.exists()) {
      showToast('এই UID-তে কোনো ইউজার পাওয়া যায়নি!', true);
    } else {
      AdminState.usersMap[raw] = snap.val();
      AdminState.userSearch = raw;
      paintUsers();
    }
  } catch (err) {
    showToast(err.message || 'সার্চ করা যায়নি', true);
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.openBalModal = function(uid) {
  const u = AdminState.usersMap[uid];
  if (!u) return;
  $('abal-uid').value = u.id;
  $('abal-amount').value = '';
  $('abal-user-info').innerHTML = `<b>${escapeHtml(u.name)}</b> (UID: ${escapeHtml(u.id)})<br>বর্তমান ব্যালেন্স: <b>${moneyDual(u.balance || 0)}</b>`;
  $('admin-bal-modal').style.display = 'flex';
};

window.closeBalModal = function() {
  $('admin-bal-modal').style.display = 'none';
};

async function submitBalanceAdjust() {
  const uid = $('abal-uid').value;
  const amount = round2(parseFloat($('abal-amount').value));
  if (!uid || !Number.isFinite(amount) || amount === 0) {
    return showToast('সঠিক পরিমাণ লিখুন (যেমন 50 বা -20)', true);
  }

  const btn = $('abal-submit-btn');
  if (btn) btn.disabled = true;
  try {
    const res = await apiCall('/api/admin/adjust-balance', { uid, amount });
    if (AdminState.usersMap[uid]) AdminState.usersMap[uid].balance = round2(res.balance);
    if (uid === AppState.user?.id) {
      AppState.user.balance = round2(res.balance);
      updateBalanceUI();
    }
    closeBalModal();
    paintUsers();
    showToast(`ব্যালেন্স আপডেট হয়েছে! নতুন ব্যালেন্স: ${money(res.balance)}`);
  } catch (err) {
    showToast(err.message || 'আপডেট ব্যর্থ হয়েছে', true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

window.toggleBanUser = async function(uid, banned, btn) {
  if (AppState.inFlight.has(`ban_${uid}`)) return;
  const ok = await showConfirm(
    banned ? `ইউজার (${uid})-কে ব্যান করতে চান?` : `ইউজার (${uid})-কে আনব্যান করতে চান?`,
    banned ? 'ইউজার ব্যান' : 'ইউজার আনব্যান'
  );
  if (!ok) return;

  AppState.inFlight.add(`ban_${uid}`);
  if (btn) btn.disabled = true;
  try {
    await apiCall('/api/admin/ban-user', { uid, banned });
    if (AdminState.usersMap[uid]) AdminState.usersMap[uid].banned = banned;
    paintUsers();
    showToast(banned ? 'ইউজারকে ব্যান করা হয়েছে!' : 'ইউজারকে আনব্যান করা হয়েছে!');
  } catch (err) {
    showToast(err.message || 'অ্যাকশন ব্যর্থ হয়েছে', true);
  } finally {
    AppState.inFlight.delete(`ban_${uid}`);
    if (btn) btn.disabled = false;
  }
};

function fillSettingsForm() {
  const s = AppState.settings || DEFAULT_SETTINGS;
  const textFields = [
    'newsTicker', 'supportUsername', 'channelUsername', 'bkashNumber', 'nagadNumber',
    'usdtWallet', 'tonWallet', 'monetagZoneId', 'monetagSdkUrl',
    'adsgramRewardedBlockId', 'adsgramTaskBlockId'
  ];
  const numFields = [
    'minDeposit', 'maxDeposit', 'minWithdraw', 'maxWithdraw', 'withdrawFeePercent',
    'usdtRate', 'minTaskReward', 'maxTaskReward', 'referralCommission',
    'monetagRewardAmount', 'monetagDailyLimit', 'monetagCooldownSec',
    'adsgramRewardAmount', 'adsgramDailyLimit', 'adsgramCooldownSec', 'adsgramTaskReward'
  ];

  textFields.forEach(k => { if ($(`set-${k}`)) $(`set-${k}`).value = s[k] ?? ''; });
  numFields.forEach(k => { if ($(`set-${k}`)) $(`set-${k}`).value = s[k] ?? 0; });
  if ($('set-requireBotStart')) $('set-requireBotStart').checked = Boolean(s.requireBotStart);
  if ($('set-adsgramDebug')) $('set-adsgramDebug').checked = Boolean(s.adsgramDebug);
}

async function saveAdminSettings() {
  const btn = $('admin-save-settings-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'সেভ হচ্ছে...'; }

  const payload = {
    newsTicker: $('set-newsTicker').value.trim(),
    supportUsername: $('set-supportUsername').value.trim(),
    channelUsername: $('set-channelUsername').value.trim(),
    requireBotStart: $('set-requireBotStart').checked,
    minDeposit: Number($('set-minDeposit').value),
    maxDeposit: Number($('set-maxDeposit').value),
    minWithdraw: Number($('set-minWithdraw').value),
    maxWithdraw: Number($('set-maxWithdraw').value),
    withdrawFeePercent: Number($('set-withdrawFeePercent').value),
    usdtRate: Number($('set-usdtRate').value),
    bkashNumber: $('set-bkashNumber').value.trim(),
    nagadNumber: $('set-nagadNumber').value.trim(),
    usdtWallet: $('set-usdtWallet').value.trim(),
    tonWallet: $('set-tonWallet').value.trim(),
    minTaskReward: Number($('set-minTaskReward').value),
    maxTaskReward: Number($('set-maxTaskReward').value),
    referralCommission: Number($('set-referralCommission').value),
    monetagZoneId: $('set-monetagZoneId').value.trim(),
    monetagSdkUrl: $('set-monetagSdkUrl').value.trim(),
    monetagRewardAmount: Number($('set-monetagRewardAmount').value),
    monetagDailyLimit: Number($('set-monetagDailyLimit').value),
    monetagCooldownSec: Number($('set-monetagCooldownSec').value),
    adsgramRewardedBlockId: $('set-adsgramRewardedBlockId').value.trim(),
    adsgramRewardAmount: Number($('set-adsgramRewardAmount').value),
    adsgramDailyLimit: Number($('set-adsgramDailyLimit').value),
    adsgramCooldownSec: Number($('set-adsgramCooldownSec').value),
    adsgramTaskBlockId: $('set-adsgramTaskBlockId').value.trim(),
    adsgramTaskReward: Number($('set-adsgramTaskReward').value),
    adsgramDebug: $('set-adsgramDebug').checked
  };

  try {
    const res = await apiCall('/api/admin/settings', payload);
    AppState.settings = { ...DEFAULT_SETTINGS, ...(res.settings || payload) };
    writeJsonCache(CACHE_KEYS.SETTINGS, AppState.settings);
    updateNewsTickerUI();
    updateBalanceUI();
    showToast('সব সেটিংস সফলভাবে সেভ হয়েছে!');
  } catch (err) {
    showToast(err.message || 'সেটিংস সেভ করা যায়নি', true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'সব সেটিংস সেভ করুন'; }
  }
}