let currentLang = localStorage.getItem('appLang') || 'zh-TW';
let currentUser = JSON.parse(sessionStorage.getItem('currentUser')) || null;
let chartInstance = null;

// Default admin account if none exists
const defaultUsers = [{ id: 'u1', username: 'admin', password: '1234', role: 'manager' }];

// State structure
let state = {
    users: JSON.parse(localStorage.getItem('users')) || defaultUsers,
    elders: JSON.parse(localStorage.getItem('elders')) || [],
    activities: JSON.parse(localStorage.getItem('activities')) || [],
    rewards: JSON.parse(localStorage.getItem('rewards')) || [],
    history: [], // History is lazily loaded now
    vouchers: JSON.parse(localStorage.getItem('vouchers')) || [],
    appName: localStorage.getItem('appName') || ''
};

// Migration: Fix old admin roles and password
const adminUser = state.users.find(u => u.username === 'admin');
if (adminUser) {
    if (adminUser.password === '123') adminUser.password = '1234';
    if (adminUser.role === 'admin') adminUser.role = 'manager';
    localStorage.setItem('users', JSON.stringify(state.users));
}

// Firebase State Management
let isCloud = false;
let dbRef = null;

function initFirebase() {
    const firebaseConfig = {
      apiKey: "AIzaSyDQRbJp1ETWEUsMSmE2ZtlEyTXYFqIew-4",
      authDomain: "care-points-148d0.firebaseapp.com",
      databaseURL: "https://care-points-148d0-default-rtdb.asia-southeast1.firebasedatabase.app",
      projectId: "care-points-148d0",
      storageBucket: "care-points-148d0.firebasestorage.app",
      messagingSenderId: "210761194478",
      appId: "1:210761194478:web:daf525f8701f76383c0cff"
    };

    try {
        if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
        dbRef = firebase.database().ref('carePointsDataV3'); // V3 path for new safe architecture
        isCloud = true;
        
        document.getElementById('sync-banner').style.display = 'block';
        document.getElementById('sync-banner').style.background = 'var(--success)';
        document.getElementById('sync-banner').setAttribute('data-i18n', 'cloudMode');
        document.getElementById('sync-banner').innerHTML = t('cloudMode');

        const loadingOverlay = document.getElementById('data-loading-overlay');
        if (loadingOverlay) loadingOverlay.style.display = 'flex';

        const collections = ['users', 'elders', 'activities', 'rewards', 'vouchers'];
        let initialLoad = { users: false, elders: false, activities: false, rewards: false, vouchers: false };

        collections.forEach(col => {
            dbRef.child(col).on('value', (snapshot) => {
                const data = snapshot.val();
                state[col] = data ? Object.values(data) : [];
                
                if (col === 'users') {
                    const hasManager = state.users.some(u => u.role === 'manager' || u.role === 'admin');
                    if (!hasManager) {
                        state.users.push(defaultUsers[0]);
                        // 確保管理員被寫入雲端，防止後續覆蓋
                        dbRef.child(`users/${defaultUsers[0].id}`).set(defaultUsers[0]);
                    }
                    
                    // Auto-fix admin roles that might still be 'admin' in Firebase
                    let roleFixed = false;
                    state.users.forEach(u => {
                        if (u.role === 'admin') {
                            u.role = 'manager';
                            roleFixed = true;
                            dbRef.child(`users/${u.id}/role`).set('manager');
                        }
                    });
                    if (roleFixed && currentUser && currentUser.role === 'admin') {
                        currentUser.role = 'manager';
                        sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
                        if (typeof ui !== 'undefined' && ui.applyPermissions) ui.applyPermissions();
                    }
                }
                
                initialLoad[col] = true;
                
                if (Object.values(initialLoad).every(v => v)) {
                    if (loadingOverlay) loadingOverlay.style.display = 'none';
                    if (currentUser) {
                        ui.applyAppName();
                        ui.renderAll(); 
                    }
                    if (typeof app !== 'undefined' && app.logic) {
                        app.logic.performAutoBackup();
                    }
                }
            });
        });

        dbRef.child('appName').on('value', (snapshot) => {
            state.appName = snapshot.val() || '';
            localStorage.setItem('cachedAppName', state.appName);
            ui.applyAppName();
        });

    } catch (e) {
        console.error("Firebase config error:", e);
        alert("Firebase 設定格式錯誤！請重新設定。");
        localStorage.removeItem('firebaseConfig');
        if (document.getElementById('data-loading-overlay')) document.getElementById('data-loading-overlay').style.display = 'none';
    }
}

function saveStateLocal() {
    if (!isCloud) {
        localStorage.setItem('users', JSON.stringify(state.users));
        localStorage.setItem('elders', JSON.stringify(state.elders));
        localStorage.setItem('activities', JSON.stringify(state.activities));
        localStorage.setItem('rewards', JSON.stringify(state.rewards));
        localStorage.setItem('vouchers', JSON.stringify(state.vouchers));
        localStorage.setItem('appName', state.appName);
    }
}

// Helper for atomic updates
function cloudUpdate(updates) {
    if (isCloud && dbRef) {
        return dbRef.update(updates).catch(e => {
            console.error("Firebase update failed:", e);
            alert("雲端更新失敗: " + e.message);
        });
    }
    return Promise.resolve();
}

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Translations Applier
function applyTranslations() {
    const dict = translations[currentLang];
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (dict[key]) {
            if (el.tagName === 'INPUT' && (el.type === 'text' || el.type === 'password')) {
                el.placeholder = dict[key];
            } else {
                el.textContent = dict[key];
            }
        }
    });
    ui.applyAppName();
}

function t(key, params = {}) {
    let text = translations[currentLang][key] || key;
    for (const [k, v] of Object.entries(params)) {
        text = text.replace(`{${k}}`, v);
    }
    return text;
}

function tName(item) {
    if (!item) return '';
    if (item.translations && item.translations[currentLang]) {
        return item.translations[currentLang];
    }
    return item.name || '';
}

const ui = {
    currentAction: null,
    
    init() {
        applyTranslations();
        document.getElementById('login-lang-select').value = currentLang;
        document.getElementById('main-lang-select').value = currentLang;

        // Load UI preferences
        const savedColor = localStorage.getItem('themeColor');
        if(savedColor) {
            document.getElementById('theme-color-picker').value = savedColor;
            this.changeThemeColor(savedColor);
        }
        const savedFontSize = localStorage.getItem('fontSize');
        if(savedFontSize) {
            document.getElementById('font-size-select').value = savedFontSize;
            this.changeFontSize(savedFontSize);
        }
        
        if(state.appName) {
            document.getElementById('custom-app-name').value = state.appName;
        }

        // Navigation bindings
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                if (e.target.closest('li').querySelector('.nav-btn').getAttribute('onclick') === 'app.logic.logout()') return;
                if (e.target.closest('li').querySelector('.nav-btn').getAttribute('onclick') === 'app.ui.showIntro()') return;

                document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
                
                const navBtn = e.target.closest('.nav-btn');
                navBtn.classList.add('active');
                const targetId = navBtn.getAttribute('data-target');
                document.getElementById(targetId).classList.add('active');
                
                if(targetId === 'section-history' || targetId === 'section-stats') {
                    await app.logic.ensureHistoryLoaded();
                    if(targetId === 'section-stats') app.logic.generateStats();
                    if(targetId === 'section-history') app.ui.renderHistory();
                }
            });
        });

        // Action Confirm Binding
        document.getElementById('action-confirm-btn').addEventListener('click', () => {
            const checkboxes = document.querySelectorAll('.action-elder-cb:checked');
            if (checkboxes.length === 0) return this.showToast('請選擇長者 / Select Elder(s)');

            const elderIds = Array.from(checkboxes).map(cb => cb.value);

            if (this.currentAction.type === 'give') {
                app.logic.performGivePoints(elderIds, this.currentAction.itemId);
            } else if (this.currentAction.type === 'redeem') {
                app.logic.performRedeemPoints(elderIds, this.currentAction.itemId);
            }
        });

        // Setup Firebase config display
        const fbConfig = localStorage.getItem('firebaseConfig');
        if(fbConfig) document.getElementById('firebase-config-input').value = fbConfig;
        
        initFirebase();
    },

    applyAppName() {
        const cachedName = localStorage.getItem('cachedAppName');
        const name = state.appName || cachedName || t('appTitle');
        document.getElementById('display-app-title').textContent = name;
        document.getElementById('sidebar-app-title').textContent = name;
    },

    changeAppName(name) {
        state.appName = name.trim();
        localStorage.setItem('cachedAppName', state.appName);
        saveState();
        this.applyAppName();
    },

    changeLanguage(lang) {
        currentLang = lang;
        localStorage.setItem('appLang', lang);
        applyTranslations();
        if(currentUser) this.renderAll();
    },

    changeThemeColor(color) {
        document.documentElement.style.setProperty('--primary', color);
        document.documentElement.style.setProperty('--primary-light', color + 'cc');
        document.documentElement.style.setProperty('--primary-dark', color + 'ee');
        localStorage.setItem('themeColor', color);
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if(metaTheme) metaTheme.setAttribute('content', color);
    },

    changeFontSize(size) {
        document.documentElement.style.setProperty('--text-base', size);
        localStorage.setItem('fontSize', size);
    },

    showIntro() {
        this.openModal('intro-modal');
    },

    openModal(id) {
        document.getElementById(id).classList.add('active');
    },

    closeModal(id) {
        document.getElementById(id).classList.remove('active');
        document.querySelectorAll(`#${id} input`).forEach(input => input.value = '');
    },

    showToast(message) {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 3000);
    },

    applyPermissions() {
        let roleName = '';
        if (currentUser.role === 'manager' || currentUser.role === 'admin') roleName = t('userRoleManager');
        else if (currentUser.role === 'nurse') roleName = t('userRoleNurse');
        else roleName = t('userRoleCaregiver');

        const display = currentUser.displayName || currentUser.username;
        document.getElementById('sidebar-username').textContent = `${display} (${roleName})`;
        
        const reqManager = document.querySelectorAll('.req-manager');
        const reqNurse = document.querySelectorAll('.req-nurse');
        
        if (currentUser.role === 'manager' || currentUser.role === 'admin') {
            reqManager.forEach(el => el.style.display = '');
            reqNurse.forEach(el => el.style.display = '');
        } else if (currentUser.role === 'nurse') {
            reqManager.forEach(el => el.style.display = 'none');
            reqNurse.forEach(el => el.style.display = '');
        } else {
            // caregiver
            reqManager.forEach(el => el.style.display = 'none');
            reqNurse.forEach(el => el.style.display = 'none');
        }
    },

    openTransferModal(isRefresh = false) {
        const fromSelect = document.getElementById('transfer-from-select');
        const toSelect = document.getElementById('transfer-to-select');
        const fromFloorSelect = document.getElementById('transfer-from-floor');
        const toFloorSelect = document.getElementById('transfer-to-floor');
        
        if (!isRefresh) {
            const floors = [...new Set(state.elders.map(e => e.floor || t('unclassified')))].sort((a, b) => a.localeCompare(b));
            let floorOpts = `<option value="ALL">${t('allFloors')}</option>`;
            floors.forEach(f => floorOpts += `<option value="${f}">${f}</option>`);
            fromFloorSelect.innerHTML = floorOpts;
            toFloorSelect.innerHTML = floorOpts;
        }

        const fromFloor = fromFloorSelect.value;
        const toFloor = toFloorSelect.value;
        
        fromSelect.innerHTML = '<option value="">-- 轉出長者 --</option>';
        toSelect.innerHTML = '<option value="">-- 轉入長者 --</option>';
        
        logic.getSortedElders().forEach(elder => {
            const f = elder.floor || t('unclassified');
            const eName = tName(elder);
            const opt = `<option value="${elder.id}">[${f} - ${elder.bed || t('noBed')}] ${eName} (${elder.points} ${t('colPoints')})</option>`;
            if (fromFloor === 'ALL' || fromFloor === f) fromSelect.innerHTML += opt;
            if (toFloor === 'ALL' || toFloor === f) toSelect.innerHTML += opt;
        });
        
        if (!isRefresh) this.openModal('modal-transfer');
    },

    openActionModal(type, item) {
        if (state.elders.length === 0) return this.showToast('無長者資料 / No Elders');

        this.currentAction = { type, itemId: item.id };
        const title = document.getElementById('action-title');
        const desc = document.getElementById('action-desc');
        const floorSelect = document.getElementById('action-floor-filter');

        if (type === 'give') {
            title.textContent = t('givePointsBtn');
            if (item.points === 0) {
                desc.textContent = `${item.name} ${t('descDynamic')}`;
            } else {
                desc.textContent = `${item.name} ${t('descFixed', {pts: item.points})}`;
            }
        } else {
            title.textContent = t('redeemBtn');
            desc.textContent = `${item.name} (-${item.points} 點)`;
        }

        // Setup Floor Filter
        const floors = [...new Set(state.elders.map(e => e.floor || t('unclassified')))].sort((a, b) => a.localeCompare(b));
        floorSelect.innerHTML = `<option value="ALL">${t('allFloors')}</option>`;
        floors.forEach(f => {
            floorSelect.innerHTML += `<option value="${f}">${f}</option>`;
        });

        this.filterActionElders();
        this.openModal('modal-action');
    },

    filterActionElders() {
        const floor = document.getElementById('action-floor-filter').value;
        const container = document.getElementById('action-elder-checkboxes');
        
        container.innerHTML = '';
        logic.getSortedElders().forEach(elder => {
            const f = elder.floor || t('unclassified');
            if(floor !== 'ALL' && floor !== f) return;
            
            const stats = logic.getElderAttendanceDaysThisMonth(elder);
            let ptsText = '';
            let activity = null;
            
            if (this.currentAction && this.currentAction.type === 'give') {
                activity = state.activities.find(a => a.id === this.currentAction.itemId);
                if (activity && activity.points > 0) {
                    ptsText = stats.attendedToday ? `(${t('statusAttended', {days: stats.totalDays})}) +${activity.points}` : `(${t('statusNotAttended')}) +${activity.points}`;
                } else {
                    let ptsNext = stats.currentDayNumber <= 15 ? 1 : 2;
                    ptsText = stats.attendedToday ? `(${t('statusAttended', {days: stats.totalDays})}) +${ptsNext}` : `(${t('statusNextDay', {days: stats.currentDayNumber})}) +${ptsNext}`;
                }
            } else if (this.currentAction && this.currentAction.type === 'redeem') {
                let reward = state.rewards.find(r => r.id === this.currentAction.itemId);
                ptsText = `-${reward ? reward.points : 0}`;
            }

            container.innerHTML += `
                <label style="display:flex; align-items:center; padding: 8px; border-bottom: 1px solid var(--primary-light); cursor:pointer;">
                    <input type="checkbox" class="action-elder-cb" value="${elder.id}" style="width: 20px; height: 20px; margin-right: 10px;">
                    <div style="flex:1;">
                        <strong>[${f} - ${elder.bed || t('noBed')}] ${elder.name}</strong> 
                        <span style="color:#666; font-size:0.9em;">(${elder.points} ${t('colPoints')})</span>
                    </div>
                    <div style="color:var(--primary); font-size:0.9em; font-weight:bold;">${ptsText}</div>
                </label>
            `;
        });
        
        const textEl = document.getElementById('action-attendance-text');
        if (textEl) textEl.style.display = 'none';
    },

    selectAllActionElders(selectAll) {
        document.querySelectorAll('.action-elder-cb').forEach(cb => cb.checked = selectAll);
    },

    updateElderAttendance() {
        // Obsolete, replaced by dynamic generation in filterActionElders
    },

    openChartModal(type) {
        const title = document.getElementById('chart-title');
        const canvas = document.getElementById('statsChart');
        if(chartInstance) chartInstance.destroy();

        let labels = [];
        let earnData = [];
        let spendData = [];

        if (type === 'daily') {
            title.textContent = "📅 最近7天點數趨勢 / 7-Day Trend";
            for(let i=6; i>=0; i--) {
                const d = new Date();
                d.setDate(d.getDate() - i);
                labels.push(`${d.getMonth()+1}/${d.getDate()}`);
                
                let earn = 0; let spend = 0;
                state.history.forEach(h => {
                    const hd = new Date(h.timestamp);
                    if(hd.toDateString() === d.toDateString()) {
                        if(h.type === 'earn') earn += h.points;
                        if(h.type === 'spend') spend += h.points;
                    }
                });
                earnData.push(earn);
                spendData.push(spend);
            }
        } else {
            title.textContent = "📆 最近6個月趨勢 / 6-Month Trend";
            for(let i=5; i>=0; i--) {
                const d = new Date();
                d.setMonth(d.getMonth() - i);
                labels.push(`${d.getFullYear()}/${d.getMonth()+1}`);
                
                let earn = 0; let spend = 0;
                state.history.forEach(h => {
                    const hd = new Date(h.timestamp);
                    if(hd.getMonth() === d.getMonth() && hd.getFullYear() === d.getFullYear()) {
                        if(h.type === 'earn') earn += h.points;
                        if(h.type === 'spend') spend += h.points;
                    }
                });
                earnData.push(earn);
                spendData.push(spend);
            }
        }

        chartInstance = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    { label: '獲得點數 (Earn)', data: earnData, backgroundColor: '#059669' },
                    { label: '兌換點數 (Spend)', data: spendData, backgroundColor: '#b33939' }
                ]
            },
            options: { responsive: true }
        });

        this.openModal('modal-chart');
    },

    renderAll() {
        this.renderUsers();
        this.renderElders();
        this.renderActivities();
        this.renderRewards();
        this.renderHistory();
        if(document.getElementById('section-stats').classList.contains('active')) {
            app.logic.generateStats();
        }
    },

    renderUsers() {
        const container = document.getElementById('users-list');
        container.innerHTML = '';
        state.users.forEach(u => {
            const isSelf = currentUser && currentUser.id === u.id;
            let roleName = '';
            if (u.role === 'manager') roleName = t('userRoleManager');
            else if (u.role === 'nurse') roleName = t('userRoleNurse');
            else roleName = t('userRoleCaregiver');

            const display = u.displayName ? `${u.displayName} (${u.username})` : u.username;

            container.innerHTML += `
                <tr>
                    <td>${display} ${isSelf ? '(You)' : ''}</td>
                    <td>***</td>
                    <td>${roleName}</td>
                    <td>
                        <button class="btn btn-danger" onclick="app.logic.deleteUser('${u.id}')" ${u.username === 'admin' ? 'disabled' : ''}>${t('deleteBtn')}</button>
                    </td>
                </tr>
            `;
        });
    },

    renderElders() {
        const container = document.getElementById('elders-list');
        const filterSelect = document.getElementById('filter-floor');
        
        const floors = [...new Set(state.elders.map(e => e.floor || t('unclassified')))].sort((a, b) => a.localeCompare(b));
        const currentFilter = filterSelect.value;
        filterSelect.innerHTML = `<option value="ALL">${t('allFloors')}</option>`;
        floors.forEach(f => {
            filterSelect.innerHTML += `<option value="${f}">${f}</option>`;
        });
        filterSelect.value = currentFilter;

        container.innerHTML = '';
        
        this.updateElderDropdowns();

        const sortedElders = logic.getSortedElders();
        let currentFloorBeds = 0;

        sortedElders.forEach(elder => {
            const f = elder.floor || t('unclassified');
            if(currentFilter !== 'ALL' && currentFilter !== f) return;
            currentFloorBeds++;

            const unusedVouchers = state.vouchers.filter(v => v.elderId === elder.id && v.status === 'unused').length;
            const voucherBtn = unusedVouchers > 0 
                ? `<button class="btn btn-warning req-nurse" style="margin-top:10px; width:100%;" onclick="app.ui.openElderVouchers('${elder.id}')">🎟️ 待領取獎品 (${unusedVouchers})</button>`
                : `<button class="btn btn-secondary req-nurse" style="margin-top:10px; width:100%; display:none;">🎟️ 無待領取獎品</button>`;

            container.innerHTML += `
                <div class="card">
                    <h3>👴 ${tName(elder)}</h3>
                    <p><strong>[${f}]</strong> ${t('elderBed')}: ${elder.bed || '-'}</p>
                    <p>${t('currentPoints')}</p>
                    <div class="points">${elder.points}</div>
                    ${voucherBtn}
                    <div class="card-actions req-manager" style="${currentUser && (currentUser.role !== 'manager' && currentUser.role !== 'admin') ? 'display:none;' : ''}; margin-top:10px;">
                        <button class="btn btn-danger" onclick="app.logic.deleteElder('${elder.id}')">${t('deleteBtn')}</button>
                    </div>
                </div>
            `;
        });

        const statTotal = document.getElementById('stat-total-beds');
        const statFloor = document.getElementById('stat-floor-beds');
        if (statTotal) statTotal.textContent = state.elders.length;
        if (statFloor) statFloor.textContent = currentFloorBeds;
    },

    renderActivities() {
        const container = document.getElementById('activities-list');
        container.innerHTML = '';
        state.activities.forEach(activity => {
            const pointsDisplay = activity.points === 0 ? t('labelDynamic') : t('labelFixed', {pts: activity.points});
            container.innerHTML += `
                <div class="card">
                    <h3>🏃‍♂️ ${tName(activity)}</h3>
                    <div class="points point-up" style="font-size:1.2rem;">${pointsDisplay}</div>
                    <div class="card-actions">
                        <button class="btn btn-primary" onclick="app.logic.triggerAction('give', '${activity.id}')">${t('givePointsBtn')}</button>
                        <button class="btn btn-secondary req-manager" onclick="app.logic.deleteActivity('${activity.id}')" style="${currentUser && (currentUser.role !== 'manager' && currentUser.role !== 'admin') ? 'display:none;' : ''}">${t('deleteBtn')}</button>
                    </div>
                </div>
            `;
        });
    },

    renderRewards() {
        const container = document.getElementById('rewards-list');
        container.innerHTML = '';
        state.rewards.forEach(reward => {
            container.innerHTML += `
                <div class="card">
                    <h3>🎁 ${tName(reward)}</h3>
                    <div class="points point-down">-${reward.points}</div>
                    <div class="card-actions">
                        <button class="btn btn-success" onclick="app.logic.triggerAction('redeem', '${reward.id}')">${t('redeemBtn')}</button>
                        <button class="btn btn-secondary req-manager" onclick="app.logic.deleteReward('${reward.id}')" style="${currentUser && (currentUser.role !== 'manager' && currentUser.role !== 'admin') ? 'display:none;' : ''}">${t('deleteBtn')}</button>
                    </div>
                </div>
            `;
        });
    },

    openElderVouchers(elderId) {
        const elder = state.elders.find(e => e.id === elderId);
        if (!elder) return;
        
        document.getElementById('elder-vouchers-title').textContent = `${elder.name} 待領取獎品`;
        const container = document.getElementById('elder-vouchers-list');
        container.innerHTML = '';
        
        const unused = state.vouchers.filter(v => v.elderId === elderId && v.status === 'unused');
        
        if (unused.length === 0) {
            container.innerHTML = '<p>目前沒有待領取的獎品 / No pending rewards</p>';
        } else {
            unused.forEach(v => {
                const date = new Date(v.timestamp).toLocaleString('zh-TW', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
                container.innerHTML += `
                    <div class="card" style="border-left: 5px solid var(--warning, #f4a261); margin-bottom: 10px; text-align: left;">
                        <h4 style="margin:0 0 5px 0;">🎁 ${v.rewardName}</h4>
                        <p style="margin:0; font-size: 0.9rem; color: #666;">兌換時間: ${date}</p>
                        <button class="btn btn-success" style="margin-top:10px;" onclick="app.logic.claimVoucher('${v.id}', '${elderId}')">${t('claimBtn')}</button>
                    </div>
                `;
            });
        }
        
        this.openModal('modal-elder-vouchers');
    },

    updateElderDropdowns() {
        const historySelect = document.getElementById('history-elder-filter');
        const statsSelect = document.getElementById('stats-elder-filter');
        const historyFloor = document.getElementById('history-floor-filter');
        const statsFloor = document.getElementById('stats-floor-filter');
        
        const currentHist = historySelect ? historySelect.value : 'ALL';
        const currentStats = statsSelect ? statsSelect.value : 'ALL';
        const curHistF = historyFloor ? historyFloor.value : 'ALL';
        const curStatsF = statsFloor ? statsFloor.value : 'ALL';
        
        const floors = [...new Set(state.elders.map(e => e.floor || t('unclassified')))].sort((a, b) => a.localeCompare(b));
        let floorOpts = `<option value="ALL">${t('allFloors')}</option>`;
        floors.forEach(f => floorOpts += `<option value="${f}">${f}</option>`);
        
        if (historyFloor) { historyFloor.innerHTML = floorOpts; historyFloor.value = curHistF; }
        if (statsFloor) { statsFloor.innerHTML = floorOpts; statsFloor.value = curStatsF; }
        
        let histOptions = `<option value="ALL">${t('allElders')}</option>`;
        let statsOptions = `<option value="ALL">${t('allElders')}</option>`;
        
        const sortedElders = logic.getSortedElders();
        sortedElders.forEach(e => {
            const f = e.floor || t('unclassified');
            const eName = tName(e);
            const opt = `<option value="${e.id}">[${f} - ${e.bed || t('noBed')}] ${eName}</option>`;
            if (curHistF === 'ALL' || curHistF === f) histOptions += opt;
            if (curStatsF === 'ALL' || curStatsF === f) statsOptions += opt;
        });
        
        if (historySelect) { historySelect.innerHTML = histOptions; historySelect.value = currentHist; if(!historySelect.value) historySelect.value = 'ALL'; }
        if (statsSelect) { statsSelect.innerHTML = statsOptions; statsSelect.value = currentStats; if(!statsSelect.value) statsSelect.value = 'ALL'; }
    },

    renderHistory() {
        const container = document.getElementById('history-list');
        container.innerHTML = '';
        const elderFilter = document.getElementById('history-elder-filter') ? document.getElementById('history-elder-filter').value : 'ALL';
        
        const filteredHistory = [...state.history]
            .filter(h => elderFilter === 'ALL' || h.elderId === elderFilter)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        
        filteredHistory.forEach(record => {
            const date = new Date(record.timestamp);
            const timeString = date.toLocaleString('zh-TW', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
            let typeLabel = '';
            let pointClass = '';
            let prefix = '';

            if(record.type === 'earn') { typeLabel = t('typeEarn'); pointClass = 'point-up'; prefix = '+'; }
            else if(record.type === 'spend') { typeLabel = t('typeSpend'); pointClass = 'point-down'; prefix = '-'; }
            else if(record.type === 'transfer') { typeLabel = t('typeTransfer'); pointClass = 'point-up'; prefix = ''; }

            const elderInfo = state.elders.find(e => e.id === record.elderId);
            const eName = elderInfo ? tName(elderInfo) : record.elderName;

            container.innerHTML += `
                <tr>
                    <td>${timeString}</td>
                    <td>${eName}</td>
                    <td>${typeLabel}</td>
                    <td>${record.itemName}</td>
                    <td class="${pointClass}">${prefix}${record.points}</td>
                    <td>${record.operator}</td>
                </tr>
            `;
        });
    }
};

const logic = {
    async translateText(text, targetLang) {
        if (!text) return '';
        try {
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
            const response = await fetch(url);
            const data = await response.json();
            return data[0][0][0];
        } catch (e) {
            console.error('Translation failed', e);
            return text; // Fallback to original
        }
    },

    async generateTranslations(text) {
        const langs = ['en', 'vi', 'id', 'tl', 'ja']; // zh-TW is source mostly, or we auto-detect
        const translations = {};
        // Add original as fallback for zh-TW if we assume input is mostly zh-TW
        translations['zh-TW'] = text; 
        
        const promises = langs.map(async (lang) => {
            const translated = await this.translateText(text, lang);
            translations[lang] = translated;
        });
        
        await Promise.all(promises);
        return translations;
    },

    async migrateTranslations() {
        let changed = false;
        
        for (let elder of state.elders) {
            if (!elder.translations) {
                elder.translations = await this.generateTranslations(elder.name);
                changed = true;
            }
        }
        for (let activity of state.activities) {
            if (!activity.translations) {
                activity.translations = await this.generateTranslations(activity.name);
                changed = true;
            }
        }
        for (let reward of state.rewards) {
            if (!reward.translations) {
                reward.translations = await this.generateTranslations(reward.name);
                changed = true;
            }
        }
        
        if (changed) {
            saveState();
            if (currentUser) ui.renderAll();
        }
    },

    getSortedElders() {
        return [...state.elders].sort((a, b) => {
            const floorA = a.floor || '';
            const floorB = b.floor || '';
            if (floorA !== floorB) return floorA.localeCompare(floorB);
            const bedA = a.bed || '';
            const bedB = b.bed || '';
            return bedA.localeCompare(bedB, undefined, {numeric: true});
        });
    },

    login() {
        const userIn = document.getElementById('login-username').value.trim();
        const pwdIn = document.getElementById('login-password').value;
        
        const user = state.users.find(u => u.username === userIn && u.password === pwdIn);
        
        if (user) {
            currentUser = user;
            sessionStorage.setItem('currentUser', JSON.stringify(user));
            document.getElementById('login-overlay').classList.remove('active');
            document.getElementById('app-main').style.display = 'flex';
            
            document.querySelectorAll('.page-section').forEach(sec => sec.classList.remove('active'));
            document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
            document.getElementById('section-elders').classList.add('active');
            const eldersBtn = document.querySelector('.nav-btn[data-target="section-elders"]');
            if (eldersBtn) eldersBtn.classList.add('active');

            ui.applyPermissions();
            ui.renderAll();
        } else {
            alert('帳號或密碼錯誤 / Incorrect Credentials');
        }
    },

    logout() {
        currentUser = null;
        sessionStorage.removeItem('currentUser');
        document.getElementById('app-main').style.display = 'none';
        document.getElementById('login-overlay').classList.add('active');
        document.getElementById('login-password').value = '';
    },
    changeMyName() {
        const newName = document.getElementById('setting-my-name').value.trim();
        if (!newName) return ui.showToast('請輸入名字 / Enter a name');

        const user = state.users.find(u => u.id === currentUser.id);
        if (user) {
            user.displayName = newName;
            currentUser.displayName = newName;
            sessionStorage.setItem('currentUser', JSON.stringify(currentUser));
            
            if (isCloud) {
                cloudUpdate({ [`users/${user.id}/displayName`]: newName });
            } else {
                saveStateLocal();
                ui.applyPermissions(); 
                ui.renderUsers(); 
            }
            ui.showToast('名稱已更新 / Name updated');
            document.getElementById('setting-my-name').value = '';
        }
    },

    addUser() {
        const username = document.getElementById('user-username').value.trim();
        const password = document.getElementById('user-password').value.trim();
        const role = document.getElementById('user-role').value;

        if(!username || !password) return ui.showToast('資料不齊全 / Missing Data');
        if(state.users.find(u => u.username === username)) return ui.showToast('帳號已存在 / Username exists');

        const id = generateId();
        const newUser = { id, username, password, role };
        
        if (isCloud) {
            cloudUpdate({ [`users/${id}`]: newUser });
        } else {
            state.users.push(newUser);
            saveStateLocal();
            ui.renderUsers();
        }
        ui.closeModal('modal-user');
    },

    deleteUser(id) {
        if(confirm('確定刪除此帳號? / Delete user?')) {
            state.users = state.users.filter(u => u.id !== id);
            if (isCloud) {
                cloudUpdate({ [`users/${id}`]: null });
            } else {
                saveStateLocal();
            }
            ui.renderUsers();
        }
    },

    async addElder() {
        const name = document.getElementById('elder-name').value.trim();
        let floor = document.getElementById('elder-floor-select').value;
        if (floor === 'OTHER') {
            floor = document.getElementById('elder-floor-custom').value.trim();
        }
        const bed = document.getElementById('elder-bed').value.trim();
        
        if (!name || !floor) return ui.showToast('請輸入姓名與樓層 / Enter Name and Floor');

        ui.showToast('處理中... / Processing...');
        const translations = await this.generateTranslations(name);
        
        const id = generateId();
        const newElder = { id, name, floor, bed, points: 0, translations, attendance: {} };

        if (isCloud) {
            cloudUpdate({ [`elders/${id}`]: newElder });
        } else {
            state.elders.push(newElder);
            saveStateLocal();
            ui.renderElders();
        }
        
        document.getElementById('elder-floor-select').value = 'A棟1樓';
        document.getElementById('elder-floor-custom').style.display = 'none';
        ui.closeModal('modal-elder');
    },

    deleteElder(id) {
        if (confirm('確定刪除？ / Delete?')) {
            state.elders = state.elders.filter(e => e.id !== id);
            if (isCloud) {
                cloudUpdate({ [`elders/${id}`]: null });
            } else {
                saveStateLocal();
            }
            ui.renderElders();
            ui.updateElderDropdowns();
        }
    },

    performTransfer() {
        const fromId = document.getElementById('transfer-from-select').value;
        const toId = document.getElementById('transfer-to-select').value;
        const pts = parseInt(document.getElementById('transfer-points').value, 10);

        if(!fromId || !toId || isNaN(pts) || pts <= 0) return ui.showToast('資料錯誤 / Invalid Input');
        if(fromId === toId) return ui.showToast('不能轉給自己 / Cannot transfer to self');

        const eFrom = state.elders.find(e => e.id === fromId);
        const eTo = state.elders.find(e => e.id === toId);

        if(eFrom.points < pts) return ui.showToast('轉出者分數不足 / Insufficient Points');

        eFrom.points -= pts;
        eTo.points += pts;

        const ts = new Date().toISOString();
        const operatorName = currentUser.displayName || currentUser.username;
        const hId1 = generateId();
        const hId2 = generateId();
        
        const h1 = {
            id: hId1, timestamp: ts, elderId: eFrom.id, elderName: eFrom.name,
            type: 'transfer', itemName: t('transferMsg', {floor: eTo.floor || t('unclassified'), name: eTo.name}).replace('轉入', '轉出至').replace('Transferred from', 'Transferred to').replace('Chuyển từ', 'Chuyển đến'), points: -pts, operator: operatorName
        };
        const h2 = {
            id: hId2, timestamp: ts, elderId: eTo.id, elderName: eTo.name,
            type: 'transfer', itemName: t('transferMsg', {floor: eFrom.floor || t('unclassified'), name: eFrom.name}), points: pts, operator: operatorName
        };

        if (isCloud) {
            cloudUpdate({
                [`elders/${eFrom.id}/points`]: eFrom.points,
                [`elders/${eTo.id}/points`]: eTo.points,
                [`history/${hId1}`]: h1,
                [`history/${hId2}`]: h2
            });
        } else {
            state.history.push(h1, h2);
            saveStateLocal();
            ui.renderAll();
        }
        ui.closeModal('modal-transfer');
        ui.showToast('轉移成功 / Transfer Success');
    },

    async addActivity() {
        const name = document.getElementById('activity-name').value.trim();
        const mode = document.getElementById('activity-mode').value;
        const points = mode === 'fixed' ? parseInt(document.getElementById('activity-points').value, 10) : 0;
        
        if (!name) return ui.showToast('資料錯誤 / Error');
        if (mode === 'fixed' && (isNaN(points) || points <= 0)) return ui.showToast('請輸入大於 0 的點數');

        ui.showToast('處理中... / Processing...');
        const translations = await this.generateTranslations(name);

        const id = generateId();
        const newAct = { id, name, points, translations };
        
        if (isCloud) {
            cloudUpdate({ [`activities/${id}`]: newAct });
        } else {
            state.activities.push(newAct);
            saveStateLocal();
            ui.renderActivities();
        }
        ui.closeModal('modal-activity');
    },

    deleteActivity(id) {
        if (confirm('確定刪除？ / Delete?')) {
            state.activities = state.activities.filter(a => a.id !== id);
            if (isCloud) {
                cloudUpdate({ [`activities/${id}`]: null });
            } else {
                saveStateLocal();
            }
            ui.renderActivities();
        }
    },

    async addReward() {
        const name = document.getElementById('reward-name').value.trim();
        const points = parseInt(document.getElementById('reward-points').value, 10);
        if (!name || isNaN(points) || points <= 0) return ui.showToast('資料錯誤 / Error');

        ui.showToast('處理中... / Processing...');
        const translations = await this.generateTranslations(name);

        const id = generateId();
        const newRew = { id, name, points, translations };
        
        if (isCloud) {
            cloudUpdate({ [`rewards/${id}`]: newRew });
        } else {
            state.rewards.push(newRew);
            saveStateLocal();
            ui.renderRewards();
        }
        ui.closeModal('modal-reward');
    },

    deleteReward(id) {
        if (confirm('確定刪除？ / Delete?')) {
            state.rewards = state.rewards.filter(r => r.id !== id);
            if (isCloud) {
                cloudUpdate({ [`rewards/${id}`]: null });
            } else {
                saveStateLocal();
            }
            ui.renderRewards();
        }
    },

    triggerAction(type, itemId) {
        const item = (type === 'give') ? state.activities.find(a => a.id === itemId) : state.rewards.find(r => r.id === itemId);
        if (item) ui.openActionModal(type, item);
    },

    async ensureHistoryLoaded() {
        if (!isCloud || !dbRef) return;
        ui.showToast('載入歷史紀錄中... / Loading History...');
        const loadingOverlay = document.getElementById('data-loading-overlay');
        if (loadingOverlay) loadingOverlay.style.display = 'flex';
        try {
            const snapshot = await dbRef.child('history').once('value');
            const data = snapshot.val();
            state.history = data ? Object.values(data) : [];
        } catch (e) {
            console.error("History load error:", e);
        }
        if (loadingOverlay) loadingOverlay.style.display = 'none';
    },

    getElderAttendanceDaysThisMonth(elder) {
        if (!elder || !elder.attendance) return { totalDays: 0, attendedToday: false, currentDayNumber: 1 };
        
        const today = new Date();
        const thisMonth = today.getMonth();
        const thisYear = today.getFullYear();
        const todayKey = today.toISOString().slice(0, 10); // YYYY-MM-DD
        
        let uniqueDays = 0;
        let attendedToday = false;
        
        for (const dateStr of Object.keys(elder.attendance)) {
            const d = new Date(dateStr);
            if (d.getMonth() === thisMonth && d.getFullYear() === thisYear) {
                uniqueDays++;
                if (dateStr === todayKey) attendedToday = true;
            }
        }
        
        const currentDayNumber = attendedToday ? uniqueDays : uniqueDays + 1;
        return { totalDays: uniqueDays, attendedToday, currentDayNumber };
    },

    performGivePoints(elderIds, activityId) {
        if (!Array.isArray(elderIds)) elderIds = [elderIds];
        const activity = state.activities.find(a => a.id === activityId);
        if (!activity) return;

        let totalEarned = 0;
        let processedCount = 0;
        const updates = {};
        const todayKey = new Date().toISOString().slice(0, 10);
        const operatorName = currentUser.displayName || currentUser.username;

        elderIds.forEach(elderId => {
            const elder = state.elders.find(e => e.id === elderId);
            if (elder) {
                const stats = this.getElderAttendanceDaysThisMonth(elder);
                
                let earnedPoints;
                let itemNameStr;
                
                if (activity.points === 0) {
                    earnedPoints = stats.currentDayNumber <= 15 ? 1 : 2;
                    itemNameStr = `${activity.name} ${t('itemDynamic', {days: stats.currentDayNumber})}`;
                } else {
                    earnedPoints = activity.points;
                    itemNameStr = `${activity.name} ${t('itemFixed')}`;
                }

                totalEarned += earnedPoints;
                processedCount++;
                const hId = generateId();
                const hRec = {
                    id: hId, timestamp: new Date().toISOString(),
                    elderId: elder.id, elderName: elder.name, type: 'earn',
                    itemName: itemNameStr, points: earnedPoints, operator: operatorName
                };

                if (isCloud) {
                    updates[`elders/${elder.id}/points`] = elder.points + earnedPoints;
                    updates[`elders/${elder.id}/attendance/${todayKey}`] = true;
                    updates[`history/${hId}`] = hRec;
                } else {
                    elder.points += earnedPoints;
                    if(!elder.attendance) elder.attendance = {};
                    elder.attendance[todayKey] = true;
                    state.history.push(hRec);
                }
            }
        });

        if (processedCount > 0) {
            if (isCloud) {
                cloudUpdate(updates);
            } else {
                saveStateLocal();
                ui.renderAll();
            }
            ui.closeModal('modal-action');
            ui.showToast(`成功發放給 ${processedCount} 人, 共 ${totalEarned} 點 / Success`);
        }
    },

    performRedeemPoints(elderIds, rewardId) {
        if (!Array.isArray(elderIds)) elderIds = [elderIds];
        const reward = state.rewards.find(r => r.id === rewardId);
        if (!reward) return;

        let processedCount = 0;
        let failedCount = 0;
        const updates = {};
        const operatorName = currentUser.displayName || currentUser.username;
        const ts = new Date().toISOString();

        elderIds.forEach(elderId => {
            const elder = state.elders.find(e => e.id === elderId);
            if (elder) {
                if (elder.points < reward.points) {
                    failedCount++;
                } else {
                    processedCount++;
                    const hId = generateId();
                    const vId = generateId();
                    
                    const hRec = {
                        id: hId, timestamp: ts, elderId: elder.id, elderName: elder.name,
                        type: 'spend', itemName: reward.name, points: reward.points, operator: operatorName
                    };
                    const vRec = {
                        id: vId, timestamp: ts, elderId: elder.id, elderName: elder.name,
                        rewardName: reward.name, status: 'unused', operator: operatorName
                    };

                    if (isCloud) {
                        updates[`elders/${elder.id}/points`] = elder.points - reward.points;
                        updates[`history/${hId}`] = hRec;
                        updates[`vouchers/${vId}`] = vRec;
                    } else {
                        elder.points -= reward.points;
                        state.history.push(hRec);
                        state.vouchers.push(vRec);
                    }
                }
            }
        });

        if (processedCount > 0 || failedCount > 0) {
            if (isCloud) {
                cloudUpdate(updates);
            } else {
                saveStateLocal();
                ui.renderAll();
            }
            ui.closeModal('modal-action');
            
            let msg = `成功兌換 ${processedCount} 份 / Success`;
            if (failedCount > 0) msg += `, ${failedCount} 人積分不足 / Failed`;
            ui.showToast(msg);
        }
    },

    claimVoucher(voucherId, elderId) {
        const voucher = state.vouchers.find(v => v.id === voucherId);
        if (voucher && voucher.status === 'unused') {
            if (confirm('確定要核銷並發放此實體物品嗎？ / Confirm claim item?')) {
                voucher.status = 'used';
                const operatorName = currentUser.displayName || currentUser.username;
                state.history.push({
                    id: generateId(), timestamp: new Date().toISOString(),
                    elderId: voucher.elderId, elderName: voucher.elderName, type: 'claim',
                    itemName: `[核銷發放] ${voucher.rewardName}`, points: 0, operator: operatorName
                });
                saveState();
                ui.renderElders();
                ui.openElderVouchers(elderId); // refresh modal list
                
                // If no more vouchers, close the modal automatically
                const remaining = state.vouchers.filter(v => v.elderId === elderId && v.status === 'unused');
                if (remaining.length === 0) {
                    ui.closeModal('modal-elder-vouchers');
                }
                
                ui.showToast('核銷成功 / Claim successful');
            }
        }
    },

    async exportCSV() {
        await this.ensureHistoryLoaded();
        const startInput = document.getElementById('export-start-time').value;
        const endInput = document.getElementById('export-end-time').value;
        
        let startTimestamp = startInput ? new Date(startInput).getTime() : 0;
        let endTimestamp = endInput ? new Date(endInput).getTime() : Infinity;

        let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
        csvContent += "時間 Time,長者 Elder,類型 Type,項目 Item,點數 Points,操作員 Operator\n";
        
        let hasRecords = false;

        const elderFilter = document.getElementById('history-elder-filter') ? document.getElementById('history-elder-filter').value : 'ALL';

        state.history.filter(h => elderFilter === 'ALL' || h.elderId === elderFilter).forEach(r => {
            const recordTime = new Date(r.timestamp).getTime();
            if (recordTime >= startTimestamp && recordTime <= endTimestamp) {
                const timeStr = new Date(r.timestamp).toLocaleString('zh-TW', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
                const row = `"${timeStr}","${r.elderName}","${r.type}","${r.itemName}","${r.points}","${r.operator || ''}"`;
                csvContent += row + "\n";
                hasRecords = true;
            }
        });

        if (!hasRecords) return ui.showToast('這個時間區段內沒有紀錄 / No records found');

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `care-points-history-${new Date().toISOString().slice(0,10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    },

    generateStats() {
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        
        const thisMonth = today.getMonth();
        const lastMonth = (thisMonth === 0) ? 11 : thisMonth - 1;

        const elderFilter = document.getElementById('stats-elder-filter') ? document.getElementById('stats-elder-filter').value : 'ALL';

        const getParticipants = (filterFn) => {
            return [...new Set(state.history
                .filter(h => h.type === 'earn' && filterFn(new Date(h.timestamp)))
                .filter(h => elderFilter === 'ALL' || h.elderId === elderFilter)
                .map(h => h.elderName)
            )];
        };

        const getStatsHtml = (currentP, previousP, filterFnCurrent, filterFnPrev) => {
            if (elderFilter !== 'ALL') {
                const elder = state.elders.find(e => e.id === elderFilter);
                if (!elder) return `<p>${t('statsElderNotFound')}</p>`;
                
                let currentEarn = 0, currentSpend = 0;
                const elderHistory = state.history.filter(h => h.elderId === elderFilter);
                const uniqueDates = new Set();

                elderHistory.forEach(h => {
                    if(filterFnCurrent(new Date(h.timestamp))) {
                        if(h.type === 'earn') {
                            currentEarn += h.points;
                            uniqueDates.add(new Date(h.timestamp).toDateString());
                        }
                        if(h.type === 'spend') currentSpend += h.points;
                    }
                });
                
                return `
                    <div style="background:rgba(255,255,255,0.7); padding:1.2rem; border-radius:12px; margin-bottom:10px; border:1px solid var(--border);">
                        <h4 style="color:var(--primary-dark); margin-bottom:10px; font-size:1.2rem;">👤 ${elder.name} (目前總點數: ${elder.points})</h4>
                        <div style="display:flex; justify-content:space-between; margin-bottom:5px;">
                            <div><strong>${t('statsEarned')}</strong> <span style="color:var(--success); font-weight:bold;">${currentEarn}</span></div>
                            <div><strong>${t('statsRedeemed')}</strong> <span style="color:var(--danger); font-weight:bold;">${currentSpend}</span></div>
                        </div>
                        <div style="margin-top:10px; padding-top:10px; border-top:1px dashed var(--border);">
                            <strong>${t('statsAttendance')}</strong> <span style="font-weight:bold;">${uniqueDates.size}</span>
                        </div>
                    </div>
                `;
            } else {
                const sortByBed = (namesArray) => {
                    return namesArray.slice().sort((nameA, nameB) => {
                        const elderA = state.elders.find(e => e.name === nameA);
                        const elderB = state.elders.find(e => e.name === nameB);
                        if(!elderA || !elderB) return nameA.localeCompare(nameB);
                        const floorA = elderA.floor || '';
                        const floorB = elderB.floor || '';
                        if (floorA !== floorB) return floorA.localeCompare(floorB);
                        const bedA = elderA.bed || '';
                        const bedB = elderB.bed || '';
                        return bedA.localeCompare(bedB, undefined, {numeric: true});
                    });
                };

                const newP = sortByBed(currentP.filter(x => !previousP.includes(x)));
                const allElderNames = state.elders.map(e => e.name);
                const lostP = sortByBed(allElderNames.filter(x => !currentP.includes(x)));
                
                let currentEarn = 0, currentSpend = 0;
                let prevEarn = 0, prevSpend = 0;
                
                state.history.forEach(h => {
                    if(filterFnCurrent(new Date(h.timestamp))) {
                        if(h.type === 'earn') currentEarn += h.points;
                        if(h.type === 'spend') currentSpend += h.points;
                    }
                    if(filterFnPrev(new Date(h.timestamp))) {
                        if(h.type === 'earn') prevEarn += h.points;
                        if(h.type === 'spend') prevSpend += h.points;
                    }
                });

                return `
                    <div style="display:flex; justify-content:space-between; margin-bottom:10px;">
                        <div><strong>${t('statsEarned')}</strong> <span style="color:var(--success); font-weight:bold;">${currentEarn}</span> ${t('statsPrev', {pts: prevEarn})}</div>
                        <div><strong>${t('statsRedeemed')}</strong> <span style="color:var(--danger); font-weight:bold;">${currentSpend}</span> ${t('statsPrev', {pts: prevSpend})}</div>
                    </div>
                    <hr style="opacity:0.2; margin:10px 0; border-color: currentColor;">
                    <p><strong>👥 ${t('participants')}:</strong> ${currentP.length}</p>
                    <p style="color:var(--success)"><strong>➕ ${t('newParticipants')}:</strong> ${newP.length > 0 ? newP.map(n => `<span style="white-space:nowrap;">${n}</span>`).join(', ') : t('none')}</p>
                    <p style="color:var(--danger)"><strong>➖ ${t('lostParticipants')}:</strong> ${lostP.length > 0 ? lostP.map(n => `<span style="white-space:nowrap;">${n}</span>`).join(', ') : t('none')}</p>
                `;
            }
        };

        const todayFn = d => d.toDateString() === today.toDateString();
        const yestFn = d => d.toDateString() === yesterday.toDateString();
        const thisMFn = d => d.getMonth() === thisMonth && d.getFullYear() === today.getFullYear();
        const lastMFn = d => d.getMonth() === lastMonth && (lastMonth === 11 ? d.getFullYear() === today.getFullYear() -1 : d.getFullYear() === today.getFullYear());

        const todayP = getParticipants(todayFn);
        const yesterdayP = getParticipants(yestFn);
        const thisMonthP = getParticipants(thisMFn);
        const lastMonthP = getParticipants(lastMFn);

        document.getElementById('daily-stats-content').innerHTML = getStatsHtml(todayP, yesterdayP, todayFn, yestFn);
        document.getElementById('monthly-stats-content').innerHTML = getStatsHtml(thisMonthP, lastMonthP, thisMFn, lastMFn);
    },

    downloadBackup() {
        if (!isCloud) {
            alert('系統目前沒有連線到雲端。');
            return;
        }
        ui.showToast('正在產生備份檔案... / Generating backup...');
        
        // Convert array state to object state matching Firebase structure
        const backupData = {
            users: state.users.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
            elders: state.elders.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
            activities: state.activities.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
            rewards: state.rewards.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
            vouchers: state.vouchers.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
            history: state.history.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
            appName: state.appName
        };

        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", `care-points-backup-${new Date().toISOString().slice(0, 10)}.json`);
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
        
        ui.showToast('備份下載完成！ / Backup downloaded!');
    },

    restoreBackup(event) {
        const file = event.target.files[0];
        if (!file) return;

        if (!isCloud) {
            alert('系統目前沒有連線到雲端，無法進行還原。');
            event.target.value = '';
            return;
        }

        if (!confirm('警告：這將會完全覆蓋雲端目前的所有資料！\n\n您確定要從這個備份檔還原系統嗎？')) {
            event.target.value = '';
            return;
        }

        ui.showToast('正在讀取備份檔... / Reading backup...');
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const backupData = JSON.parse(e.target.result);
                // Validate if it's our backup structure
                if (backupData.users === undefined || backupData.elders === undefined) {
                    alert('這似乎不是有效的系統備份檔格式！');
                    return;
                }
                
                ui.showToast('正在上傳並覆蓋雲端資料... / Restoring to cloud...');
                
                // Overwrite the entire database via dbRef.set()
                dbRef.set(backupData)
                    .then(() => {
                        alert('✅ 系統資料還原成功！系統將在關閉此視窗後重新載入。');
                        window.location.reload();
                    })
                    .catch((err) => {
                        console.error('還原失敗:', err);
                        alert('還原過程發生錯誤: ' + err.message);
                    });

            } catch (err) {
                console.error(err);
                alert('備份檔讀取失敗或格式錯誤！');
            } finally {
                event.target.value = '';
            }
        };
        reader.readAsText(file);
    },

    performAutoBackup() {
        if (!isCloud || state.users.length === 0) return;
        try {
            const backupData = {
                users: state.users.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
                elders: state.elders.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
                activities: state.activities.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
                rewards: state.rewards.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
                vouchers: state.vouchers.reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
                history: state.history.slice(-2000).reduce((acc, obj) => { acc[obj.id] = obj; return acc; }, {}),
                appName: state.appName,
                timestamp: new Date().toISOString()
            };
            localStorage.setItem('auto_backup_v3', JSON.stringify(backupData));
        } catch (e) {
            console.error('自動備份失敗', e);
        }
    }
};

window.app = { ui, logic };

document.addEventListener('DOMContentLoaded', () => {
    app.ui.init();
    
    // 自動修補張嘉男 5/4 出席紀錄
    if (localStorage.getItem('temp_fix_zhang_5_4') !== 'done') {
        setTimeout(() => {
            if (typeof dbRef !== 'undefined' && dbRef && state.elders) {
                const target = state.elders.find(e => e.name && e.name.includes('張嘉男'));
                if (target) {
                    dbRef.child(`elders/${target.id}/attendance/2026-05-04`).set(true).then(() => {
                        localStorage.setItem('temp_fix_zhang_5_4', 'done');
                        app.ui.showToast('✅ 系統已自動為 105-3 張嘉男 補上 5/4 的出席天數！');
                        app.ui.renderElders(); // 刷新畫面
                    });
                }
            }
        }, 3000); // 延遲 3 秒確保資料庫已經載入完成
    }
});
