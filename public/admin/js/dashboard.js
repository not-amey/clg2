/**
 * Single-Page Admin Dashboard Controller
 */

let state = {
    currentTab: 'dashboard',
    departments: [],
    facultyList: [],
    students: { page: 1, limit: 200, totalPages: 1, search: '', standard: '', stream: '', division: '', status: '', sortBy: null, sortOrder: 'asc', allStudents: [], allUnfilteredStudents: [], knownClasses: [], collapsedGroups: new Set() },
    faculty: { page: 1, limit: 10, totalPages: 1, search: '', dept: '', status: '' },
    courses: { page: 1, limit: 10, totalPages: 1, search: '', dept: '' },
    notices: { page: 1, limit: 10, totalPages: 1, search: '', category: '', target: '' },
    applications: { page: 1, limit: 10, totalPages: 1, search: '', status: '' },
    logs: { page: 1, limit: 15, totalPages: 1, search: '', entity: '' }
};

window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
        window.location.reload();
    }
});

document.addEventListener('DOMContentLoaded', async () => {
    initAdminResponsiveUI();

    const navEntries = performance.getEntriesByType('navigation');
    const isReload = navEntries.length > 0 && navEntries[0].type === 'reload';

    // Apply cached brand logo immediately so sidebar does not flicker
    try {
        const cachedLogo = localStorage.getItem('sgrwjc_site_logo');
        if (cachedLogo) updateAdminPanelHeaderLogo(cachedLogo);
    } catch (e) {}

    // Fire startup API requests in parallel with session check instead of waiting sequentially
    const statsPromise = isReload ? null : fetchDashboardStats().catch(err => ({ __error: err }));
    if (!isReload) {
        loadAdminHeaderLogo();
        loadDepartments();
    }

    const user = await checkSession();
    if (!user) return;

    const authGuard = document.getElementById('admin-auth-guard');
    if (authGuard) authGuard.remove();

    switchTab('dashboard', statsPromise);
});

function initAdminResponsiveUI() {
    const menuToggle = document.getElementById('admin-menu-toggle');
    const sidebar = document.querySelector('.sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const closeBtn = document.getElementById('sidebar-close-btn');
    const overflowBtn = document.getElementById('header-overflow-btn');
    const overflowMenu = document.getElementById('header-overflow-menu');

    function openSidebar() {
        if (sidebar) sidebar.classList.add('open');
        if (backdrop) backdrop.classList.add('active');
        if (menuToggle) menuToggle.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
    }

    function closeSidebar() {
        if (sidebar) sidebar.classList.remove('open');
        if (backdrop) backdrop.classList.remove('active');
        if (menuToggle) menuToggle.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
    }

    if (menuToggle) {
        menuToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            if (sidebar && sidebar.classList.contains('open')) {
                closeSidebar();
            } else {
                openSidebar();
            }
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            closeSidebar();
        });
    }

    if (backdrop) {
        backdrop.addEventListener('click', closeSidebar);
    }

    // Tapping any menu item button in sidebar closes drawer on small screens
    document.querySelectorAll('.sidebar .nav-item button, .sidebar-footer button').forEach(btn => {
        btn.addEventListener('click', () => {
            if (window.innerWidth <= 768) {
                closeSidebar();
            }
        });
    });

    // Overflow Menu handling
    if (overflowBtn && overflowMenu) {
        overflowBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            overflowMenu.classList.toggle('open');
        });

        document.addEventListener('click', (e) => {
            if (!overflowMenu.contains(e.target) && e.target !== overflowBtn) {
                overflowMenu.classList.remove('open');
            }
        });
    }

    window.addEventListener('resize', () => {
        if (window.innerWidth > 768) {
            closeSidebar();
            if (overflowMenu) overflowMenu.classList.remove('open');
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (sidebar && sidebar.classList.contains('open')) {
                closeSidebar();
            }
            if (overflowMenu && overflowMenu.classList.contains('open')) {
                overflowMenu.classList.remove('open');
            }
        }
    });
}

function switchTab(tabId, prefetchedStatsPromise = null) {
    state.currentTab = tabId;

    // Highlight sidebar item
    document.querySelectorAll('.nav-item button').forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('onclick')?.includes(tabId)) {
            btn.classList.add('active');
        }
    });

    // Close mobile drawer on tab switch
    if (window.innerWidth <= 768) {
        const sidebar = document.querySelector('.sidebar');
        const backdrop = document.getElementById('sidebar-backdrop');
        if (sidebar) sidebar.classList.remove('open');
        if (backdrop) backdrop.classList.remove('active');
        document.body.style.overflow = '';
    }

    // Update Top Header Title
    const titleMap = {
        'dashboard': 'Overview Dashboard',
        'students': 'Student Records Management',
        'faculty': 'Faculty & Staff Directory',
        'courses': 'Course Catalog & Departments',
        'notices': 'Notices & Announcements',
        'applications': 'Admissions & Applications',
        'cms': 'Website Content & Image Management',
        'logs': 'Security Audit Trail & Logs',
        'admins': 'Admin Users & Roles',
        'danger-zone': 'Danger Zone — Critical Operations'
    };
    document.getElementById('header-title-text').textContent = titleMap[tabId] || 'Admin Portal';

    // Show/Hide views
    document.querySelectorAll('.view-section').forEach(sec => sec.style.display = 'none');
    const activeSec = document.getElementById(`view-${tabId}`);
    if (activeSec) activeSec.style.display = 'block';

    // Fetch view data
    if (tabId === 'dashboard') loadDashboardStats(prefetchedStatsPromise);
    else if (tabId === 'students') loadStudents();
    else if (tabId === 'faculty') loadFaculty();
    else if (tabId === 'courses') loadCourses();
    else if (tabId === 'notices') loadNotices();
    else if (tabId === 'applications') loadApplications();
    else if (tabId === 'cms') loadCMSSettings();
    else if (tabId === 'logs') loadLogs();
    else if (tabId === 'admins') loadAdmins();
}

async function loadDepartments() {
    try {
        const res = await apiRequest('/api/courses/departments');
        if (res.success) {
            state.departments = res.data;
            populateDepartmentSelects();
        }
    } catch (e) {
        console.error(e);
    }
}

function populateDepartmentSelects() {
    const selects = ['filter-student-dept', 'modal-student-dept'];
    selects.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const isFilter = id.startsWith('filter');
        el.innerHTML = isFilter ? '<option value="">All Streams / Departments</option>' : '<option value="">Select Stream / Department</option>';
        state.departments.forEach(d => {
            el.innerHTML += `<option value="${d.id}">${d.name}</option>`;
        });
    });
}

/* ================= 1. DASHBOARD ================= */
function fetchDashboardStats() {
    return apiRequest('/api/dashboard/stats');
}

function setStatValue(id, value) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('stat-loading');
    el.removeAttribute('aria-busy');
    el.textContent = value;
}

async function loadDashboardStats(prefetchedPromise = null) {
    try {
        const res = await (prefetchedPromise || fetchDashboardStats());
        if (res && res.__error) throw res.__error;
        if (!res || !res.success) return;

        const { counts, recentLogs } = res.data;

        setStatValue('stat-students', counts.totalStudents);
        setStatValue('stat-faculty', counts.totalFaculty);
        setStatValue('stat-courses', counts.totalCourses);
        setStatValue('stat-notices', counts.activeNotices);
        setStatValue('stat-apps', counts.pendingApplications);
        setStatValue('stat-admins', counts.activeAdmins);

        // Render Recent Activity Stream
        const logsContainer = document.getElementById('recent-activity-list');
        if (logsContainer) {
            logsContainer.innerHTML = recentLogs.map(log => `
                <div style="display: flex; gap: 1rem; padding: 0.75rem 0; border-bottom: 1px solid var(--border-glass);">
                    <div style="width: 36px; height: 36px; border-radius: 50%; background: #1E293B; color: #94A3B8; display: flex; align-items: center; justify-content: center;">
                        <i class="fas fa-history"></i>
                    </div>
                    <div style="flex: 1;">
                        <div style="display: flex; justify-content: space-between; font-size: 0.85rem; flex-wrap: wrap; gap: 4px;">
                            <strong>${log.admin_username}</strong>
                            <span style="color: var(--text-dim); font-size: 0.8rem;">${new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <p style="font-size: 0.82rem; color: var(--text-muted); margin-top: 0.2rem;">${log.action} - ${log.details}</p>
                    </div>
                </div>
            `).join('');
        }
    } catch (err) {
        if (err && err.status === 401) return;
        setStatValue('stat-students', '—');
        setStatValue('stat-admins', '—');
        showToast('Failed to load dashboard stats', 'error');
    }
}

/* ================= 2. STUDENTS ================= */

function populateYearPicker(selectedYear = null) {
    const yearInput = document.getElementById('modal-student-year');
    if (!yearInput) return;

    const currentYear = new Date().getFullYear();
    yearInput.value = selectedYear ? String(parseInt(selectedYear, 10) || currentYear) : String(currentYear);
}

function buildStudentRollPrefix(std, stream, div) {
    const streamMap = { 'Commerce': 'C', 'Science': 'S', 'Arts': 'A' };
    const stdMap = { '11th': '11', '12th': '12' };
    const divMap = { 'A': '1', 'B': '2', 'C': '3', 'D': '4', 'E': '5' };

    return (streamMap[stream] || '') + (stdMap[std] || '') + (divMap[(div || '').toUpperCase()] || '');
}

function getNextRollNumberForClass(std, stream, div) {
    const prefix = buildStudentRollPrefix(std, stream, div);
    if (!std || !stream || !div) {
        return prefix;
    }

    const pool = (state.students.allUnfilteredStudents && state.students.allUnfilteredStudents.length > 0)
        ? state.students.allUnfilteredStudents
        : (state.students.allStudents || []);

    const prefixUpper = prefix.toUpperCase();
    let maxNum = 0;
    let padWidth = 2;

    pool.forEach(s => {
        const r = (s.roll_number || '').toString().trim();
        if (r.toUpperCase().startsWith(prefixUpper)) {
            const tail = r.slice(prefix.length);
            if (/^\d+$/.test(tail)) {
                const n = parseInt(tail, 10);
                if (n > maxNum) maxNum = n;
                if (tail.length > padWidth) padWidth = tail.length;
            }
        }
    });

    const nextNum = maxNum > 0 ? maxNum + 1 : 1;
    return prefix + String(nextNum).padStart(padWidth, '0');
}

function setRollPreviewLock(locked) {
    const rollInput = document.getElementById('modal-student-roll');
    const toggleBtn = document.getElementById('btn-toggle-roll-edit');
    const hintEl = document.getElementById('roll-number-hint');
    if (!rollInput) return;

    rollInput.readOnly = locked;
    if (toggleBtn) {
        toggleBtn.innerHTML = locked
            ? '<i class="fas fa-edit"></i> Edit'
            : '<i class="fas fa-lock"></i> Auto';
        toggleBtn.title = locked
            ? 'Unlock to manually edit Roll Number'
            : 'Lock back to auto-generated preview';
    }
    if (hintEl) {
        hintEl.textContent = locked
            ? 'Auto-generated preview (next number after last in class). Click Edit to customize.'
            : 'Manual edit mode active. Click Auto to restore auto-generated roll number.';
    }
}

function toggleRollNumberEdit() {
    const rollInput = document.getElementById('modal-student-roll');
    if (!rollInput) return;

    const currentlyLocked = rollInput.readOnly;
    if (currentlyLocked) {
        setRollPreviewLock(false);
        rollInput.focus();
        rollInput.select();
    } else {
        setRollPreviewLock(true);
        updateAutoRollNumber();
    }
}

function updateAutoRollNumber() {
    const rollInput = document.getElementById('modal-student-roll');
    if (!rollInput) return;

    const std = document.getElementById('modal-student-standard')?.value || '';
    const stream = document.getElementById('modal-student-stream')?.value || '';
    const div = document.getElementById('modal-student-division')?.value || '';

    const studentId = document.getElementById('student-id')?.value || '';
    const originalClass = rollInput.dataset.originalClass || '';
    const originalRoll = rollInput.dataset.originalRoll || '';
    const currentClass = `${std}|${stream}|${div}`;

    // If user manually unlocked Edit mode, only adjust prefix when they change class
    if (!rollInput.readOnly) {
        const newPrefix = buildStudentRollPrefix(std, stream, div);
        const prevPrefix = rollInput.dataset.autoPrefix || '';
        const currentVal = (rollInput.value || '').trim();
        let suffix = '';
        if (prevPrefix && currentVal.toUpperCase().startsWith(prevPrefix.toUpperCase())) {
            suffix = currentVal.slice(prevPrefix.length);
        } else if (/^\d+$/.test(currentVal)) {
            suffix = currentVal;
        } else if (/^[CSA](?:11|12)[1-5](\d*)$/i.test(currentVal)) {
            suffix = currentVal.replace(/^[CSA](?:11|12)[1-5]/i, '');
        }
        if (newPrefix || suffix) {
            rollInput.value = newPrefix + suffix;
        }
        rollInput.dataset.autoPrefix = newPrefix;
        return;
    }

    // Preview (locked) mode: preserve existing student's roll if class wasn't changed
    if (studentId && originalRoll && currentClass === originalClass) {
        rollInput.value = originalRoll;
        rollInput.dataset.autoPrefix = buildStudentRollPrefix(std, stream, div);
        return;
    }

    const generated = getNextRollNumberForClass(std, stream, div);
    rollInput.value = generated;
    rollInput.dataset.autoPrefix = buildStudentRollPrefix(std, stream, div);
}

function handleStandardChange(skipRollUpdate = false) {
    const standardSelect = document.getElementById('modal-student-standard');
    if (!standardSelect) return;

    if (standardSelect.value) {
        clearFieldError('modal-student-standard', 'error-student-standard');
    }
    if (!skipRollUpdate) {
        updateAutoRollNumber();
    }
}

function handleStreamChange(skipRollUpdate = false) {
    const streamSelect = document.getElementById('modal-student-stream');
    if (!streamSelect) return;
    if (streamSelect.value) {
        clearFieldError('modal-student-stream', 'error-student-stream');
        const deptObj = state.departments.find(d => d.name.toLowerCase() === streamSelect.value.toLowerCase());
        const deptInput = document.getElementById('modal-student-dept');
        if (deptInput && deptObj) {
            deptInput.value = deptObj.id;
        }
    }
    if (!skipRollUpdate) {
        updateAutoRollNumber();
    }
}

function handleDivisionChange(skipRollUpdate = false) {
    const divSelect = document.getElementById('modal-student-division');
    if (divSelect && divSelect.value) {
        clearFieldError('modal-student-division', 'error-student-division');
    }
    if (!skipRollUpdate) {
        updateAutoRollNumber();
    }
}

function showFieldError(inputId, errorId, message) {
    const input = document.getElementById(inputId);
    const errorEl = document.getElementById(errorId);
    if (input) {
        input.style.borderColor = '#EF4444';
    }
    if (errorEl) {
        errorEl.textContent = message;
        errorEl.style.display = 'block';
    }
}

function clearFieldError(inputId, errorId) {
    const input = document.getElementById(inputId);
    const errorEl = document.getElementById(errorId);
    if (input) {
        input.style.borderColor = '';
    }
    if (errorEl) {
        errorEl.textContent = '';
        errorEl.style.display = 'none';
    }
}

function clearStudentValidationErrors() {
    clearFieldError('modal-student-phone', 'error-student-phone');
    clearFieldError('modal-student-standard', 'error-student-standard');
    clearFieldError('modal-student-stream', 'error-student-stream');
    clearFieldError('modal-student-division', 'error-student-division');
}

function validateStudentForm() {
    clearStudentValidationErrors();
    let isValid = true;
    let firstInvalidEl = null;

    // 1. Phone Number (Mandatory + format check)
    const phoneInput = document.getElementById('modal-student-phone');
    const phoneVal = phoneInput ? phoneInput.value.trim() : '';
    if (!phoneVal) {
        showFieldError('modal-student-phone', 'error-student-phone', 'Phone number is required.');
        isValid = false;
        if (!firstInvalidEl) firstInvalidEl = phoneInput;
    } else {
        const digits = phoneVal.replace(/\D/g, '');
        if (digits.length < 10 || digits.length > 15) {
            showFieldError('modal-student-phone', 'error-student-phone', 'Please enter a valid phone number (at least 10 digits).');
            isValid = false;
            if (!firstInvalidEl) firstInvalidEl = phoneInput;
        }
    }

    // 2. Standard (Mandatory)
    const stdSelect = document.getElementById('modal-student-standard');
    if (!stdSelect || !stdSelect.value) {
        showFieldError('modal-student-standard', 'error-student-standard', 'Standard is required.');
        isValid = false;
        if (!firstInvalidEl) firstInvalidEl = stdSelect;
    }

    // 3. Stream (Mandatory)
    const streamSelect = document.getElementById('modal-student-stream');
    if (!streamSelect || !streamSelect.value) {
        showFieldError('modal-student-stream', 'error-student-stream', 'Stream is required.');
        isValid = false;
        if (!firstInvalidEl) firstInvalidEl = streamSelect;
    }

    // 4. Division (Mandatory)
    const divSelect = document.getElementById('modal-student-division');
    if (!divSelect || !divSelect.value) {
        showFieldError('modal-student-division', 'error-student-division', 'Division is required.');
        isValid = false;
        if (!firstInvalidEl) firstInvalidEl = divSelect;
    }

    if (!isValid && firstInvalidEl) {
        firstInvalidEl.focus();
    }

    return isValid;
}

let studentSearchTimeout = null;
function handleStudentSearch() {
    clearTimeout(studentSearchTimeout);
    studentSearchTimeout = setTimeout(() => {
        loadStudents(1);
    }, 250);
}

function handleStudentFilterChange() {
    loadStudents(1);
}

function compareRollNumbers(a, b) {
    const rollA = (a.roll_number || '').toString().trim();
    const rollB = (b.roll_number || '').toString().trim();

    const matchA = rollA.match(/^([A-Za-z_-]*)(\d+)(.*)$/);
    const matchB = rollB.match(/^([A-Za-z_-]*)(\d+)(.*)$/);

    if (matchA && matchB) {
        const prefixA = matchA[1].toUpperCase();
        const prefixB = matchB[1].toUpperCase();
        if (prefixA !== prefixB) {
            return prefixA.localeCompare(prefixB);
        }
        const numA = parseInt(matchA[2], 10);
        const numB = parseInt(matchB[2], 10);
        if (numA !== numB) {
            return numA - numB;
        }
        return (matchA[3] || '').localeCompare(matchB[3] || '');
    }

    return rollA.localeCompare(rollB, undefined, { numeric: true, sensitivity: 'base' });
}

function sortStudentsBy(column) {
    if (state.students.sortBy === column) {
        if (state.students.sortOrder === 'asc') {
            state.students.sortOrder = 'desc';
        } else {
            // Revert back to default grouped view on 3rd click
            state.students.sortBy = null;
            state.students.sortOrder = 'asc';
        }
    } else {
        state.students.sortBy = column;
        state.students.sortOrder = 'asc';
    }
    updateSortIcons();
    renderStudentTable(state.students.allStudents || []);
}

function updateSortIcons() {
    const rollIcon = document.getElementById('sort-icon-roll');
    const stdIcon = document.getElementById('sort-icon-standard');
    const streamIcon = document.getElementById('sort-icon-stream');
    const divIcon = document.getElementById('sort-icon-division');
    if (rollIcon) {
        if (state.students.sortBy === 'roll') {
            rollIcon.className = state.students.sortOrder === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
            rollIcon.style.color = '#38BDF8';
        } else {
            rollIcon.className = 'fas fa-sort';
            rollIcon.style.color = '#94A3B8';
        }
    }
    if (stdIcon) {
        if (state.students.sortBy === 'standard') {
            stdIcon.className = state.students.sortOrder === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
            stdIcon.style.color = '#38BDF8';
        } else {
            stdIcon.className = 'fas fa-sort';
            stdIcon.style.color = '#94A3B8';
        }
    }
    if (streamIcon) {
        if (state.students.sortBy === 'stream') {
            streamIcon.className = state.students.sortOrder === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
            streamIcon.style.color = '#38BDF8';
        } else {
            streamIcon.className = 'fas fa-sort';
            streamIcon.style.color = '#94A3B8';
        }
    }
    if (divIcon) {
        if (state.students.sortBy === 'division') {
            divIcon.className = state.students.sortOrder === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
            divIcon.style.color = '#38BDF8';
        } else {
            divIcon.className = 'fas fa-sort';
            divIcon.style.color = '#94A3B8';
        }
    }
}

async function loadStudents(page = 1) {
    state.students.page = page;
    const search = document.getElementById('search-student')?.value.trim() || '';
    const standard = document.getElementById('filter-student-standard')?.value || '';
    const stream = document.getElementById('filter-student-stream')?.value || '';
    const division = document.getElementById('filter-student-division')?.value || '';
    const status = document.getElementById('filter-student-status')?.value || '';

    try {
        let query = `page=${page}&limit=${state.students.limit || 200}&status=${status}`;
        if (search) {
            // Search works across all students regardless of active standard / stream filter
            query += `&search=${encodeURIComponent(search)}`;
        } else {
            if (standard) query += `&standard=${encodeURIComponent(standard)}`;
            if (stream) query += `&stream=${encodeURIComponent(stream)}`;
            if (division) query += `&division=${encodeURIComponent(division)}`;
        }

        const res = await apiRequest(`/api/students?${query}`);
        if (!res.success) return;

        state.students.allStudents = res.data || [];
        const isUnfiltered = !search && !standard && !stream && !division && !status;
        if (isUnfiltered) {
            state.students.allUnfilteredStudents = res.data || [];
        }
        if (isUnfiltered || state.students.knownClasses.length === 0) {
            updateKnownClasses(state.students.allStudents, res.meta?.totalItems);
        }

        updateSortIcons();
        renderStudentTable(state.students.allStudents);
        renderPagination('student-pagination', res.meta, loadStudents);
    } catch (err) {
        showToast('Failed to load student records', 'error');
    }
}

function getStudentClassMeta(s) {
    const std = s.standard || ((s.semester === 12 || s.semester === 2) ? '12th' : '11th');
    const stream = s.stream || s.department_name || 'Science';
    const div = (s.division || 'A').toUpperCase();
    return {
        std,
        stream,
        div,
        key: `${std}|${stream}|${div}`,
        label: `${std} — ${stream} — ${div}`
    };
}

function updateKnownClasses(students, totalItems) {
    const standards = ['11th', '12th'];
    const streams = ['Science', 'Commerce', 'Arts'];
    const divisions = ['A', 'B', 'C', 'D', 'E'];
    const classes = [];

    standards.forEach(std => {
        streams.forEach(stream => {
            divisions.forEach(div => {
                const count = students.filter(s => {
                    const m = getStudentClassMeta(s);
                    return m.std.toLowerCase() === std.toLowerCase() &&
                           m.stream.toLowerCase() === stream.toLowerCase() &&
                           m.div === div;
                }).length;
                if (count > 0) {
                    classes.push({
                        std,
                        stream,
                        div,
                        key: `${std}|${stream}|${div}`,
                        shortLabel: `${std} ${stream} - ${div}`,
                        label: `${std} — ${stream} — ${div}`,
                        count
                    });
                }
            });
        });
    });

    state.students.knownClasses = classes;
    state.students.totalKnownCount = typeof totalItems === 'number' ? totalItems : students.length;
}

function renderClassQuickBar(visibleGroupKeys = []) {
    const quickbar = document.getElementById('student-class-quickbar');
    const chipsContainer = document.getElementById('student-class-chips');
    const actionsContainer = document.getElementById('student-class-actions');
    if (!quickbar || !chipsContainer) return;

    const classes = state.students.knownClasses || [];
    if (classes.length === 0) {
        quickbar.style.display = 'none';
        return;
    }

    quickbar.style.display = 'flex';
    const activeStd = document.getElementById('filter-student-standard')?.value || '';
    const activeStream = document.getElementById('filter-student-stream')?.value || '';
    const activeDiv = document.getElementById('filter-student-division')?.value || '';
    const isAllActive = !activeStd && !activeStream && !activeDiv;

    let chipsHtml = `
        <button type="button" class="class-chip ${isAllActive ? 'active' : ''}" onclick="selectQuickClass('', '', '')">
            All Classes
            <span class="class-chip-count">${state.students.totalKnownCount || 0}</span>
        </button>
    `;

    classes.forEach(c => {
        const isActive = activeStd === c.std && activeStream === c.stream && activeDiv === c.div;
        chipsHtml += `
            <button type="button" class="class-chip ${isActive ? 'active' : ''}" onclick="selectQuickClass('${c.std}', '${c.stream}', '${c.div}')">
                ${c.shortLabel}
                <span class="class-chip-count">${c.count}</span>
            </button>
        `;
    });

    chipsContainer.innerHTML = chipsHtml;

    if (actionsContainer) {
        actionsContainer.style.display = (!state.students.sortBy && visibleGroupKeys.length > 1) ? 'flex' : 'none';
    }
}

function selectQuickClass(std, stream, div) {
    const stdEl = document.getElementById('filter-student-standard');
    const streamEl = document.getElementById('filter-student-stream');
    const divEl = document.getElementById('filter-student-division');
    const searchEl = document.getElementById('search-student');

    if (searchEl) searchEl.value = '';

    const alreadyActive = std && stdEl?.value === std && streamEl?.value === stream && divEl?.value === div;
    if (alreadyActive || (!std && !stream && !div)) {
        if (stdEl) stdEl.value = '';
        if (streamEl) streamEl.value = '';
        if (divEl) divEl.value = '';
    } else {
        if (stdEl) stdEl.value = std;
        if (streamEl) streamEl.value = stream;
        if (divEl) divEl.value = div;
        state.students.collapsedGroups.delete(`${std}|${stream}|${div}`);
    }

    state.students.sortBy = null;
    loadStudents(1);
}

function toggleClassGroup(groupKey) {
    if (state.students.collapsedGroups.has(groupKey)) {
        state.students.collapsedGroups.delete(groupKey);
    } else {
        state.students.collapsedGroups.add(groupKey);
    }
    renderStudentTable(state.students.allStudents || []);
}

function toggleAllClassGroups(collapse) {
    const groups = state.students.visibleGroupKeys || [];
    if (collapse) {
        groups.forEach(k => state.students.collapsedGroups.add(k));
    } else {
        state.students.collapsedGroups.clear();
    }
    renderStudentTable(state.students.allStudents || []);
}

function renderStudentRow(s) {
    const hasRealEmail = s.email && !s.email.endsWith('@student.local');
    const contactText = hasRealEmail ? s.email : (s.phone ? 'Phone: ' + s.phone : 'No Contact Info');
    const bloodText = s.blood_group ? ` • Blood: ${s.blood_group}` : '';
    const std = s.standard || ((s.semester === 12 || s.semester === 2) ? '12th' : '11th');
    const strm = s.stream || s.department_name || 'Science';
    const div = s.division || 'A';

    return `
    <tr>
        <td><strong>${s.roll_number}</strong></td>
        <td>
            <div style="font-weight: 600;">${s.full_name}</div>
            <div style="font-size: 0.78rem; color: var(--text-muted);">${contactText}${bloodText}</div>
        </td>
        <td><span class="badge" style="background: #1E293B; border: 1px solid #334155; color: #E2E8F0;">${std}</span></td>
        <td><span class="badge" style="background: #1E293B; border: 1px solid #334155; color: #E2E8F0;">${strm}</span></td>
        <td><span class="badge" style="background: #1E293B; border: 1px solid #334155; color: #E2E8F0;">Div ${div}</span></td>
        <td><span class="badge badge-${s.status}">${s.status}</span></td>
        <td>
            ${s.document_path ? `<a href="${s.document_path}" target="_blank" class="btn btn-sm btn-secondary"><i class="fas fa-file-pdf"></i> Doc</a>` : '<span style="color: var(--text-dim);">None</span>'}
        </td>
        <td>
            <div style="display: flex; gap: 0.35rem; align-items: center;">
                <button class="btn btn-sm btn-secondary" onclick="downloadStudentExcel(${s.id})" title="Download Excel" aria-label="Download Excel">
                    <i class="fas fa-file-excel" style="color: #10B981;"></i>
                </button>
                <button class="btn btn-sm btn-secondary" onclick="downloadStudentPDF(${s.id})" title="Download PDF" aria-label="Download PDF">
                    <i class="fas fa-file-pdf" style="color: #EF4444;"></i>
                </button>
                <button class="btn btn-sm btn-secondary" onclick="openStudentModal(${s.id})"><i class="fas fa-edit"></i> Edit</button>
                <button class="btn btn-sm btn-danger" onclick="deleteStudent(${s.id}, '${s.full_name}')" data-role-required="super_admin"><i class="fas fa-trash"></i></button>
            </div>
        </td>
    </tr>
    `;
}

function renderStudentTable(students) {
    const tableBody = document.getElementById('student-table-body');
    if (!tableBody) return;

    if (!students || students.length === 0) {
        state.students.visibleGroupKeys = [];
        renderClassQuickBar([]);
        tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 2rem; color: var(--text-muted);">No students found matching your criteria.</td></tr>`;
        return;
    }

    // 1. Column Sort Active: Flat sorted list
    if (state.students.sortBy) {
        state.students.visibleGroupKeys = [];
        renderClassQuickBar([]);
        const sorted = [...students].sort((a, b) => {
            let cmp = 0;
            if (state.students.sortBy === 'roll') {
                cmp = compareRollNumbers(a, b);
            } else if (state.students.sortBy === 'standard') {
                const stdA = a.standard || ((a.semester === 12 || a.semester === 2) ? '12th' : '11th');
                const stdB = b.standard || ((b.semester === 12 || b.semester === 2) ? '12th' : '11th');
                cmp = stdA.localeCompare(stdB);
                if (cmp === 0) cmp = compareRollNumbers(a, b);
            } else if (state.students.sortBy === 'stream') {
                const strmA = a.stream || a.department_name || '';
                const strmB = b.stream || b.department_name || '';
                cmp = strmA.localeCompare(strmB);
                if (cmp === 0) cmp = compareRollNumbers(a, b);
            } else if (state.students.sortBy === 'division') {
                const divA = a.division || 'A';
                const divB = b.division || 'A';
                cmp = divA.localeCompare(divB);
                if (cmp === 0) cmp = compareRollNumbers(a, b);
            }
            return state.students.sortOrder === 'asc' ? cmp : -cmp;
        });

        tableBody.innerHTML = sorted.map(renderStudentRow).join('');
        return;
    }

    // 2. Default View: Grouped by Standard (11th, 12th), Stream (Science, Commerce, Arts), then Division (A, B, C, D)
    // Within each group, students naturally sorted by Roll Number (Prefix A-Z, then numeric value)
    const standards = ['11th', '12th'];
    const streams = ['Science', 'Commerce', 'Arts'];
    const divisions = ['A', 'B', 'C', 'D', 'E'];
    const groups = [];
    standards.forEach(std => {
        streams.forEach(stream => {
            divisions.forEach(div => {
                groups.push({
                    std,
                    stream,
                    div,
                    key: `${std}|${stream}|${div}`,
                    label: `${std} — ${stream} — ${div}`
                });
            });
        });
    });

    const currentStdFilter = document.getElementById('filter-student-standard')?.value || '';
    const currentStreamFilter = document.getElementById('filter-student-stream')?.value || '';
    const currentDivFilter = document.getElementById('filter-student-division')?.value || '';

    let html = '';
    let renderedCount = 0;
    const visibleGroupKeys = [];

    groups.forEach(g => {
        if (currentStdFilter && g.std !== currentStdFilter) return;
        if (currentStreamFilter && g.stream !== currentStreamFilter) return;
        if (currentDivFilter && g.div !== currentDivFilter) return;

        const groupStudents = students.filter(s => {
            const std = s.standard || ((s.semester === 12 || s.semester === 2) ? '12th' : '11th');
            const strm = s.stream || s.department_name || '';
            const div = (s.division || 'A').toUpperCase();
            return std.toLowerCase() === g.std.toLowerCase() &&
                   strm.toLowerCase() === g.stream.toLowerCase() &&
                   div === g.div;
        });

        // Natural numeric sort by roll number within group
        groupStudents.sort(compareRollNumbers);

        const isExactFilter = currentStdFilter && currentStreamFilter && currentDivFilter;
        if (groupStudents.length > 0 || isExactFilter) {
            visibleGroupKeys.push(g.key);
            const isCollapsed = !isExactFilter && state.students.collapsedGroups.has(g.key);
            const chevronIcon = isCollapsed ? 'fa-chevron-right' : 'fa-chevron-down';

            html += `
            <tr class="table-group-header" onclick="toggleClassGroup('${g.key}')" title="Click to ${isCollapsed ? 'expand' : 'collapse'} ${g.label}" style="background: rgba(30, 41, 59, 0.75);">
                <td colspan="8" style="padding: 0.65rem 1.25rem; font-weight: 700; color: #93C5FD; border-top: 1px solid #334155; border-bottom: 1px solid #334155;">
                    <div class="group-header-bar">
                        <div class="group-header-left">
                            <i class="fas ${chevronIcon} group-chevron"></i>
                            <i class="fas fa-layer-group" style="margin-right: 0.5rem; color: #60A5FA;"></i>
                            <span>${g.label}</span>
                            <span class="badge" style="background: #0F172A; border: 1px solid #334155; color: #94A3B8; font-size: 0.72rem; margin-left: 0.5rem; font-weight: 500;">
                                ${groupStudents.length} student${groupStudents.length === 1 ? '' : 's'}
                            </span>
                        </div>
                        ${groupStudents.length > 0 ? `
                        <div class="group-header-actions" onclick="event.stopPropagation();">
                            <button type="button" class="btn btn-sm class-export-btn" onclick="downloadClassExcel('${g.std}', '${g.stream}', '${g.div}')" title="Download ${g.label} Excel (without documents)" aria-label="Download ${g.label} Excel">
                                <i class="fas fa-file-excel" style="color: #4ADE80;"></i> Excel
                            </button>
                            <button type="button" class="btn btn-sm class-export-btn" onclick="downloadClassPDF('${g.std}', '${g.stream}', '${g.div}')" title="Download ${g.label} PDF (without documents)" aria-label="Download ${g.label} PDF">
                                <i class="fas fa-file-pdf" style="color: #F87171;"></i> PDF
                            </button>
                        </div>
                        ` : ''}
                    </div>
                </td>
            </tr>
            `;

            if (!isCollapsed) {
                html += `
                <tr class="table-group-columns">
                    <th>Roll Number</th>
                    <th>Student Info</th>
                    <th>Standard</th>
                    <th>Stream</th>
                    <th>Division</th>
                    <th>Status</th>
                    <th>Document</th>
                    <th>Actions</th>
                </tr>
                `;
                if (groupStudents.length > 0) {
                    html += groupStudents.map(renderStudentRow).join('');
                } else {
                    html += `<tr><td colspan="8" style="text-align: center; color: var(--text-dim); font-size: 0.85rem; padding: 1rem;">No students in this group.</td></tr>`;
                }
            }
            renderedCount += groupStudents.length;
        }
    });

    const otherStudents = students.filter(s => {
        const std = s.standard || ((s.semester === 12 || s.semester === 2) ? '12th' : '11th');
        const strm = s.stream || s.department_name || '';
        const div = (s.division || 'A').toUpperCase();
        return !groups.some(g => g.std.toLowerCase() === std.toLowerCase() && g.stream.toLowerCase() === strm.toLowerCase() && g.div === div);
    });

    // Natural numeric sort for other students as well
    otherStudents.sort(compareRollNumbers);

    if (otherStudents.length > 0) {
        const otherKey = 'OTHER';
        visibleGroupKeys.push(otherKey);
        const isCollapsed = state.students.collapsedGroups.has(otherKey);
        const chevronIcon = isCollapsed ? 'fa-chevron-right' : 'fa-chevron-down';

        html += `
        <tr class="table-group-header" onclick="toggleClassGroup('${otherKey}')" title="Click to ${isCollapsed ? 'expand' : 'collapse'} Other Students" style="background: rgba(30, 41, 59, 0.75);">
            <td colspan="8" style="padding: 0.65rem 1.25rem; font-weight: 700; color: #93C5FD; border-top: 1px solid #334155; border-bottom: 1px solid #334155;">
                <div class="group-header-bar">
                    <div class="group-header-left">
                        <i class="fas ${chevronIcon} group-chevron"></i>
                        <i class="fas fa-layer-group" style="margin-right: 0.5rem; color: #60A5FA;"></i>
                        <span>Other Students</span>
                        <span class="badge" style="background: #0F172A; border: 1px solid #334155; color: #94A3B8; font-size: 0.72rem; margin-left: 0.5rem; font-weight: 500;">
                            ${otherStudents.length} student${otherStudents.length === 1 ? '' : 's'}
                        </span>
                    </div>
                    <div class="group-header-actions" onclick="event.stopPropagation();">
                        <button type="button" class="btn btn-sm class-export-btn" onclick="downloadClassExcel('OTHER', '', '')" title="Download Other Students Excel (without documents)" aria-label="Download Other Students Excel">
                            <i class="fas fa-file-excel" style="color: #4ADE80;"></i> Excel
                        </button>
                        <button type="button" class="btn btn-sm class-export-btn" onclick="downloadClassPDF('OTHER', '', '')" title="Download Other Students PDF (without documents)" aria-label="Download Other Students PDF">
                            <i class="fas fa-file-pdf" style="color: #F87171;"></i> PDF
                        </button>
                    </div>
                </div>
            </td>
        </tr>
        `;
        if (!isCollapsed) {
            html += `
            <tr class="table-group-columns">
                <th>Roll Number</th>
                <th>Student Info</th>
                <th>Standard</th>
                <th>Stream</th>
                <th>Division</th>
                <th>Status</th>
                <th>Document</th>
                <th>Actions</th>
            </tr>
            `;
            html += otherStudents.map(renderStudentRow).join('');
        }
        renderedCount += otherStudents.length;
    }

    if (renderedCount === 0 && (!currentStdFilter || !currentStreamFilter || !currentDivFilter)) {
        html = `<tr><td colspan="8" style="text-align: center; padding: 2rem; color: var(--text-muted);">No students found matching your criteria.</td></tr>`;
    }

    state.students.visibleGroupKeys = visibleGroupKeys;
    renderClassQuickBar(visibleGroupKeys);
    tableBody.innerHTML = html;
}

function editStudent(id) {
    openStudentModal(id);
}

function openStudentModal(id = null) {
    document.getElementById('student-form').reset();
    document.getElementById('student-id').value = id || '';
    document.getElementById('modal-student-title').textContent = id ? 'Edit Student Record' : 'Add New Student';
    clearStudentValidationErrors();
    populateYearPicker();

    const rollInput = document.getElementById('modal-student-roll');
    if (rollInput) {
        rollInput.value = '';
        rollInput.dataset.autoPrefix = '';
        rollInput.dataset.originalRoll = '';
        rollInput.dataset.originalClass = '';
    }
    setRollPreviewLock(true);

    const bloodSelect = document.getElementById('modal-student-blood');
    if (bloodSelect) bloodSelect.value = '';

    const divSelect = document.getElementById('modal-student-division');
    if (divSelect) divSelect.value = '';

    const phoneInput = document.getElementById('modal-student-phone');
    if (phoneInput) {
        phoneInput.oninput = () => clearFieldError('modal-student-phone', 'error-student-phone');
    }

    if (id) {
        apiRequest(`/api/students/${id}`).then(res => {
            if (res.success) {
                const s = res.data;
                document.getElementById('modal-student-name').value = s.full_name || '';
                if (bloodSelect) bloodSelect.value = s.blood_group || '';
                const hasRealEmail = s.email && !s.email.endsWith('@student.local');
                document.getElementById('modal-student-email').value = hasRealEmail ? s.email : '';
                document.getElementById('modal-student-phone').value = s.phone || '';

                const stdVal = s.standard || ((s.semester === 12 || s.semester === 2) ? '12th' : '11th');
                document.getElementById('modal-student-standard').value = stdVal;
                handleStandardChange(true);

                let streamVal = s.stream || s.department_name;
                if (!streamVal && s.department_id && state.departments.length > 0) {
                    const d = state.departments.find(dept => dept.id === s.department_id);
                    if (d) streamVal = d.name;
                }
                if (streamVal) {
                    document.getElementById('modal-student-stream').value = streamVal;
                    handleStreamChange(true);
                }

                const divVal = s.division || 'A';
                if (divSelect) {
                    divSelect.value = divVal;
                }

                if (rollInput) {
                    const currentRoll = s.roll_number || '';
                    rollInput.value = currentRoll;
                    const expectedPrefix = buildStudentRollPrefix(stdVal, streamVal, divVal);
                    rollInput.dataset.autoPrefix = (expectedPrefix && currentRoll.toUpperCase().startsWith(expectedPrefix.toUpperCase())) ? expectedPrefix : '';
                    rollInput.dataset.originalRoll = currentRoll;
                    rollInput.dataset.originalClass = `${stdVal}|${streamVal || ''}|${divVal}`;
                }
                setRollPreviewLock(true);

                populateYearPicker(s.enrollment_year);
                document.getElementById('modal-student-status').value = s.status || 'active';
            }
        });
    } else if (!state.students.allUnfilteredStudents || state.students.allUnfilteredStudents.length === 0) {
        apiRequest(`/api/students?limit=200`).then(res => {
            if (res.success) {
                state.students.allUnfilteredStudents = res.data || [];
                updateAutoRollNumber();
            }
        }).catch(() => {});
    }

    openModal('modal-student');
}

async function saveStudent(e) {
    e.preventDefault();

    if (!validateStudentForm()) {
        return;
    }

    const id = document.getElementById('student-id').value;
    const form = document.getElementById('student-form');
    const formData = new FormData(form);

    const streamVal = document.getElementById('modal-student-stream').value;
    if (streamVal && state.departments.length > 0) {
        const deptObj = state.departments.find(d => d.name.toLowerCase() === streamVal.toLowerCase());
        if (deptObj) {
            formData.set('department_id', deptObj.id);
        }
    }

    try {
        const url = id ? `/api/students/${id}` : '/api/students';
        const method = id ? 'PUT' : 'POST';

        const res = await apiRequest(url, method, formData, true);
        if (res.success) {
            showToast(res.message, 'success');
            closeModal('modal-student');
            loadStudents(state.students.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteStudent(id, name) {
    if (!confirm(`Are you sure you want to delete student "${name}"?`)) return;
    try {
        const res = await apiRequest(`/api/students/${id}`, 'DELETE');
        if (res.success) {
            showToast('Student deleted successfully', 'success');
            loadStudents(state.students.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function formatStudentFileName(fullName, rollNumber, ext) {
    const cleanName = (fullName || 'Student').trim().replace(/\s+/g, '_').replace(/[/\\?%*:|"<>]/g, '');
    const cleanRoll = (rollNumber || 'Roll').trim().replace(/\s+/g, '_').replace(/[/\\?%*:|"<>]/g, '');
    return `${cleanName}_${cleanRoll}.${ext}`;
}

function getStudentDownloadData(s) {
    const hasRealEmail = s.email && !s.email.endsWith('@student.local');
    const std = s.standard || ((s.semester === 12 || s.semester === 2) ? '12th' : '11th');
    const strm = s.stream || s.department_name || 'Science';
    const div = s.division || 'A';
    const bloodGroup = s.blood_group || 'Not Provided';
    const phone = s.phone || 'Not Provided';
    const email = hasRealEmail ? s.email : 'Not Provided';
    const year = s.enrollment_year ? String(s.enrollment_year) : 'N/A';
    const status = (s.status || 'active').charAt(0).toUpperCase() + (s.status || 'active').slice(1);
    const date = s.created_at ? new Date(s.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A';
    const documentStatus = s.document_path ? 'Uploaded' : 'None';

    return {
        fullName: s.full_name || 'N/A',
        bloodGroup,
        rollNumber: s.roll_number || 'N/A',
        standard: std,
        stream: strm,
        division: div,
        phone,
        email,
        enrollmentYear: year,
        status,
        documentStatus,
        documentPath: s.document_path || null,
        date
    };
}

async function fetchStudentAttachmentForExport(rawUrl) {
    if (!rawUrl) return null;
    const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${window.location.origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
    const looksLikePdf = /\.pdf(\?.*)?$/i.test(fullUrl);
    if (looksLikePdf) {
        return { isImage: false, url: fullUrl };
    }

    let objectUrl = null;
    try {
        const res = await fetch(fullUrl, { mode: 'cors' });
        if (!res.ok) return { isImage: false, url: fullUrl };

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const blob = await res.blob();
        const blobType = (blob.type || contentType || '').toLowerCase();

        if (!blobType.startsWith('image/') && !/\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(fullUrl)) {
            return { isImage: false, url: fullUrl };
        }

        objectUrl = URL.createObjectURL(blob);
        const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = objectUrl;
        });

        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 300;
        canvas.height = img.naturalHeight || img.height || 300;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL('image/png');
        const base64 = dataUrl.split(',')[1];
        return {
            isImage: true,
            url: fullUrl,
            dataUrl,
            base64,
            width: canvas.width,
            height: canvas.height
        };
    } catch (err) {
        console.warn('Could not load attachment as image for export:', err);
        return { isImage: false, url: fullUrl };
    } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
}

async function getStudentForDownload(id) {
    let s = (state.students.allStudents || []).find(st => st.id === id);
    if (!s) {
        try {
            const res = await apiRequest(`/api/students/${id}`);
            if (res.success) s = res.data;
        } catch (err) {
            console.error('Failed to fetch student:', err);
        }
    }
    return s;
}

async function downloadStudentExcel(id) {
    const s = await getStudentForDownload(id);
    if (!s) {
        showToast('Student record not found.', 'error');
        return;
    }

    const d = getStudentDownloadData(s);
    const fileName = formatStudentFileName(d.fullName, d.rollNumber, 'xlsx');

    if (typeof ExcelJS !== 'undefined') {
        try {
            showToast('Preparing Excel with student details...', 'info');
            const attachment = d.documentPath ? await fetchStudentAttachmentForExport(d.documentPath) : null;

            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Student');
            worksheet.columns = [{ width: 24 }, { width: 44 }];

            const titleRow = worksheet.addRow(['SHRIMAN G. R. WARANGE JUNIOR COLLEGE']);
            worksheet.mergeCells('A1:B1');
            titleRow.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
            titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
            titleRow.height = 24;
            titleRow.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; });

            const subRow = worksheet.addRow(['STUDENT OFFICIAL RECORD']);
            worksheet.mergeCells('A2:B2');
            subRow.font = { bold: false, size: 10, color: { argb: 'FFCBD5E1' } };
            subRow.alignment = { horizontal: 'center', vertical: 'middle' };
            subRow.height = 18;
            subRow.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; });

            worksheet.addRow([]);

            const headerRow = worksheet.addRow(['Field', 'Details']);
            headerRow.font = { bold: true, size: 10, color: { argb: 'FF1E3A8A' } };
            headerRow.height = 20;
            headerRow.eachCell(c => {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
                c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
            });

            const detailRows = [
                ['Full Name', d.fullName],
                ['Blood Group', d.bloodGroup],
                ['Roll Number', d.rollNumber],
                ['Standard', d.standard],
                ['Stream', d.stream],
                ['Division', d.division],
                ['Phone Number', d.phone],
                ['Email Address', d.email],
                ['Enrollment Year', d.enrollmentYear],
                ['Status', d.status],
                ['Document Uploaded', d.documentStatus],
                ['Record Date', d.date]
            ];

            detailRows.forEach(([label, val]) => {
                const r = worksheet.addRow([label, val]);
                r.height = 19;
                r.getCell(1).font = { bold: true, size: 10, color: { argb: 'FF334155' } };
                r.getCell(2).font = { size: 10, color: { argb: 'FF0F172A' } };
                r.eachCell(c => {
                    c.border = { top: { style: 'thin', color: { argb: 'FFE2E8F0' } }, bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } }, left: { style: 'thin', color: { argb: 'FFE2E8F0' } }, right: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
                });
            });

            if (d.documentPath) {
                const linkRow = worksheet.addRow(['Attached File Link', { text: 'Open Uploaded Document / Photo', hyperlink: d.documentPath }]);
                linkRow.height = 20;
                linkRow.getCell(1).font = { bold: true, size: 10, color: { argb: 'FF334155' } };
                linkRow.getCell(2).font = { underline: true, size: 10, color: { argb: 'FF2563EB' } };
            }

            if (attachment && attachment.isImage) {
                worksheet.addRow([]);
                const photoTitleRow = worksheet.addRow(['Attached Student Photo / Document']);
                worksheet.mergeCells(`A${photoTitleRow.number}:B${photoTitleRow.number}`);
                photoTitleRow.font = { bold: true, size: 10, color: { argb: 'FF1E3A8A' } };

                const maxPx = 220;
                const scale = Math.min(maxPx / attachment.width, maxPx / attachment.height, 1);
                const drawW = Math.round(attachment.width * scale);
                const drawH = Math.round(attachment.height * scale);

                const imageId = workbook.addImage({
                    base64: attachment.base64,
                    extension: 'png'
                });
                const startRowZeroIdx = worksheet.rowCount;
                worksheet.addImage(imageId, {
                    tl: { col: 0.1, row: startRowZeroIdx + 0.1 },
                    ext: { width: drawW, height: drawH }
                });
            }

            const buffer = await workbook.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
            showToast(`Downloaded ${fileName}`, 'success');
            return;
        } catch (err) {
            console.warn('ExcelJS export error, falling back to SheetJS:', err);
        }
    }

    if (typeof XLSX === 'undefined') {
        showToast('Excel library not loaded. Please refresh.', 'error');
        return;
    }

    const rows = [
        ['SHRIMAN G. R. WARANGE JUNIOR COLLEGE'],
        ['STUDENT OFFICIAL RECORD'],
        [],
        ['Field', 'Details'],
        ['Full Name', d.fullName],
        ['Blood Group', d.bloodGroup],
        ['Roll Number', d.rollNumber],
        ['Standard', d.standard],
        ['Stream', d.stream],
        ['Division', d.division],
        ['Phone Number', d.phone],
        ['Email Address', d.email],
        ['Enrollment Year', d.enrollmentYear],
        ['Status', d.status],
        ['Document Uploaded', d.documentStatus],
        ...(d.documentPath ? [['Attached File URL', d.documentPath]] : []),
        ['Record Date', d.date]
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    worksheet['!cols'] = [{ wch: 22 }, { wch: 38 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Student');

    XLSX.writeFile(workbook, fileName);
    showToast(`Downloaded ${fileName}`, 'success');
}

async function downloadStudentPDF(id) {
    const s = await getStudentForDownload(id);
    if (!s) {
        showToast('Student record not found.', 'error');
        return;
    }

    const jsPDFClass = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!jsPDFClass) {
        showToast('PDF library not loaded. Please refresh.', 'error');
        return;
    }

    const d = getStudentDownloadData(s);
    const attachment = d.documentPath ? await fetchStudentAttachmentForExport(d.documentPath) : null;

    const doc = new jsPDFClass({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);

    // Top Header Block
    doc.setFillColor(30, 41, 59); // Slate-800
    doc.rect(margin, 16, contentWidth, 24, 'F');

    // College Name
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('SHRIMAN G. R. WARANGE JUNIOR COLLEGE', pageWidth / 2, 25, { align: 'center' });

    // College Subtitle
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text('Administrative Management System • Official Student Record', pageWidth / 2, 33, { align: 'center' });

    // Section Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 58, 138); // Dark blue
    doc.text('STUDENT PROFILE', margin, 49);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, pageWidth - margin, 49, { align: 'right' });

    // Divider Line
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.line(margin, 52, pageWidth - margin, 52);

    // Table rows
    const items = [
        ['Full Name', d.fullName],
        ['Blood Group', d.bloodGroup],
        ['Roll Number', d.rollNumber],
        ['Standard', d.standard],
        ['Stream', d.stream],
        ['Division', `Division ${d.division}`],
        ['Phone Number', d.phone],
        ['Email Address', d.email],
        ['Enrollment Year', d.enrollmentYear],
        ['Status', d.status],
        ['Document Uploaded', d.documentStatus],
        ['Admission Date', d.date]
    ];

    const startY = 58;
    const rowHeight = 9;
    const col1Width = 48;

    items.forEach((item, index) => {
        const y = startY + (index * rowHeight);

        // Alternating background
        if (index % 2 === 0) {
            doc.setFillColor(248, 250, 252);
            doc.rect(margin, y - 6, contentWidth, rowHeight, 'F');
        }

        // Bottom line
        doc.setDrawColor(241, 245, 249);
        doc.line(margin, y + 3, pageWidth - margin, y + 3);

        // Label
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(item[0], margin + 4, y);

        // Value
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        doc.text(String(item[1]), margin + col1Width + 4, y);
    });

    // Outer table border
    const tableHeight = items.length * rowHeight;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.rect(margin, startY - 6, contentWidth, tableHeight);

    let currentY = startY - 6 + tableHeight + 10;

    // Attached Photo / Document Section
    if (d.documentPath && attachment) {
        if (attachment.isImage && attachment.dataUrl) {
            const maxW = 75;
            const maxH = 60;
            const scale = Math.min(maxW / attachment.width, maxH / attachment.height);
            const drawW = attachment.width * scale;
            const drawH = attachment.height * scale;
            const cardHeight = drawH + 22;

            if (currentY + cardHeight + 16 > pageHeight) {
                doc.addPage();
                currentY = 20;
            }

            doc.setFillColor(248, 250, 252);
            doc.setDrawColor(203, 213, 225);
            doc.rect(margin, currentY, contentWidth, cardHeight, 'FD');

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(30, 58, 138);
            doc.text('ATTACHED STUDENT PHOTO / DOCUMENT', margin + 5, currentY + 7);

            const imgX = margin + 5;
            const imgY = currentY + 11;
            doc.addImage(attachment.dataUrl, 'PNG', imgX, imgY, drawW, drawH);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(37, 99, 235);
            doc.textWithLink('Open Original Attachment', imgX + drawW + 8, imgY + 8, { url: attachment.url });

            currentY += cardHeight + 10;
        } else {
            const cardHeight = 18;
            if (currentY + cardHeight + 16 > pageHeight) {
                doc.addPage();
                currentY = 20;
            }
            doc.setFillColor(248, 250, 252);
            doc.setDrawColor(203, 213, 225);
            doc.rect(margin, currentY, contentWidth, cardHeight, 'FD');

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(30, 58, 138);
            doc.text('ATTACHED DOCUMENT', margin + 5, currentY + 7);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(37, 99, 235);
            doc.textWithLink('Open Attached File', margin + 5, currentY + 13, { url: attachment.url });

            currentY += cardHeight + 10;
        }
    }

    // Footer
    const footerY = Math.min(currentY + 6, pageHeight - 12);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('This is a computer-generated document from Shriman G. R. Warange Junior College portal.', pageWidth / 2, footerY, { align: 'center' });

    const fileName = formatStudentFileName(d.fullName, d.rollNumber, 'pdf');
    doc.save(fileName);
    showToast(`Downloaded ${fileName}`, 'success');
}

function getClassStudentsForExport(std, stream, div) {
    const all = state.students.allStudents || [];
    const standards = ['11th', '12th'];
    const streams = ['Science', 'Commerce', 'Arts'];
    const divisions = ['A', 'B', 'C', 'D', 'E'];

    let matched = [];
    if (std === 'OTHER') {
        matched = all.filter(s => {
            const sStd = (s.standard || ((s.semester === 12 || s.semester === 2) ? '12th' : '11th')).toLowerCase();
            const sStrm = (s.stream || s.department_name || '').toLowerCase();
            const sDiv = (s.division || 'A').toUpperCase();
            return !(standards.some(x => x.toLowerCase() === sStd) &&
                     streams.some(x => x.toLowerCase() === sStrm) &&
                     divisions.includes(sDiv));
        });
    } else {
        matched = all.filter(s => {
            const sStd = s.standard || ((s.semester === 12 || s.semester === 2) ? '12th' : '11th');
            const sStrm = s.stream || s.department_name || '';
            const sDiv = (s.division || 'A').toUpperCase();
            return sStd.toLowerCase() === std.toLowerCase() &&
                   sStrm.toLowerCase() === stream.toLowerCase() &&
                   sDiv === div.toUpperCase();
        });
    }

    matched.sort(compareRollNumbers);
    return matched;
}

function formatClassFileName(std, stream, div, ext) {
    if (std === 'OTHER') return `Other_Students.${ext}`;
    const clean = val => String(val || '').trim().replace(/\s+/g, '_').replace(/[/\\?%*:|"<>]/g, '');
    return `${clean(std)}_${clean(stream)}_Div_${clean(div)}_Students.${ext}`;
}

async function downloadClassExcel(std, stream, div) {
    const list = getClassStudentsForExport(std, stream, div);
    if (list.length === 0) {
        showToast('No students found in this class to export.', 'warning');
        return;
    }

    const classLabel = std === 'OTHER' ? 'Other Students' : `${std} — ${stream} — Div ${div}`;
    const fileName = formatClassFileName(std, stream, div, 'xlsx');
    const headers = ['Sr. No.', 'Roll Number', 'Student Name', 'Standard', 'Stream', 'Division', 'Blood Group', 'Phone Number', 'Email Address', 'Status'];

    const rowsData = list.map((s, idx) => {
        const d = getStudentDownloadData(s);
        return [
            idx + 1,
            d.rollNumber,
            d.fullName,
            d.standard,
            d.stream,
            d.division,
            d.bloodGroup,
            d.phone,
            d.email,
            d.status
        ];
    });

    if (typeof ExcelJS !== 'undefined') {
        try {
            showToast(`Preparing Excel for ${classLabel}...`, 'info');
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Class Students');
            worksheet.columns = [
                { width: 9 },
                { width: 16 },
                { width: 26 },
                { width: 11 },
                { width: 14 },
                { width: 10 },
                { width: 14 },
                { width: 16 },
                { width: 28 },
                { width: 12 }
            ];

            const titleRow = worksheet.addRow(['SHRIMAN G. R. WARANGE JUNIOR COLLEGE']);
            worksheet.mergeCells('A1:J1');
            titleRow.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
            titleRow.alignment = { horizontal: 'center', vertical: 'middle' };
            titleRow.height = 24;
            titleRow.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; });

            const subRow = worksheet.addRow([`CLASS STUDENT ROSTER: ${classLabel.toUpperCase()}  |  TOTAL STUDENTS: ${list.length}`]);
            worksheet.mergeCells('A2:J2');
            subRow.font = { bold: false, size: 10, color: { argb: 'FFCBD5E1' } };
            subRow.alignment = { horizontal: 'center', vertical: 'middle' };
            subRow.height = 19;
            subRow.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; });

            worksheet.addRow([]);

            const headerRow = worksheet.addRow(headers);
            headerRow.font = { bold: true, size: 10, color: { argb: 'FF1E3A8A' } };
            headerRow.height = 21;
            headerRow.eachCell(c => {
                c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
                c.alignment = { vertical: 'middle', horizontal: 'left' };
                c.border = { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } };
            });

            rowsData.forEach((rowVals, i) => {
                const r = worksheet.addRow(rowVals);
                r.height = 19;
                const rowBg = i % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
                r.eachCell((c, colNum) => {
                    c.font = { size: 10, bold: colNum === 2 || colNum === 3, color: { argb: 'FF0F172A' } };
                    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
                    c.alignment = { vertical: 'middle', horizontal: colNum === 1 ? 'center' : 'left' };
                    c.border = {
                        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
                        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
                    };
                });
            });

            const buffer = await workbook.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
            showToast(`Downloaded ${fileName}`, 'success');
            return;
        } catch (err) {
            console.warn('ExcelJS class export error, falling back to SheetJS:', err);
        }
    }

    if (typeof XLSX === 'undefined') {
        showToast('Excel library not loaded. Please refresh.', 'error');
        return;
    }

    const aoa = [
        ['SHRIMAN G. R. WARANGE JUNIOR COLLEGE'],
        [`CLASS STUDENT ROSTER: ${classLabel.toUpperCase()} | TOTAL STUDENTS: ${list.length}`],
        [],
        headers,
        ...rowsData
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    worksheet['!cols'] = [{ wch: 8 }, { wch: 15 }, { wch: 24 }, { wch: 10 }, { wch: 13 }, { wch: 10 }, { wch: 13 }, { wch: 15 }, { wch: 26 }, { wch: 11 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Class Students');
    XLSX.writeFile(workbook, fileName);
    showToast(`Downloaded ${fileName}`, 'success');
}

async function downloadClassPDF(std, stream, div) {
    const list = getClassStudentsForExport(std, stream, div);
    if (list.length === 0) {
        showToast('No students found in this class to export.', 'warning');
        return;
    }

    const jsPDFClass = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!jsPDFClass) {
        showToast('PDF library not loaded. Please refresh.', 'error');
        return;
    }

    const classLabel = std === 'OTHER' ? 'Other Students' : `${std} — ${stream} — Div ${div}`;
    const doc = new jsPDFClass({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 12;
    const contentWidth = pageWidth - (margin * 2); // 273mm

    const cols = [
        { label: '#', width: 10 },
        { label: 'Roll No.', width: 26 },
        { label: 'Student Name', width: 52 },
        { label: 'Std', width: 16 },
        { label: 'Stream', width: 24 },
        { label: 'Div', width: 14 },
        { label: 'Blood Group', width: 18 },
        { label: 'Phone Number', width: 33 },
        { label: 'Email Address', width: 60 },
        { label: 'Status', width: 20 }
    ];

    const drawHeader = (startY) => {
        doc.setFillColor(30, 41, 59);
        doc.rect(margin, startY, contentWidth, 18, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text('SHRIMAN G. R. WARANGE JUNIOR COLLEGE', pageWidth / 2, startY + 7, { align: 'center' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(203, 213, 225);
        doc.text(
            `Class Roster: ${classLabel}   •   Total Students: ${list.length}   •   Generated: ${new Date().toLocaleDateString('en-IN')}`,
            pageWidth / 2,
            startY + 13.5,
            { align: 'center' }
        );

        const colBarY = startY + 21;
        doc.setFillColor(226, 232, 240);
        doc.setDrawColor(203, 213, 225);
        doc.rect(margin, colBarY, contentWidth, 8, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(30, 58, 138);

        let x = margin;
        cols.forEach(c => {
            doc.text(c.label, x + 2, colBarY + 5.3);
            x += c.width;
        });

        return colBarY + 8;
    };

    const rowHeight = 7.5;
    let y = drawHeader(12);

    list.forEach((s, idx) => {
        if (y + rowHeight > pageHeight - 14) {
            doc.addPage();
            y = drawHeader(12);
        }

        const d = getStudentDownloadData(s);
        const vals = [
            String(idx + 1),
            d.rollNumber,
            d.fullName,
            d.standard,
            d.stream,
            d.division,
            d.bloodGroup,
            d.phone,
            d.email,
            d.status
        ];

        if (idx % 2 === 1) {
            doc.setFillColor(248, 250, 252);
            doc.rect(margin, y, contentWidth, rowHeight, 'F');
        }
        doc.setDrawColor(226, 232, 240);
        doc.line(margin, y + rowHeight, margin + contentWidth, y + rowHeight);

        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);

        let x = margin;
        cols.forEach((c, colIdx) => {
            doc.setFont('helvetica', colIdx === 1 || colIdx === 2 ? 'bold' : 'normal');
            const rawText = String(vals[colIdx] || '');
            const clipped = doc.splitTextToSize(rawText, c.width - 3)[0] || '';
            doc.text(clipped, x + 2, y + 5.1);
            x += c.width;
        });

        y += rowHeight;
    });

    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text(
            `Shriman G. R. Warange Junior College • ${classLabel} • Page ${p} of ${totalPages}`,
            pageWidth / 2,
            pageHeight - 6,
            { align: 'center' }
        );
    }

    const fileName = formatClassFileName(std, stream, div, 'pdf');
    doc.save(fileName);
    showToast(`Downloaded ${fileName}`, 'success');
}

/* ================= 3. FACULTY ================= */
async function loadFaculty(page = 1) {
    state.faculty.page = page;
    const search = document.getElementById('search-faculty')?.value || '';
    const dept = document.getElementById('filter-faculty-dept')?.value || '';

    try {
        const query = `page=${page}&limit=${state.faculty.limit}&search=${encodeURIComponent(search)}&department_id=${dept}`;
        const res = await apiRequest(`/api/faculty?${query}`);
        if (!res.success) return;

        const tableBody = document.getElementById('faculty-table-body');
        tableBody.innerHTML = res.data.map(f => `
            <tr>
                <td>
                    <div style="display: flex; align-items: center; gap: 0.75rem;">
                        ${f.photo_path ? `<img src="${f.photo_path}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover;">` : `<div style="width: 36px; height: 36px; border-radius: 50%; background: var(--primary); display: flex; align-items: center; justify-content: center; font-weight: 700;">${f.full_name.charAt(0)}</div>`}
                        <div>
                            <div style="font-weight: 600;">${f.full_name}</div>
                            <div style="font-size: 0.78rem; color: var(--text-muted);">${f.faculty_id_num}</div>
                        </div>
                    </div>
                </td>
                <td>${f.designation}</td>
                <td>${f.department_name || 'Unassigned'}</td>
                <td>${f.email}</td>
                <td><span class="badge badge-${f.status}">${f.status}</span></td>
                <td>
                    <div style="display: flex; gap: 0.35rem;">
                        <button class="btn btn-sm btn-secondary" onclick="editFaculty(${f.id})"><i class="fas fa-edit"></i></button>
                        <button class="btn btn-sm btn-danger" onclick="deleteFaculty(${f.id}, '${f.full_name}')" data-role-required="super_admin"><i class="fas fa-trash"></i></button>
                    </div>
                </td>
            </tr>
        `).join('');

        renderPagination('faculty-pagination', res.meta, loadFaculty);
    } catch (err) {
        showToast('Failed to load faculty list', 'error');
    }
}

function openFacultyModal(id = null) {
    document.getElementById('faculty-form').reset();
    document.getElementById('faculty-id').value = id || '';
    document.getElementById('modal-faculty-title').textContent = id ? 'Edit Faculty Record' : 'Add New Faculty Member';

    if (id) {
        apiRequest(`/api/faculty/${id}`).then(res => {
            if (res.success) {
                const f = res.data;
                document.getElementById('modal-faculty-num').value = f.faculty_id_num;
                document.getElementById('modal-faculty-name').value = f.full_name;
                document.getElementById('modal-faculty-email').value = f.email;
                document.getElementById('modal-faculty-phone').value = f.phone || '';
                document.getElementById('modal-faculty-dept').value = f.department_id || '';
                document.getElementById('modal-faculty-desig').value = f.designation;
                document.getElementById('modal-faculty-qual').value = f.qualification || '';
                document.getElementById('modal-faculty-status').value = f.status;
            }
        });
    }

    openModal('modal-faculty');
}

async function saveFaculty(e) {
    e.preventDefault();
    const id = document.getElementById('faculty-id').value;
    const formData = new FormData(document.getElementById('faculty-form'));

    try {
        const url = id ? `/api/faculty/${id}` : '/api/faculty';
        const method = id ? 'PUT' : 'POST';

        const res = await apiRequest(url, method, formData, true);
        if (res.success) {
            showToast(res.message, 'success');
            closeModal('modal-faculty');
            loadFaculty(state.faculty.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteFaculty(id, name) {
    if (!confirm(`Are you sure you want to delete faculty member "${name}"?`)) return;
    try {
        const res = await apiRequest(`/api/faculty/${id}`, 'DELETE');
        if (res.success) {
            showToast('Faculty deleted successfully', 'success');
            loadFaculty(state.faculty.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/* ================= 4. COURSES ================= */
async function loadCourses(page = 1) {
    state.courses.page = page;
    const search = document.getElementById('search-course')?.value || '';
    const dept = document.getElementById('filter-course-dept')?.value || '';

    try {
        const query = `page=${page}&limit=${state.courses.limit}&search=${encodeURIComponent(search)}&department_id=${dept}`;
        const res = await apiRequest(`/api/courses?${query}`);
        if (!res.success) return;

        const tableBody = document.getElementById('course-table-body');
        tableBody.innerHTML = res.data.map(c => `
            <tr>
                <td><strong>${c.course_code}</strong></td>
                <td>
                    <div style="font-weight: 600;">${c.title}</div>
                    <div style="font-size: 0.78rem; color: var(--text-muted);">${c.description || ''}</div>
                </td>
                <td>${c.department_name || 'N/A'}</td>
                <td>${c.credits} Credits</td>
                <td>Sem ${c.semester}</td>
                <td>${c.faculty_name || 'Unassigned'}</td>
                <td>
                    <div style="display: flex; gap: 0.35rem;">
                        <button class="btn btn-sm btn-secondary" onclick="editCourse(${c.id})"><i class="fas fa-edit"></i></button>
                        <button class="btn btn-sm btn-danger" onclick="deleteCourse(${c.id}, '${c.course_code}')" data-role-required="super_admin"><i class="fas fa-trash"></i></button>
                    </div>
                </td>
            </tr>
        `).join('');

        renderPagination('course-pagination', res.meta, loadCourses);
    } catch (err) {
        showToast('Failed to load course list', 'error');
    }
}

function openCourseModal(id = null) {
    document.getElementById('course-form').reset();
    document.getElementById('course-id').value = id || '';
    document.getElementById('modal-course-title').textContent = id ? 'Edit Course' : 'Add New Course';

    if (id) {
        apiRequest(`/api/courses/${id}`).then(res => {
            if (res.success) {
                const c = res.data;
                document.getElementById('modal-course-code').value = c.course_code;
                document.getElementById('modal-course-name').value = c.title;
                document.getElementById('modal-course-dept').value = c.department_id;
                document.getElementById('modal-course-credits').value = c.credits;
                document.getElementById('modal-course-sem').value = c.semester;
                document.getElementById('modal-course-desc').value = c.description || '';
            }
        });
    }

    openModal('modal-course');
}

async function saveCourse(e) {
    e.preventDefault();
    const id = document.getElementById('course-id').value;
    const body = {
        course_code: document.getElementById('modal-course-code').value.trim(),
        title: document.getElementById('modal-course-name').value.trim(),
        department_id: document.getElementById('modal-course-dept').value,
        credits: document.getElementById('modal-course-credits').value,
        semester: document.getElementById('modal-course-sem').value,
        description: document.getElementById('modal-course-desc').value.trim()
    };

    try {
        const url = id ? `/api/courses/${id}` : '/api/courses';
        const method = id ? 'PUT' : 'POST';

        const res = await apiRequest(url, method, body);
        if (res.success) {
            showToast(res.message, 'success');
            closeModal('modal-course');
            loadCourses(state.courses.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteCourse(id, code) {
    if (!confirm(`Are you sure you want to delete course "${code}"?`)) return;
    try {
        const res = await apiRequest(`/api/courses/${id}`, 'DELETE');
        if (res.success) {
            showToast('Course deleted successfully', 'success');
            loadCourses(state.courses.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/* ================= 5. NOTICES ================= */
async function loadNotices(page = 1) {
    state.notices.page = page;
    const search = document.getElementById('search-notice')?.value || '';
    const category = document.getElementById('filter-notice-category')?.value || '';

    try {
        const query = `page=${page}&limit=${state.notices.limit}&search=${encodeURIComponent(search)}&category=${category}`;
        const res = await apiRequest(`/api/notices?${query}`);
        if (!res.success) return;

        const tableBody = document.getElementById('notice-table-body');
        tableBody.innerHTML = res.data.map(n => `
            <tr>
                <td>
                    <div style="font-weight: 600;">${n.title}</div>
                    <div style="font-size: 0.78rem; color: var(--text-muted);">${new Date(n.publish_date).toLocaleDateString()}</div>
                </td>
                <td><span class="badge badge-active">${n.category}</span></td>
                <td><span class="badge badge-${n.priority === 'urgent' ? 'rejected' : 'pending'}">${n.priority}</span></td>
                <td>${n.target_audience}</td>
                <td>
                    ${n.attachment_path ? `<a href="${n.attachment_path}" target="_blank" class="btn btn-sm btn-secondary"><i class="fas fa-paperclip"></i> View</a>` : '<span style="color: var(--text-dim);">None</span>'}
                </td>
                <td>
                    <div style="display: flex; gap: 0.35rem;">
                        <button class="btn btn-sm btn-secondary" onclick="editNotice(${n.id})"><i class="fas fa-edit"></i></button>
                        <button class="btn btn-sm btn-danger" onclick="deleteNotice(${n.id}, '${n.title}')" data-role-required="super_admin"><i class="fas fa-trash"></i></button>
                    </div>
                </td>
            </tr>
        `).join('');

        renderPagination('notice-pagination', res.meta, loadNotices);
    } catch (err) {
        showToast('Failed to load notices', 'error');
    }
}

function openNoticeModal(id = null) {
    document.getElementById('notice-form').reset();
    document.getElementById('notice-id').value = id || '';

    if (id) {
        apiRequest(`/api/notices/${id}`).then(res => {
            if (res.success) {
                const n = res.data;
                document.getElementById('modal-notice-title').value = n.title;
                document.getElementById('modal-notice-cat').value = n.category;
                document.getElementById('modal-notice-target').value = n.target_audience;
                document.getElementById('modal-notice-priority').value = n.priority;
                document.getElementById('modal-notice-content').value = n.content;
            }
        });
    }

    openModal('modal-notice');
}

async function saveNotice(e) {
    e.preventDefault();
    const id = document.getElementById('notice-id').value;
    const formData = new FormData(document.getElementById('notice-form'));

    try {
        const url = id ? `/api/notices/${id}` : '/api/notices';
        const method = id ? 'PUT' : 'POST';

        const res = await apiRequest(url, method, formData, true);
        if (res.success) {
            showToast(res.message, 'success');
            closeModal('modal-notice');
            loadNotices(state.notices.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteNotice(id, title) {
    if (!confirm(`Are you sure you want to delete notice "${title}"?`)) return;
    try {
        const res = await apiRequest(`/api/notices/${id}`, 'DELETE');
        if (res.success) {
            showToast('Notice deleted successfully', 'success');
            loadNotices(state.notices.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/* ================= 6. ADMISSIONS / APPLICATIONS ================= */
async function loadApplications(page = 1) {
    state.applications.page = page;
    const search = document.getElementById('search-app')?.value || '';
    const status = document.getElementById('filter-app-status')?.value || '';

    try {
        const query = `page=${page}&limit=${state.applications.limit}&search=${encodeURIComponent(search)}&status=${status}`;
        const res = await apiRequest(`/api/applications?${query}`);
        if (!res.success) return;

        const tableBody = document.getElementById('app-table-body');
        tableBody.innerHTML = res.data.map(a => `
            <tr>
                <td><strong>${a.application_no}</strong></td>
                <td>
                    <div style="font-weight: 600;">${a.applicant_name}</div>
                    <div style="font-size: 0.78rem; color: var(--text-muted);">${a.email} | ${a.phone}</div>
                </td>
                <td>${a.department_name || 'N/A'}</td>
                <td><strong>${a.previous_marks_percentage ? a.previous_marks_percentage + '%' : 'N/A'}</strong></td>
                <td><span class="badge badge-${a.status}">${a.status}</span></td>
                <td>
                    ${a.document_path ? `<a href="${a.document_path}" target="_blank" class="btn btn-sm btn-secondary"><i class="fas fa-file-pdf"></i> Certificate</a>` : 'None'}
                </td>
                <td>
                    <button class="btn btn-sm btn-primary" onclick="reviewApplication(${a.id}, '${a.application_no}', '${a.applicant_name}', '${a.status}')">Review</button>
                </td>
            </tr>
        `).join('');

        renderPagination('app-pagination', res.meta, loadApplications);
    } catch (err) {
        showToast('Failed to load applications', 'error');
    }
}

function reviewApplication(id, appNo, name, currentStatus) {
    document.getElementById('review-app-id').value = id;
    document.getElementById('modal-review-app-no').textContent = `${appNo} (${name})`;
    document.getElementById('modal-review-status').value = currentStatus === 'pending' ? 'approved' : currentStatus;
    document.getElementById('modal-review-notes').value = '';
    openModal('modal-review');
}

async function saveApplicationReview(e) {
    e.preventDefault();
    const id = document.getElementById('review-app-id').value;
    const body = {
        status: document.getElementById('modal-review-status').value,
        reviewer_notes: document.getElementById('modal-review-notes').value.trim()
    };

    try {
        const res = await apiRequest(`/api/applications/${id}/status`, 'PATCH', body);
        if (res.success) {
            showToast(res.message, 'success');
            closeModal('modal-review');
            loadApplications(state.applications.page);
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/* ================= 7. AUDIT LOGS ================= */
async function loadLogs(page = 1) {
    state.logs.page = page;
    const search = document.getElementById('search-log')?.value || '';

    try {
        const query = `page=${page}&limit=${state.logs.limit}&search=${encodeURIComponent(search)}`;
        const res = await apiRequest(`/api/logs?${query}`);
        if (!res.success) return;

        const tableBody = document.getElementById('log-table-body');
        tableBody.innerHTML = res.data.map(l => `
            <tr>
                <td><strong>#${l.id}</strong></td>
                <td><span style="font-weight: 600; color: var(--secondary);">${l.admin_username}</span></td>
                <td><span class="badge badge-active">${l.action}</span></td>
                <td>${l.entity_type}</td>
                <td><div style="max-width: 250px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${l.details || ''}</div></td>
                <td><code>${l.ip_address}</code></td>
                <td>${new Date(l.created_at).toLocaleString()}</td>
            </tr>
        `).join('');

        renderPagination('log-pagination', res.meta, loadLogs);
    } catch (err) {
        showToast('Failed to load audit logs', 'error');
    }
}

function exportLogsCSV() {
    window.open('/api/logs/export', '_blank');
}

/* ================= 8. ADMIN USER MANAGEMENT ================= */
async function loadAdmins() {
    try {
        const res = await apiRequest('/api/admins');
        if (!res.success) return;

        state.adminsList = res.data || [];
        const tableBody = document.getElementById('admin-table-body');
        tableBody.innerHTML = state.adminsList.map(a => {
            const isSelf = currentAdminUser && a.id === currentAdminUser.id;
            return `
            <tr>
                <td>
                    <div style="font-weight: 600;">${a.full_name}</div>
                    <div style="font-size: 0.78rem; color: var(--text-muted);">${a.email}</div>
                </td>
                <td><code>${a.username}</code></td>
                <td><span class="role-${a.role}" style="padding: 0.2rem 0.5rem; border-radius: 6px; font-size: 0.75rem; font-weight: 700;">${a.role}</span></td>
                <td><span class="badge badge-${a.status}">${a.status}</span></td>
                <td>${a.two_factor_enabled ? '<span style="color: var(--success);"><i class="fas fa-check-circle"></i> Active</span>' : '<span style="color: var(--text-dim);">Disabled</span>'}</td>
                <td>${a.last_login ? new Date(a.last_login).toLocaleString() : 'Never'}</td>
                <td>
                    <div style="display: flex; gap: 0.35rem; align-items: center;">
                        <button class="btn btn-sm btn-secondary" onclick="openAdminModal(${a.id})" title="Edit Admin Account">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="btn btn-sm ${a.status === 'active' ? 'btn-danger' : 'btn-success'}" onclick="toggleAdminStatus(${a.id}, '${a.status === 'active' ? 'disabled' : 'active'}')" ${isSelf ? 'disabled style="opacity:0.45; cursor:not-allowed;" title="Cannot disable your own account"' : ''}>
                            ${a.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                        <button class="btn btn-sm btn-danger" onclick="deleteAdminUser(${a.id})" ${isSelf ? 'disabled style="opacity:0.45; cursor:not-allowed;" title="Cannot delete your own account"' : 'title="Delete Admin Account"'} aria-label="Delete Admin">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
            `;
        }).join('');
    } catch (err) {
        showToast('Failed to load admin list', 'error');
    }
}

function openAdminModal(id = null) {
    const form = document.getElementById('admin-user-form');
    form.reset();

    const idInput = document.getElementById('admin-user-id');
    const titleEl = document.getElementById('modal-admin-title');
    const passInput = document.getElementById('modal-admin-pass');
    const passLabel = document.getElementById('modal-admin-pass-label');
    const passHint = document.getElementById('modal-admin-pass-hint');
    const submitBtn = document.getElementById('modal-admin-submit-btn');

    if (id) {
        const admin = (state.adminsList || []).find(a => a.id === id);
        if (!admin) return;

        idInput.value = admin.id;
        document.getElementById('modal-admin-uname').value = admin.username || '';
        document.getElementById('modal-admin-fname').value = admin.full_name || '';
        document.getElementById('modal-admin-email').value = admin.email || '';
        document.getElementById('modal-admin-role').value = admin.role || 'staff_admin';

        titleEl.textContent = 'Edit Admin Account';
        passInput.required = false;
        passInput.value = '';
        passLabel.textContent = 'New Password (Optional)';
        passHint.style.display = 'block';
        submitBtn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
    } else {
        idInput.value = '';
        titleEl.textContent = 'Create New Admin Account';
        passInput.required = true;
        passLabel.textContent = 'Password *';
        passHint.style.display = 'none';
        submitBtn.innerHTML = '<i class="fas fa-user-plus"></i> Create Admin';
    }

    openModal('modal-admin-user');
}

async function saveAdminUser(e) {
    e.preventDefault();
    const id = document.getElementById('admin-user-id').value;
    const password = document.getElementById('modal-admin-pass').value;
    const body = {
        username: document.getElementById('modal-admin-uname').value.trim(),
        full_name: document.getElementById('modal-admin-fname').value.trim(),
        email: document.getElementById('modal-admin-email').value.trim(),
        role: document.getElementById('modal-admin-role').value
    };

    if (!id || password) {
        body.password = password;
    }

    try {
        const url = id ? `/api/admins/${id}` : '/api/admins';
        const method = id ? 'PUT' : 'POST';
        const res = await apiRequest(url, method, body);
        if (res.success) {
            showToast(res.message, 'success');
            closeModal('modal-admin-user');
            await loadAdmins();
            if (id && currentAdminUser && parseInt(id, 10) === currentAdminUser.id) {
                const meRes = await apiRequest('/api/auth/me');
                if (meRes.success && meRes.data?.user) {
                    currentAdminUser = meRes.data.user;
                    updateUserUI(currentAdminUser);
                }
            }
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function toggleAdminStatus(id, newStatus) {
    try {
        const res = await apiRequest(`/api/admins/${id}/status`, 'PATCH', { status: newStatus });
        if (res.success) {
            showToast(res.message, 'success');
            loadAdmins();
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

async function deleteAdminUser(id) {
    const admin = (state.adminsList || []).find(a => a.id === id);
    const label = admin ? `${admin.full_name} (${admin.username})` : `Admin #${id}`;
    if (!confirm(`Are you sure you want to permanently delete admin account "${label}"?`)) return;

    try {
        const res = await apiRequest(`/api/admins/${id}`, 'DELETE');
        if (res.success) {
            showToast(res.message, 'success');
            loadAdmins();
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/* ================= 2FA SETUP MODAL ================= */
async function open2FASetupModal() {
    try {
        const res = await apiRequest('/api/auth/2fa/setup', 'POST');
        if (res.success) {
            document.getElementById('qr-code-img').src = res.data.qrCodeUrl;
            document.getElementById('2fa-secret-text').textContent = res.data.secret;
            openModal('modal-2fa-setup');
        }
    } catch (err) {
        showToast('Failed to generate 2FA secret', 'error');
    }
}

async function confirm2FAEnable() {
    const totpCode = document.getElementById('2fa-code-input').value.trim();
    try {
        const res = await apiRequest('/api/auth/2fa/verify', 'POST', { totpCode });
        if (res.success) {
            showToast('Two-Factor Authentication enabled successfully!', 'success');
            closeModal('modal-2fa-setup');
            checkSession();
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}

/* ================= UI UTILITIES ================= */
function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('active');
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('active');
}

function renderPagination(containerId, meta, callback) {
    const el = document.getElementById(containerId);
    if (!el || !meta) return;

    const { page, totalPages, totalItems } = meta;

    el.innerHTML = `
        <div class="pagination-info">Showing page ${page} of ${totalPages} (${totalItems} total records)</div>
        <div class="pagination-controls">
            <button class="btn btn-sm btn-secondary" ${page <= 1 ? 'disabled' : ''} onclick="${callback.name}(${page - 1})"><i class="fas fa-chevron-left"></i> Prev</button>
            <button class="btn btn-sm btn-secondary" ${page >= totalPages ? 'disabled' : ''} onclick="${callback.name}(${page + 1})">Next <i class="fas fa-chevron-right"></i></button>
        </div>
    `;
}

/* ================= 9. CMS WEBSITE CONTENT & IMAGES ================= */
const CMS_DEFAULTS = {
    hero_motto: 'KNOWLEDGE • DISCIPLINE • CHARACTER',
    hero_title: 'Shriman G. R. Warange Junior College',
    hero_subtitle: 'Providing quality higher secondary education in Malkapur. We are committed to fostering academic excellence, moral values, and preparing students for competitive examinations and university studies across Science, Commerce, and Arts.',
    admission_session: '2026-27',
    notice_banner_text: 'Admissions for Class XI (Science, Commerce & Arts) for the Academic Session 2026-27 are now open. Collect prospectus from the college office.',
    stat_years: '25+ Years',
    stat_pass_rate: '98.4%',
    stat_students: '1,200+',
    contact_phone: '+91 02329 222100',
    contact_email: 'info@warangecollege.edu.in',
    contact_address: 'Shriman G. R. Warange Junior College, Malkapur, Shahuwadi, Maharashtra — 415101',
    office_hours: '7:30 AM to 12:00 PM (Morning Shift)',
    img_hero_bg: 'https://raw.githubusercontent.com/not-amey/clgsite/main/prayer.png',
    img_assembly: 'https://raw.githubusercontent.com/not-amey/clgsite/main/prayer.png',
    img_lab: 'https://raw.githubusercontent.com/not-amey/clgsite/main/lab.png',
    img_principal: 'https://raw.githubusercontent.com/not-amey/clgsite/main/lab.png',
    site_logo: '/images/default-logo.svg',
    cms_teachers: JSON.stringify([
        { id: 'teacher_1', name: 'Example 1', designation: 'Lecturer — Science', qualification: 'M.Sc., B.Ed.', photo: '/images/teacher-placeholder.png' },
        { id: 'teacher_2', name: 'Example 2', designation: 'Lecturer — Mathematics', qualification: 'M.Sc., B.Ed.', photo: '/images/teacher-placeholder.png' },
        { id: 'teacher_3', name: 'Example 3', designation: 'Lecturer — Commerce', qualification: 'M.Com., B.Ed.', photo: '/images/teacher-placeholder.png' },
        { id: 'teacher_4', name: 'Example 4', designation: 'Lecturer — Arts', qualification: 'M.A., B.Ed.', photo: '/images/teacher-placeholder.png' }
    ])
};

async function loadAdminHeaderLogo() {
    try {
        const res = await apiRequest('/api/settings');
        if (res && res.success && res.data) {
            const logoUrl = res.data.site_logo || '/images/default-logo.svg';
            updateAdminPanelHeaderLogo(logoUrl);
        }
    } catch (e) {
        // Fallback default
    }
}

function updateAdminPanelHeaderLogo(logoUrl) {
    const brandIcon = document.getElementById('admin-brand-icon') || document.querySelector('.sidebar-header .brand-icon');
    if (!brandIcon) return;

    if (logoUrl && !logoUrl.includes('default-logo.svg')) {
        try { localStorage.setItem('sgrwjc_site_logo', logoUrl); } catch (e) {}
        brandIcon.innerHTML = `<img src="${logoUrl}" alt="Site Logo" style="width: 100%; height: 100%; object-fit: contain; border-radius: 6px;">`;
    } else {
        try { localStorage.removeItem('sgrwjc_site_logo'); } catch (e) {}
        brandIcon.innerHTML = `<i class="fas fa-university"></i>`;
    }
}

async function loadCMSSettings() {
    try {
        const res = await apiRequest('/api/settings');
        const settings = (res && res.success && res.data) ? res.data : {};

        // Populate text inputs
        const keys = [
            'admission_session', 'notice_banner_text', 'hero_motto', 'hero_title',
            'hero_subtitle', 'stat_years', 'stat_pass_rate', 'stat_students',
            'contact_phone', 'contact_email', 'contact_address', 'office_hours'
        ];

        keys.forEach(k => {
            const el = document.getElementById(`cms-${k}`);
            if (el) {
                const val = (settings[k] && settings[k].trim() !== '') ? settings[k] : CMS_DEFAULTS[k];
                el.value = val || '';
            }
        });

        // Populate image previews
        const imgKeys = ['img_hero_bg', 'img_assembly', 'img_lab', 'img_principal'];
        imgKeys.forEach(k => {
            const imgEl = document.getElementById(`preview-${k}`);
            if (imgEl) {
                const imgVal = (settings[k] && settings[k].trim() !== '') ? settings[k] : CMS_DEFAULTS[k];
                imgEl.src = imgVal || '';
            }
        });

        // Populate Site Logo preview
        const logoPreviewEl = document.getElementById('preview-site_logo');
        const logoBadgeStatus = document.getElementById('logo-badge-status');
        const currentLogoUrl = (settings.site_logo && settings.site_logo.trim() !== '') ? settings.site_logo : '/images/default-logo.svg';

        if (logoPreviewEl) {
            logoPreviewEl.src = currentLogoUrl;
            logoPreviewEl.onerror = () => {
                logoPreviewEl.src = '/images/default-logo.svg';
            };
        }

        if (logoBadgeStatus) {
            logoBadgeStatus.textContent = (settings.site_logo && !settings.site_logo.includes('default-logo.svg')) ? 'Custom Logo' : 'SG Estd 1998';
        }

        updateAdminPanelHeaderLogo(currentLogoUrl);

        // Populate CMS Teachers list
        let parsedTeachers = [];
        try {
            const rawTeachers = settings.cms_teachers || CMS_DEFAULTS.cms_teachers;
            parsedTeachers = typeof rawTeachers === 'string' ? JSON.parse(rawTeachers) : rawTeachers;
        } catch (e) {
            parsedTeachers = JSON.parse(CMS_DEFAULTS.cms_teachers);
        }
        state.cmsTeachers = Array.isArray(parsedTeachers) ? parsedTeachers : [];
        renderCMSTeachersList();
    } catch (err) {
        showToast('Failed to load CMS settings', 'error');
    }
}

function escapeCMSHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function renderCMSTeachersList() {
    const listEl = document.getElementById('cms-teachers-list');
    if (!listEl) return;

    const teachers = state.cmsTeachers || [];
    if (teachers.length === 0) {
        listEl.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 1.5rem; color: #94A3B8; background: #0B1120; border: 1px dashed #334155; border-radius: 6px; font-size: 0.85rem;">
                No teachers added yet. Click <strong>Add Teacher</strong> above to add faculty members.
            </div>
        `;
        return;
    }

    const placeholder = '/images/teacher-placeholder.png';
    listEl.innerHTML = teachers.map(t => {
        const photoUrl = escapeCMSHtml((t.photo && t.photo.trim()) ? t.photo.trim() : placeholder);
        const name = escapeCMSHtml(t.name);
        const designation = escapeCMSHtml(t.designation);
        const qualification = escapeCMSHtml(t.qualification);
        const safeId = escapeCMSHtml(t.id);
        return `
            <div style="background: #0F172A; border: 1px solid #334155; border-radius: 6px; padding: 1rem; display: flex; flex-direction: column; gap: 0.75rem;">
                <div style="display: flex; align-items: center; gap: 0.85rem;">
                    <img src="${photoUrl}" alt="${name}" onerror="this.onerror=null;this.src='${placeholder}';" style="width: 52px; height: 52px; border-radius: 50%; object-fit: cover; border: 2px solid #334155; background: #e5e7eb; flex-shrink: 0;">
                    <div style="min-width: 0; flex: 1;">
                        <div style="font-weight: 600; color: #F8FAFC; font-size: 0.92rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${name}</div>
                        <div style="font-size: 0.78rem; color: #93C5FD; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${designation}</div>
                        <div style="font-size: 0.76rem; color: #94A3B8; margin-top: 2px;"><strong>Qual:</strong> ${qualification}</div>
                    </div>
                </div>
                <div style="display: flex; gap: 0.5rem; justify-content: flex-end; border-top: 1px solid #1E293B; padding-top: 0.65rem;">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="openCMSTeacherModal('${safeId}')">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button type="button" class="btn btn-danger btn-sm" onclick="removeCMSTeacher('${safeId}')">
                        <i class="fas fa-trash"></i> Remove
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function openCMSTeacherModal(teacherId = null) {
    const form = document.getElementById('cms-teacher-form');
    if (form) form.reset();

    const idEl = document.getElementById('cms-teacher-id');
    const titleEl = document.getElementById('modal-cms-teacher-title');
    const nameEl = document.getElementById('cms-teacher-name');
    const desigEl = document.getElementById('cms-teacher-designation');
    const qualEl = document.getElementById('cms-teacher-qualification');
    const photoUrlEl = document.getElementById('cms-teacher-photo-url');
    const photoPreviewEl = document.getElementById('cms-teacher-photo-preview');
    const submitBtn = document.getElementById('modal-cms-teacher-submit');

    const placeholder = '/images/teacher-placeholder.png';

    if (teacherId) {
        const teacher = (state.cmsTeachers || []).find(t => String(t.id) === String(teacherId));
        if (!teacher) return;

        if (idEl) idEl.value = teacher.id;
        if (titleEl) titleEl.textContent = 'Edit Teacher';
        if (nameEl) nameEl.value = teacher.name || '';
        if (desigEl) desigEl.value = teacher.designation || '';
        if (qualEl) qualEl.value = teacher.qualification || '';
        const photo = (teacher.photo && teacher.photo.trim()) ? teacher.photo.trim() : placeholder;
        if (photoUrlEl) photoUrlEl.value = photo;
        if (photoPreviewEl) photoPreviewEl.src = photo;
        if (submitBtn) submitBtn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
    } else {
        if (idEl) idEl.value = '';
        if (titleEl) titleEl.textContent = 'Add Teacher';
        if (photoUrlEl) photoUrlEl.value = placeholder;
        if (photoPreviewEl) photoPreviewEl.src = placeholder;
        if (submitBtn) submitBtn.innerHTML = '<i class="fas fa-plus"></i> Add Teacher';
    }

    openModal('modal-cms-teacher');
}

function resetCMSTeacherPhoto() {
    const placeholder = '/images/teacher-placeholder.png';
    const photoUrlEl = document.getElementById('cms-teacher-photo-url');
    const photoPreviewEl = document.getElementById('cms-teacher-photo-preview');
    const fileInput = document.getElementById('cms-teacher-photo-file');
    if (photoUrlEl) photoUrlEl.value = placeholder;
    if (photoPreviewEl) photoPreviewEl.src = placeholder;
    if (fileInput) fileInput.value = '';
}

async function handleCMSTeacherPhotoUpload(event) {
    const fileInput = event.target;
    if (!fileInput || !fileInput.files || fileInput.files.length === 0) return;

    const file = fileInput.files[0];
    const formData = new FormData();
    formData.append('key', 'teacher_photo');
    formData.append('image', file);

    try {
        showToast('Uploading teacher photo...', 'info');
        const res = await apiRequest('/api/settings/upload-image', 'POST', formData, true);
        if (res && res.success && res.data && res.data.url) {
            const photoUrlEl = document.getElementById('cms-teacher-photo-url');
            const photoPreviewEl = document.getElementById('cms-teacher-photo-preview');
            if (photoUrlEl) photoUrlEl.value = res.data.url;
            if (photoPreviewEl) photoPreviewEl.src = res.data.url;
            showToast('Teacher photo uploaded!', 'success');
        }
    } catch (err) {
        showToast(err.message || 'Failed to upload teacher photo', 'error');
    }
}

async function saveCMSTeacher(e) {
    e.preventDefault();
    const id = document.getElementById('cms-teacher-id')?.value.trim() || '';
    const name = document.getElementById('cms-teacher-name')?.value.trim() || '';
    const designation = document.getElementById('cms-teacher-designation')?.value.trim() || '';
    const qualification = document.getElementById('cms-teacher-qualification')?.value.trim() || '';
    const photo = document.getElementById('cms-teacher-photo-url')?.value.trim() || '/images/teacher-placeholder.png';

    if (!name || !designation || !qualification) {
        showToast('Please enter Name, Designation, and Qualification', 'error');
        return;
    }

    const teachers = Array.isArray(state.cmsTeachers) ? [...state.cmsTeachers] : [];
    if (id) {
        const idx = teachers.findIndex(t => String(t.id) === String(id));
        if (idx >= 0) {
            teachers[idx] = { ...teachers[idx], name, designation, qualification, photo };
        }
    } else {
        teachers.push({
            id: `teacher_${Date.now()}`,
            name,
            designation,
            qualification,
            photo
        });
    }

    try {
        const res = await apiRequest('/api/settings', 'POST', { cms_teachers: JSON.stringify(teachers) });
        if (res.success) {
            state.cmsTeachers = teachers;
            renderCMSTeachersList();
            closeModal('modal-cms-teacher');
            showToast(id ? 'Teacher updated successfully!' : 'Teacher added successfully!', 'success');
        }
    } catch (err) {
        showToast(err.message || 'Failed to save teacher', 'error');
    }
}

async function removeCMSTeacher(teacherId) {
    const teachers = Array.isArray(state.cmsTeachers) ? [...state.cmsTeachers] : [];
    const target = teachers.find(t => String(t.id) === String(teacherId));
    const label = target ? target.name : 'this teacher';
    if (!confirm(`Remove "${label}" from the Teachers section?`)) return;

    const updated = teachers.filter(t => String(t.id) !== String(teacherId));
    try {
        const res = await apiRequest('/api/settings', 'POST', { cms_teachers: JSON.stringify(updated) });
        if (res.success) {
            state.cmsTeachers = updated;
            renderCMSTeachersList();
            showToast('Teacher removed successfully!', 'success');
        }
    } catch (err) {
        showToast(err.message || 'Failed to remove teacher', 'error');
    }
}

async function saveCMSSettings() {
    try {
        const keys = [
            'admission_session', 'notice_banner_text', 'hero_motto', 'hero_title',
            'hero_subtitle', 'stat_years', 'stat_pass_rate', 'stat_students',
            'contact_phone', 'contact_email', 'contact_address', 'office_hours'
        ];

        const payload = {};
        keys.forEach(k => {
            const el = document.getElementById(`cms-${k}`);
            if (el) {
                const val = el.value.trim();
                payload[k] = val !== '' ? val : CMS_DEFAULTS[k];
            }
        });
        if (Array.isArray(state.cmsTeachers)) {
            payload.cms_teachers = JSON.stringify(state.cmsTeachers);
        }

        const res = await apiRequest('/api/settings', 'POST', payload);
        if (res.success) {
            showToast('Website content saved successfully!', 'success');
            await loadCMSSettings();
        }
    } catch (err) {
        showToast(err.message || 'Failed to save website content', 'error');
    }
}

async function uploadCMSImage(key) {
    const fileInput = document.getElementById(`file-${key}`);
    if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
        showToast('Please select an image file to upload', 'error');
        return;
    }

    const file = fileInput.files[0];
    const formData = new FormData();
    formData.append('key', key);
    formData.append('image', file);

    try {
        showToast('Uploading image to cloud storage...', 'info');
        const res = await apiRequest('/api/settings/upload-image', 'POST', formData, true);
        if (res.success && res.data.url) {
            const imgEl = document.getElementById(`preview-${key}`);
            if (imgEl) imgEl.src = res.data.url;
            fileInput.value = '';
            showToast('Image replaced successfully!', 'success');
        }
    } catch (err) {
        showToast(err.message || 'Failed to upload image', 'error');
    }
}

// Logo Selection & Upload Handler
let selectedLogoFile = null;

function handleLogoSelect(event) {
    const input = event.target;
    const errorEl = document.getElementById('logo-error-msg');
    const actionsContainer = document.getElementById('logo-actions-container');
    const previewEl = document.getElementById('preview-new-site_logo');
    const fileDetailsEl = document.getElementById('logo-file-details');
    const selectedNameEl = document.getElementById('selected-logo-name');

    if (errorEl) {
        errorEl.style.display = 'none';
        errorEl.textContent = '';
    }

    if (!input.files || input.files.length === 0) {
        cancelLogoSelection();
        return;
    }

    const file = input.files[0];
    const fileName = file.name.toLowerCase();
    const allowedExtensions = ['.png', '.jpg', '.jpeg', '.svg'];
    const isAllowedExt = allowedExtensions.some(ext => fileName.endsWith(ext));

    // Validate file type and size (max 2MB = 2097152 bytes)
    if (!isAllowedExt || file.size > 2 * 1024 * 1024) {
        const msg = 'Please upload a PNG, JPG, or SVG under 2MB';
        if (errorEl) {
            errorEl.textContent = msg;
            errorEl.style.display = 'block';
        }
        showToast(msg, 'error');
        cancelLogoSelection();
        return;
    }

    selectedLogoFile = file;
    if (selectedNameEl) selectedNameEl.textContent = file.name;

    const reader = new FileReader();
    reader.onload = (e) => {
        if (previewEl) previewEl.src = e.target.result;
        if (fileDetailsEl) {
            const sizeKb = (file.size / 1024).toFixed(1);
            fileDetailsEl.innerHTML = `<strong>${file.name}</strong><br><span style="font-size: 0.75rem;">${sizeKb} KB</span>`;
        }
        if (actionsContainer) actionsContainer.style.display = 'block';
    };
    reader.readAsDataURL(file);
}

function cancelLogoSelection() {
    selectedLogoFile = null;
    const fileInput = document.getElementById('file-site_logo');
    if (fileInput) fileInput.value = '';

    const selectedNameEl = document.getElementById('selected-logo-name');
    if (selectedNameEl) selectedNameEl.textContent = '';

    const actionsContainer = document.getElementById('logo-actions-container');
    if (actionsContainer) actionsContainer.style.display = 'none';

    const previewEl = document.getElementById('preview-new-site_logo');
    if (previewEl) previewEl.src = '';

    const errorEl = document.getElementById('logo-error-msg');
    if (errorEl) {
        errorEl.style.display = 'none';
        errorEl.textContent = '';
    }
}

async function saveNewLogo() {
    const errorEl = document.getElementById('logo-error-msg');
    const saveBtn = document.getElementById('btn-save-logo');

    if (!selectedLogoFile) {
        const msg = 'Please upload a PNG, JPG, or SVG under 2MB';
        if (errorEl) {
            errorEl.textContent = msg;
            errorEl.style.display = 'block';
        }
        showToast(msg, 'error');
        return;
    }

    if (selectedLogoFile.size > 2 * 1024 * 1024) {
        const msg = 'Please upload a PNG, JPG, or SVG under 2MB';
        if (errorEl) {
            errorEl.textContent = msg;
            errorEl.style.display = 'block';
        }
        showToast(msg, 'error');
        return;
    }

    const formData = new FormData();
    formData.append('logo', selectedLogoFile);

    try {
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
        }

        showToast('Saving site logo...', 'info');
        const res = await apiRequest('/api/settings/upload-logo', 'POST', formData, true);

        if (res && res.success && res.data && res.data.url) {
            showToast('Logo updated successfully!', 'success');

            const currentPreview = document.getElementById('preview-site_logo');
            if (currentPreview) currentPreview.src = res.data.url;

            const logoBadgeStatus = document.getElementById('logo-badge-status');
            if (logoBadgeStatus) logoBadgeStatus.textContent = 'Custom Logo';

            updateAdminPanelHeaderLogo(res.data.url);
            cancelLogoSelection();
        } else {
            const msg = (res && res.message) ? res.message : 'Please upload a PNG, JPG, or SVG under 2MB';
            if (errorEl) {
                errorEl.textContent = msg;
                errorEl.style.display = 'block';
            }
            showToast(msg, 'error');
        }
    } catch (err) {
        const msg = err.message || 'Please upload a PNG, JPG, or SVG under 2MB';
        if (errorEl) {
            errorEl.textContent = msg;
            errorEl.style.display = 'block';
        }
        showToast(msg, 'error');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<i class="fas fa-check"></i> Save';
        }
    }
}

let dropDatabaseChallengeToken = null;

function setDropZoneError(elId, message) {
    const el = document.getElementById(elId);
    if (!el) return;
    if (message) {
        el.textContent = message;
        el.style.display = 'block';
    } else {
        el.textContent = '';
        el.style.display = 'none';
    }
}

function getSelectedDropTargets() {
    const checkboxes = document.querySelectorAll('input[name="drop-target"]:checked');
    return Array.from(checkboxes).map(cb => ({
        key: cb.value,
        label: cb.dataset.label || cb.value
    }));
}

function toggleAllDropTargets(checked) {
    document.querySelectorAll('input[name="drop-target"]').forEach(cb => {
        cb.checked = checked;
    });
    updateDropStep1Button();
}

function updateDropStep1Button() {
    const box1 = document.getElementById('drop-confirm-box-1');
    const selected = getSelectedDropTargets();
    const nextBtn = document.getElementById('btn-drop-step1-next');
    if (nextBtn) {
        nextBtn.disabled = !(box1 && box1.checked && selected.length > 0);
    }
    if (box1 && box1.checked && selected.length > 0) {
        setDropZoneError('drop-step1-error', '');
    }
}

function updateDropStep2Button() {
    const box2 = document.getElementById('drop-confirm-box-2');
    const answerEl = document.getElementById('drop-math-answer');
    const execBtn = document.getElementById('btn-execute-drop-db');
    const hasAnswer = answerEl && answerEl.value.trim() !== '';
    if (execBtn) {
        execBtn.disabled = !(box2 && box2.checked && hasAnswer && dropDatabaseChallengeToken);
    }
    if (box2 && box2.checked && hasAnswer) {
        setDropZoneError('drop-step2-error', '');
    }
}

function openDropDatabaseStep1() {
    const box1 = document.getElementById('drop-confirm-box-1');
    const box2 = document.getElementById('drop-confirm-box-2');
    const answerEl = document.getElementById('drop-math-answer');

    document.querySelectorAll('input[name="drop-target"]').forEach(cb => {
        cb.checked = false;
    });
    if (box1) box1.checked = false;
    if (box2) box2.checked = false;
    if (answerEl) answerEl.value = '';
    dropDatabaseChallengeToken = null;

    setDropZoneError('drop-step1-error', '');
    setDropZoneError('drop-step2-error', '');
    updateDropStep1Button();
    updateDropStep2Button();
    openModal('modal-drop-db-step1');
}

async function refreshDropMathChallenge() {
    const promptEl = document.getElementById('drop-math-question');
    const answerEl = document.getElementById('drop-math-answer');
    dropDatabaseChallengeToken = null;
    if (promptEl) promptEl.textContent = 'Loading...';
    if (answerEl) answerEl.value = '';
    updateDropStep2Button();

    try {
        const res = await apiRequest('/api/admins/danger-challenge');
        if (res && res.success && res.data) {
            dropDatabaseChallengeToken = res.data.challengeToken;
            if (promptEl) {
                promptEl.textContent = `${res.data.question} = ?`;
            }
            updateDropStep2Button();
        } else {
            if (promptEl) promptEl.textContent = 'Unavailable';
            setDropZoneError('drop-step2-error', 'Could not load math question. Please try again.');
        }
    } catch (err) {
        if (promptEl) promptEl.textContent = 'Error';
        setDropZoneError('drop-step2-error', err.message || 'Could not load math question.');
    }
}

async function proceedToDropStep2() {
    const selected = getSelectedDropTargets();
    if (selected.length === 0) {
        setDropZoneError('drop-step1-error', 'Please select at least one table to drop.');
        return;
    }

    const box1 = document.getElementById('drop-confirm-box-1');
    if (!box1 || !box1.checked) {
        setDropZoneError('drop-step1-error', 'Please check Confirmation Box 1 to proceed.');
        return;
    }

    const summaryEl = document.getElementById('drop-selected-summary');
    if (summaryEl) {
        summaryEl.textContent = '';
        const labelStrong = document.createElement('strong');
        labelStrong.textContent = 'Selected to Drop: ';
        summaryEl.appendChild(labelStrong);
        summaryEl.appendChild(document.createTextNode(selected.map(s => s.label).join(', ')));
    }

    closeModal('modal-drop-db-step1');
    const box2 = document.getElementById('drop-confirm-box-2');
    if (box2) box2.checked = false;
    setDropZoneError('drop-step2-error', '');
    openModal('modal-drop-db-step2');
    await refreshDropMathChallenge();
}

function backToDropStep1() {
    closeModal('modal-drop-db-step2');
    openModal('modal-drop-db-step1');
}

async function executeDropDatabase(e) {
    e.preventDefault();
    const selected = getSelectedDropTargets();
    const box1 = document.getElementById('drop-confirm-box-1');
    const box2 = document.getElementById('drop-confirm-box-2');
    const answerEl = document.getElementById('drop-math-answer');
    const execBtn = document.getElementById('btn-execute-drop-db');

    if (selected.length === 0) {
        setDropZoneError('drop-step2-error', 'No drop target selected.');
        return;
    }
    if (!box1 || !box1.checked) {
        setDropZoneError('drop-step2-error', 'Confirmation Box 1 is required.');
        return;
    }
    if (!box2 || !box2.checked) {
        setDropZoneError('drop-step2-error', 'Please check Confirmation Box 2.');
        return;
    }

    const mathVal = answerEl ? answerEl.value.trim() : '';
    if (mathVal === '' || !dropDatabaseChallengeToken) {
        setDropZoneError('drop-step2-error', 'Please enter a valid numeric answer to the math question.');
        return;
    }

    try {
        if (execBtn) {
            execBtn.disabled = true;
            execBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Dropping...';
        }

        const targets = selected.map(s => s.key);
        const res = await apiRequest('/api/admins/drop-database', 'POST', {
            targets,
            confirmBox1: true,
            confirmBox2: true,
            mathAnswer: Number(mathVal),
            challengeToken: dropDatabaseChallengeToken
        });

        if (res && res.success) {
            closeModal('modal-drop-db-step2');
            if (targets.includes('students')) {
                state.students.allStudents = [];
                state.students.allUnfilteredStudents = [];
                state.students.knownClasses = [];
            }
            showToast(res.message || 'Selected records dropped successfully.', 'success');
            loadDashboardStats();
        }
    } catch (err) {
        setDropZoneError('drop-step2-error', err.message || 'Failed to drop selected records.');
        if ((err.message || '').toLowerCase().includes('math') || (err.message || '').toLowerCase().includes('expired')) {
            await refreshDropMathChallenge();
        }
    } finally {
        if (execBtn) {
            execBtn.innerHTML = '<i class="fas fa-skull-crossbones"></i> Drop Selected';
            updateDropStep2Button();
        }
    }
}
