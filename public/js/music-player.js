/**
 * ==========================================================================
 * Rayat Geet - Liquid Glass Music Player Component
 * Official Anthem of Rayat Shikshan Sanstha
 * ==========================================================================
 */

(function () {
    'use strict';

    // SVG Icons
    const ICONS = {
        play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
        pause: '<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>',
        skipBack: '<svg viewBox="0 0 24 24"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z"/></svg>',
        skipForward: '<svg viewBox="0 0 24 24"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z"/></svg>',
        volumeHigh: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>',
        volumeMute: '<svg viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>',
        minimize: '<svg viewBox="0 0 24 24" width="12" height="12"><path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z" fill="currentColor"/></svg>',
        expand: '<svg viewBox="0 0 24 24" width="12" height="12"><path d="M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6 1.41 1.41z" fill="currentColor"/></svg>'
    };

    function formatTime(seconds) {
        if (isNaN(seconds) || seconds < 0) return '0:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }

    function initRayatMusicPlayer() {
        if (document.getElementById('rayat-music-player')) return;

        // Create player container element
        const player = document.createElement('div');
        player.id = 'rayat-music-player';
        player.className = 'rayat-music-player';
        player.setAttribute('role', 'region');
        player.setAttribute('aria-label', 'Rayat Geet Music Player');

        player.innerHTML = `
            <audio id="rmp-audio" preload="metadata">
                <source src="audio/rayat-geet.mp3" type="audio/mpeg">
                <source src="audio/rayat-geet.webm" type="audio/webm">
                Your browser does not support the audio element.
            </audio>

            <div class="rmp-main-row">
                <div class="rmp-emblem-wrap" id="rmp-emblem-toggle" title="Click to Play / Pause">
                    <img src="images/rayat-logo.png" class="rmp-emblem-img" alt="Rayat Shikshan Sanstha Logo" />
                </div>

                <div class="rmp-info">
                    <div class="rmp-title-row">
                        <span class="rmp-song-title">Rayat Geet</span>
                        <span class="rmp-badge">संस्था गीत</span>
                        <div class="rmp-equalizer" aria-hidden="true">
                            <span class="rmp-eq-bar"></span>
                            <span class="rmp-eq-bar"></span>
                            <span class="rmp-eq-bar"></span>
                        </div>
                    </div>
                    <div class="rmp-artist">रयत शिक्षण संस्था, सातारा</div>
                </div>

                <div class="rmp-controls">
                    <button type="button" class="rmp-btn rmp-btn-skip" id="rmp-btn-back" title="Rewind 10 seconds" aria-label="Skip backward 10 seconds">
                        ${ICONS.skipBack}
                    </button>

                    <button type="button" class="rmp-btn rmp-btn-play" id="rmp-btn-play" title="Play Rayat Geet" aria-label="Play or Pause">
                        ${ICONS.play}
                    </button>

                    <button type="button" class="rmp-btn rmp-btn-skip" id="rmp-btn-fwd" title="Skip forward 10 seconds" aria-label="Skip forward 10 seconds">
                        ${ICONS.skipForward}
                    </button>

                    <button type="button" class="rmp-btn-toggle" id="rmp-btn-minimize" title="Minimize / Expand Player" aria-label="Toggle compact view">
                        ${ICONS.minimize}
                    </button>
                </div>
            </div>

            <div class="rmp-scrubber-row">
                <div class="rmp-progress-track" id="rmp-progress-track">
                    <div class="rmp-progress-fill" id="rmp-progress-fill"></div>
                    <input type="range" class="rmp-progress-slider" id="rmp-progress-slider" min="0" max="100" value="0" step="0.1" aria-label="Seek track position" />
                </div>

                <div class="rmp-meta-row">
                    <div class="rmp-time-group">
                        <span class="rmp-time-current" id="rmp-time-current">0:00</span>
                        <span>/</span>
                        <span class="rmp-time-total" id="rmp-time-total">5:09</span>
                    </div>

                    <div class="rmp-volume-wrap">
                        <button type="button" class="rmp-btn-vol" id="rmp-btn-vol" title="Mute / Unmute" aria-label="Mute or Unmute">
                            ${ICONS.volumeHigh}
                        </button>
                        <input type="range" class="rmp-volume-slider" id="rmp-volume-slider" min="0" max="1" step="0.05" value="0.85" aria-label="Volume control" />
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(player);

        // Elements
        const audio = document.getElementById('rmp-audio');
        const playBtn = document.getElementById('rmp-btn-play');
        const emblemWrap = document.getElementById('rmp-emblem-toggle');
        const backBtn = document.getElementById('rmp-btn-back');
        const fwdBtn = document.getElementById('rmp-btn-fwd');
        const minimizeBtn = document.getElementById('rmp-btn-minimize');
        const progressFill = document.getElementById('rmp-progress-fill');
        const progressSlider = document.getElementById('rmp-progress-slider');
        const timeCurrent = document.getElementById('rmp-time-current');
        const timeTotal = document.getElementById('rmp-time-total');
        const volBtn = document.getElementById('rmp-btn-vol');
        const volSlider = document.getElementById('rmp-volume-slider');

        let isDragging = false;

        // Restore Volume
        const savedVolume = localStorage.getItem('rayat_player_vol');
        if (savedVolume !== null) {
            const v = parseFloat(savedVolume);
            audio.volume = v;
            volSlider.value = v;
            updateVolIcon(v);
        } else {
            audio.volume = 0.85;
            volSlider.value = 0.85;
        }

        // Restore Compact state
        const savedCompact = localStorage.getItem('rayat_player_compact');
        if (savedCompact === 'true') {
            player.classList.add('is-compact');
            minimizeBtn.innerHTML = ICONS.expand;
            minimizeBtn.title = 'Expand Player';
        }

        // Restore Saved Playback Time & State across navigation
        const savedTime = sessionStorage.getItem('rayat_player_pos');
        if (savedTime && !isNaN(parseFloat(savedTime))) {
            const seekSec = parseFloat(savedTime);
            audio.currentTime = seekSec;
        }

        const wasPlaying = sessionStorage.getItem('rayat_player_playing') === 'true';

        // Update Duration once metadata loads
        audio.addEventListener('loadedmetadata', () => {
            if (audio.duration && !isNaN(audio.duration)) {
                timeTotal.textContent = formatTime(audio.duration);
            }
        });

        // Play / Pause Logic
        function togglePlay() {
            if (audio.paused) {
                audio.play().then(() => {
                    updatePlayState(true);
                }).catch(err => {
                    console.log('[Rayat Music Player] Play prevented:', err);
                });
            } else {
                audio.pause();
                updatePlayState(false);
            }
        }

        function updatePlayState(isPlaying) {
            if (isPlaying) {
                player.classList.add('is-playing');
                playBtn.innerHTML = ICONS.pause;
                playBtn.title = 'Pause Rayat Geet';
                sessionStorage.setItem('rayat_player_playing', 'true');
            } else {
                player.classList.remove('is-playing');
                playBtn.innerHTML = ICONS.play;
                playBtn.title = 'Play Rayat Geet';
                sessionStorage.setItem('rayat_player_playing', 'false');
            }
        }

        playBtn.addEventListener('click', togglePlay);
        emblemWrap.addEventListener('click', togglePlay);

        // Resume playback if previously playing on page switch
        if (wasPlaying) {
            audio.play().then(() => {
                updatePlayState(true);
            }).catch(() => {
                // Autoplay blocked without user interaction: stay paused
                updatePlayState(false);
            });
        }

        // Skip duration: -10s and +10s
        backBtn.addEventListener('click', () => {
            audio.currentTime = Math.max(0, audio.currentTime - 10);
            updateProgress();
        });

        fwdBtn.addEventListener('click', () => {
            const maxDuration = audio.duration || 309.9;
            audio.currentTime = Math.min(maxDuration, audio.currentTime + 10);
            updateProgress();
        });

        // Time Update Handler
        function updateProgress() {
            if (isDragging) return;
            const current = audio.currentTime;
            const duration = audio.duration || 309.9;
            const pct = duration > 0 ? (current / duration) * 100 : 0;

            progressFill.style.width = `${pct}%`;
            progressSlider.value = pct;
            timeCurrent.textContent = formatTime(current);

            if (audio.duration && !isNaN(audio.duration)) {
                timeTotal.textContent = formatTime(audio.duration);
            }

            sessionStorage.setItem('rayat_player_pos', current);
        }

        audio.addEventListener('timeupdate', updateProgress);

        // Ended Handler
        audio.addEventListener('ended', () => {
            updatePlayState(false);
            audio.currentTime = 0;
            updateProgress();
        });

        // Scrubber / Seek Handling
        progressSlider.addEventListener('input', (e) => {
            isDragging = true;
            const pct = parseFloat(e.target.value);
            progressFill.style.width = `${pct}%`;
            const duration = audio.duration || 309.9;
            timeCurrent.textContent = formatTime((pct / 100) * duration);
        });

        progressSlider.addEventListener('change', (e) => {
            const pct = parseFloat(e.target.value);
            const duration = audio.duration || 309.9;
            audio.currentTime = (pct / 100) * duration;
            isDragging = false;
            sessionStorage.setItem('rayat_player_pos', audio.currentTime);
        });

        // Volume Controls
        function updateVolIcon(vol) {
            if (vol === 0 || audio.muted) {
                volBtn.innerHTML = ICONS.volumeMute;
            } else {
                volBtn.innerHTML = ICONS.volumeHigh;
            }
        }

        volSlider.addEventListener('input', (e) => {
            const v = parseFloat(e.target.value);
            audio.volume = v;
            audio.muted = (v === 0);
            updateVolIcon(v);
            localStorage.setItem('rayat_player_vol', v);
        });

        volBtn.addEventListener('click', () => {
            if (audio.muted || audio.volume === 0) {
                audio.muted = false;
                const prev = parseFloat(localStorage.getItem('rayat_player_vol')) || 0.85;
                audio.volume = prev > 0 ? prev : 0.85;
                volSlider.value = audio.volume;
                updateVolIcon(audio.volume);
            } else {
                audio.muted = true;
                volSlider.value = 0;
                updateVolIcon(0);
            }
        });

        // Minimize / Compact Toggle
        minimizeBtn.addEventListener('click', () => {
            player.classList.toggle('is-compact');
            const isComp = player.classList.contains('is-compact');
            if (isComp) {
                minimizeBtn.innerHTML = ICONS.expand;
                minimizeBtn.title = 'Expand Player';
                localStorage.setItem('rayat_player_compact', 'true');
            } else {
                minimizeBtn.innerHTML = ICONS.minimize;
                minimizeBtn.title = 'Minimize Player';
                localStorage.setItem('rayat_player_compact', 'false');
            }
        });
    }

    // Initialize on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initRayatMusicPlayer);
    } else {
        initRayatMusicPlayer();
    }
})();
