/**
 * CMS Dynamic Content & Image Loader for College Website
 * Includes Developer Credits Modal
 */

// Global Modal Handlers
window.openCreditsModal = function () {
    const modal = document.getElementById('credits-modal');
    if (modal) {
        modal.style.display = 'flex';
        // Small delay for smooth opacity transition
        setTimeout(() => modal.classList.add('active'), 10);
    }
};

window.closeCreditsModal = function () {
    const modal = document.getElementById('credits-modal');
    if (modal) {
        modal.classList.remove('active');
        setTimeout(() => {
            modal.style.display = 'none';
        }, 250);
    }
};

window.closeCreditsModalOnBackdrop = function (event) {
    if (event.target.id === 'credits-modal') {
        window.closeCreditsModal();
    }
};

(function () {
    const SOCIAL_ICONS = {
        github: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>'
    };

    const CREDITS_CONTRIBUTORS = [
        {
            name: 'Amey Zore',
            role: 'Web Developer',
            avatar: 'https://github.com/not-amey.png',
            buttons: [
                { type: 'github', label: 'GitHub', url: 'https://github.com/not-amey' }
            ]
        },
        {
            name: 'Soham Jangam',
            role: 'Contributor',
            avatar: 'https://github.com/sohamjangam2424-pixel.png',
            buttons: [
                { type: 'github', label: 'GitHub', url: 'https://github.com/sohamjangam2424-pixel' }
            ]
        }
    ];

    function renderCreditsButton(btn) {
        if (!btn.url) return '';
        const icon = SOCIAL_ICONS[btn.type] || '';
        return `<a href="${btn.url}" target="_blank" rel="noopener noreferrer" class="credits-social-btn ${btn.type}" title="${btn.label}">${icon}<span>${btn.label}</span></a>`;
    }

    function renderCreditsRows() {
        return CREDITS_CONTRIBUTORS.map((person) => {
            const fallbackUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(person.name)}&background=0f172a&color=fff`;
            const buttonsHtml = (person.buttons || []).map(renderCreditsButton).join('');
            return `
                <div class="credits-person-row">
                    <div class="credits-person-left">
                        <img src="${person.avatar}" alt="${person.name}" class="credits-avatar" onerror="this.src='${fallbackUrl}'">
                        <div class="credits-user-info">
                            <h3>${person.name}</h3>
                            <p class="credits-role">${person.role}</p>
                        </div>
                    </div>
                    <div class="credits-person-actions">
                        ${buttonsHtml}
                    </div>
                </div>
            `;
        }).join('');
    }

    // Inject Credits Modal if not present
    function initCreditsModal() {
        if (!document.getElementById('credits-modal')) {
            const modalDiv = document.createElement('div');
            modalDiv.id = 'credits-modal';
            modalDiv.className = 'credits-modal-overlay';
            modalDiv.style.display = 'none';
            modalDiv.onclick = window.closeCreditsModalOnBackdrop;
            modalDiv.innerHTML = `
                <div class="credits-modal-card">
                    <button class="credits-close-btn" onclick="window.closeCreditsModal()">&times;</button>
                    <h2 class="credits-modal-title">Credits</h2>
                    <p class="credits-modal-subtitle">Official Website & Administrative Management System for Shriman G. R. Warange Junior College.</p>
                    <div class="credits-divider"></div>
                    <div class="credits-list">
                        ${renderCreditsRows()}
                    </div>
                </div>
            `;
            document.body.appendChild(modalDiv);
        }

        // Attach click handler to any .creator-credit elements
        document.querySelectorAll('.creator-credit').forEach(el => {
            el.textContent = 'Credits';
            el.setAttribute('role', 'button');
            el.setAttribute('tabindex', '0');
            el.onclick = window.openCreditsModal;
        });
    }

    const LOGO_CACHE_KEY = 'sgrwjc_site_logo';

    function applySiteLogo(logoUrl) {
        if (!logoUrl || logoUrl.trim() === '' || logoUrl.includes('default-logo.svg')) {
            try { localStorage.removeItem(LOGO_CACHE_KEY); } catch (e) {}
            document.documentElement.removeAttribute('data-cms-logo');
            document.querySelectorAll('.college-seal.has-custom-logo, .mobile-seal.has-custom-logo').forEach(seal => {
                if (seal.dataset.fallbackHtml) {
                    seal.innerHTML = seal.dataset.fallbackHtml;
                }
                seal.classList.remove('has-custom-logo');
                delete seal.dataset.appliedLogoUrl;
            });
            return;
        }

        try { localStorage.setItem(LOGO_CACHE_KEY, logoUrl); } catch (e) {}
        document.documentElement.setAttribute('data-cms-logo', logoUrl);

        document.querySelectorAll('.college-seal, .mobile-seal').forEach(seal => {
            if (!seal.dataset.fallbackHtml) {
                seal.dataset.fallbackHtml = seal.innerHTML;
            }
            if (seal.dataset.appliedLogoUrl === logoUrl) return;
            seal.dataset.appliedLogoUrl = logoUrl;
            seal.classList.add('has-custom-logo');
            seal.style.overflow = 'hidden';
            seal.innerHTML = `<img src="${logoUrl}" alt="College Logo" style="width: 100%; height: 100%; object-fit: contain; border-radius: 50%;">`;
            const img = seal.querySelector('img');
            if (img) {
                img.onerror = function () {
                    seal.innerHTML = seal.dataset.fallbackHtml || '';
                    seal.classList.remove('has-custom-logo');
                    delete seal.dataset.appliedLogoUrl;
                };
            }
        });
    }

    function applyCachedLogoImmediately() {
        try {
            const cachedLogo = localStorage.getItem(LOGO_CACHE_KEY);
            if (cachedLogo) {
                applySiteLogo(cachedLogo);
            }
        } catch (e) {}
    }

    async function loadCMSSettings() {
        try {
            const response = await fetch('/api/settings');
            if (!response.ok) return;

            const resData = await response.json();
            if (!resData.success || !resData.data) return;

            const settings = resData.data;

            // 1. Update text elements (data-cms-key)
            document.querySelectorAll('[data-cms-key]').forEach(el => {
                const key = el.getAttribute('data-cms-key');
                if (settings[key]) {
                    el.textContent = settings[key];
                }
            });

            // 2. Update image elements (data-cms-img)
            document.querySelectorAll('[data-cms-img]').forEach(img => {
                const key = img.getAttribute('data-cms-img');
                if (settings[key]) {
                    img.src = settings[key];
                }
            });

            // 3. Update background images (data-cms-bg)
            document.querySelectorAll('[data-cms-bg]').forEach(el => {
                const key = el.getAttribute('data-cms-bg');
                if (settings[key]) {
                    el.style.backgroundImage = `linear-gradient(135deg, rgba(15, 33, 55, 0.90) 0%, rgba(27, 54, 93, 0.85) 100%), url('${settings[key]}')`;
                }
            });

            // 4. Update & cache Site Logo on public website header and mobile navbar
            applySiteLogo(settings.site_logo);

            // 5. Render CMS Teachers section (courses.html)
            renderCMSTeachers(settings.cms_teachers);
        } catch (err) {
            console.log('[CMS Loader]: Operating with default static fallback content.');
        }
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function renderCMSTeachers(rawTeachers) {
        const grid = document.getElementById('cms-teachers-grid');
        if (!grid || !rawTeachers) return;

        let teachers = [];
        try {
            teachers = typeof rawTeachers === 'string' ? JSON.parse(rawTeachers) : rawTeachers;
        } catch (e) {
            return;
        }
        if (!Array.isArray(teachers)) return;

        if (teachers.length === 0) {
            grid.innerHTML = `<p style="grid-column: 1 / -1; color: var(--text-muted); font-size: 14px;">Faculty details will be updated shortly.</p>`;
            return;
        }

        const placeholder = '/images/teacher-placeholder.png';
        grid.innerHTML = teachers.map(t => {
            const name = escapeHtml(t.name || 'Faculty Member');
            const designation = escapeHtml(t.designation || 'Lecturer');
            const qualification = escapeHtml(t.qualification || '—');
            const photoUrl = escapeHtml((t.photo && t.photo.trim()) ? t.photo.trim() : placeholder);
            return `
                <article class="teacher-card">
                    <div class="teacher-photo-wrap">
                        <img src="${photoUrl}" alt="${name}" class="teacher-photo" onerror="this.onerror=null;this.src='${placeholder}';">
                    </div>
                    <div class="teacher-card-body">
                        <h4 class="teacher-name">${name}</h4>
                        <span class="teacher-designation">${designation}</span>
                        <div class="teacher-qualification"><strong>Qualification:</strong> ${qualification}</div>
                    </div>
                </article>
            `;
        }).join('');
    }

    function initMobileNavigation() {
        const toggleBtn = document.getElementById('mobile-nav-toggle');
        const drawer = document.getElementById('nav-menu-drawer');
        const backdrop = document.getElementById('mobile-nav-backdrop');
        const closeBtn = document.getElementById('drawer-close-btn');

        if (!toggleBtn || !drawer) return;

        function openDrawer() {
            drawer.classList.add('open');
            if (backdrop) backdrop.classList.add('active');
            toggleBtn.setAttribute('aria-expanded', 'true');
            document.body.style.overflow = 'hidden';
        }

        function closeDrawer() {
            drawer.classList.remove('open');
            if (backdrop) backdrop.classList.remove('active');
            toggleBtn.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        }

        toggleBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (drawer.classList.contains('open')) {
                closeDrawer();
            } else {
                openDrawer();
            }
        });

        if (closeBtn) {
            closeBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                closeDrawer();
            });
        }

        if (backdrop) {
            backdrop.addEventListener('click', closeDrawer);
        }

        drawer.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', closeDrawer);
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && drawer.classList.contains('open')) {
                closeDrawer();
            }
        });
    }

    function initAll() {
        applyCachedLogoImmediately();
        initCreditsModal();
        initMobileNavigation();
        loadCMSSettings();
    }

    // Apply cached logo immediately during parsing so it renders before first paint
    applyCachedLogoImmediately();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAll);
    } else {
        initAll();
    }
})();
