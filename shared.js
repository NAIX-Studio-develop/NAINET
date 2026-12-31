// ── NEW YEAR 2027 RELEASE GATE ──
// The release gate follows each device's local clock by design.
const NEW_YEAR_UNLOCK_AT = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();
const NEW_YEAR_DEVICE_KEY = 'netbashi_new_year_2027_seen';
if (Date.now() < NEW_YEAR_UNLOCK_AT) document.documentElement.classList.add('new-year-locked');

// ── SUPABASE CLIENT ──
// Using CDN version - supabase is already available globally
const SUPABASE_URL = 'https://yrxsoligschhurxwgeop.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_WrFOB1gBqQ4Cjs3FGGYXOA_EuPON-X5';

// supabase is already defined globally by the CDN script
// Just initialize it with the URL and key
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { 
  auth: { persistSession: true },
  realtime: { params: { eventsPerSecond: 10 } }
});

// ── GITHUB PAGES PROJECT BASE ──
// Static-page navigation works on GitHub Pages, OneCompiler, and local previews.
function appPath(path = '') {
  const clean = String(path || '').replace(/^\/+|\/+$/g, '');
  return './' + (clean ? clean + '.html' : 'index.html');
}

// ── GLOBALS ──
let session = null;
let currentUser = null;
window.isGuestMode = false;
const GUEST_ALLOWED_PAGES = new Set(['home','search','leaderboard','info','feedback','login']);
const pfpCache = {};
let notificationRealtimeChannel = null;

// Keep the shared session state synchronized with Supabase Auth.
// The callback stays synchronous; page-specific work happens after auth calls resolve.
supabaseClient.auth.onAuthStateChange((event, nextSession) => {
  session = nextSession || null;
  if (event === 'SIGNED_OUT') {
    currentUser = null;
    if (notificationRealtimeChannel) {
      supabaseClient.removeChannel(notificationRealtimeChannel);
      notificationRealtimeChannel = null;
    }
  }
});
let isDownbarMoreOpen = false;
let _loadingSteps = [];
let _currentStepIndex = 0;
let _loadingInProgress = false;
let _loadingRetryCallback = null;
let _loadingEscapeDisabled = false;

// ═══════════════════════════════════════════════════════════
// ── NAV TEMPLATES (single source of truth) ──
// ═══════════════════════════════════════════════════════════
// These functions render the header, sidebar, downbar, and downbar-more.
// Every page has placeholder divs that get replaced with this HTML on
// DOMContentLoaded — BEFORE the page's own initPage() runs.
//
// Edit the nav ONCE here and it updates everywhere.
// ═══════════════════════════════════════════════════════════

function getActivePageKey() {
  const file = window.location.pathname.split('/').pop() || 'index.html';
  const page = file.replace(/\.html$/i, '').toLowerCase();
  if (page === '' || page === 'index') return 'home';
  if (page === 'chat') return 'chat';
  if (page === 'wallet') return 'wallet';
  if (page === 'search') return 'search';
  if (page === 'bloxdio') return 'bloxdio';
  if (page === 'games') return 'games';
  if (page === 'leaderboard') return 'leaderboard';
  if (page === 'settings') return 'settings';
  if (page === 'notifications') return 'notifications';
  if (page === 'info') return 'info';
  if (page === 'feedback') return 'feedback';
  if (page === 'moderation') return 'moderation';
  return '';
}

function quarkIconMarkup() { return '<svg class="quark-symbol" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8"><ellipse cx="20" cy="20" rx="15" ry="6.5" transform="rotate(0 20 20)"/><ellipse cx="20" cy="20" rx="15" ry="6.5" transform="rotate(60 20 20)"/><ellipse cx="20" cy="20" rx="15" ry="6.5" transform="rotate(120 20 20)"/></g><g fill="currentColor"><circle cx="20" cy="5" r="2.6"/><circle cx="7" cy="27.5" r="2.6"/><circle cx="33" cy="27.5" r="2.6"/><circle cx="20" cy="20" r="3.1"/></g></svg>'; }

function navItem(href, icon, label, opts) {
  opts = opts || {};
  const active = opts.active ? ' active' : '';
  const id = opts.id ? ' id="' + opts.id + '"' : '';
  const badge = opts.badge
    ? '<span class="nav-badge-count' + (opts.badgeShow ? ' show' : '') + '" id="' + opts.badge + '">0</span>'
    : '';
  return '<a href="' + appPath(href) + '" class="nav-item' + active + '"' + id + '>'
    + '<span class="nav-icon">' + (icon === 'quark' ? quarkIconMarkup() : '<i class="fas ' + icon + '"></i>') + '</span> '
    + '<span class="nav-label-text">' + label + '</span>'
    + badge
    + '</a>';
}

function downbarItem(href, icon, opts) {
  opts = opts || {};
  const active = opts.active ? ' active' : '';
  const id = opts.id ? ' id="' + opts.id + '"' : '';
  return '<a href="' + appPath(href) + '" class="downbar-item' + active + '"' + id + '>'
    + '<span class="downbar-icon">' + (icon === 'quark' ? quarkIconMarkup() : '<i class="fas ' + icon + '"></i>') + '</span>'
    + '</a>';
}

function downbarMoreItem(href, icon, label, opts) {
  opts = opts || {};
  const active = opts.active ? ' active' : '';
  return '<a href="' + appPath(href) + '" class="downbar-more-item' + active + '">'
    + '<span class="downbar-more-icon">' + (icon === 'quark' ? quarkIconMarkup() : '<i class="fas ' + icon + '"></i>') + '</span>'
    + '<span class="downbar-more-label">' + label + '</span>'
    + '</a>';
}

// ── HEADER ──
function guestGateItem(icon,label){return '<button type="button" class="nav-item guest-gated-item" data-guest-gate="'+label+'"><span class="nav-icon"><i class="fas '+icon+'"></i></span><span class="nav-label-text">'+label+'</span></button>';}
function guestMoreGateItem(icon,label){return '<button type="button" class="downbar-more-item guest-gated-item" data-guest-gate="'+label+'"><span class="downbar-more-icon"><i class="fas '+icon+'"></i></span><span class="downbar-more-label">'+label+'</span></button>';}
function renderHeaderNav(){
 const title=document.body.dataset.pageTitle||'NETBASHI', guest=!!window.isGuestMode;
 const right=guest
 ? '<a href="'+appPath('/login')+'" class="guest-auth-link"><i class="fas fa-right-to-bracket"></i><span>Login / Sign up</span></a>'
 : '<span class="header-online-status"><span class="online-pulse-ring"><span class="online-pulse-dot"></span></span><span class="online-count-number" id="online-count">...</span><span class="online-status-text">online now</span></span><a href="'+appPath('/notifications')+'" class="hdr-btn"><i class="fas fa-bell"></i><span class="notif-badge" id="notif-badge">0</span></a><div class="profile-chip" id="profile-chip" onclick="window.toggleDropdown()"><div class="chip-av" id="chip-av"><span id="chip-initial">?</span></div><span class="chip-name" id="chip-name">loading</span><span class="chip-arrow"><i class="fas fa-chevron-down"></i></span><div class="profile-dropdown" id="profile-dropdown"><div class="dd-header"><div class="dd-name" id="dd-name">—</div><div class="dd-sub">NETBASHI member</div></div><a href="'+appPath('/search')+'?u='+encodeURIComponent(window.currentUser?.username||'')+'" class="dd-item" id="dd-my-profile">My Profile</a><a href="'+appPath('/settings')+'" class="dd-item">Settings</a><a href="'+appPath('/wallet')+'" class="dd-item">Wallet</a><a href="'+appPath('/info')+'" class="dd-item">Info</a><a href="'+appPath('/feedback')+'" class="dd-item">Feedback</a><button class="dd-item" onclick="window.forceUpdate()">Force Update</button><button class="dd-item logout" onclick="window.logout()">Logout</button></div></div>';
 return '<header class="top-header"><div class="header-left"><a href="'+appPath('/')+'" class="header-logo"><img src="https://uploads.onecompiler.io/43m56waex/45cdqtyrr/nainet-main.png" alt="NETBASHI"/></a><span class="header-page-title">'+title+'</span></div><div class="header-right">'+right+'<button class="hdr-btn theme-toggle" id="theme-btn" onclick="cycleTheme()" title="Toggle theme"><i class="fas fa-moon"></i></button></div></header>';
}
function renderSidebarNav(){
 const p=getActivePageKey(),g=!!window.isGuestMode;
 const items=g
 ? navItem('/','fa-newspaper','Feed',{active:p==='home'})+navItem('/search','fa-search','Search',{active:p==='search'})+navItem('/leaderboard','fa-trophy','Leaderboard',{active:p==='leaderboard'})+navItem('/info','fa-info-circle','Info',{active:p==='info'})+navItem('/feedback','fa-comment-dots','Feedback',{active:p==='feedback'})+guestGateItem('fa-comments','Chat Room')+guestGateItem('fa-gamepad','Games')+guestGateItem('fa-coins','Wallet')+guestGateItem('fa-cog','Settings')+guestGateItem('fa-bell','Notifications')
 : navItem('/','fa-newspaper','Feed',{active:p==='home'})+navItem('/chat','fa-comments','Chat Room',{active:p==='chat',id:'chat-nav',badge:'chat-nav-badge'})+navItem('/search','fa-search','Search',{active:p==='search'})+navItem('/games','fa-gamepad','Games',{active:p==='games'||p==='bloxdio'})+navItem('/leaderboard','fa-trophy','Leaderboard',{active:p==='leaderboard'})+navItem('/wallet','quark','Wallet',{active:p==='wallet'})+navItem('/settings','fa-cog','Settings',{active:p==='settings'})+navItem('/notifications','fa-bell','Notifications',{active:p==='notifications',id:'notif-nav',badge:'notif-nav-badge'})+navItem('/info','fa-info-circle','Info',{active:p==='info'})+navItem('/feedback','fa-comment-dots','Feedback',{active:p==='feedback'});
 return '<aside class="sidebar" id="sidebar"><div class="sidebar-nav-scroll">'+items+'</div><div class="sidebar-bottom-fixed">'+(g?'<a class="guest-sidebar-signup" href="'+appPath('/login')+'">Sign in to unlock NETBASHI</a>':'<button class="sidebar-toggle" onclick="window.toggleSidebarExpand()" title="Toggle sidebar"><i class="fas fa-chevron-right"></i><span class="toggle-label">Collapse</span></button><div class="sidebar-ad-slot" id="sidebar-ad-slot"></div>')+'</div></aside>';
}
function renderDownbarNav(){
 const p=getActivePageKey(),g=!!window.isGuestMode;
 return '<nav class="downbar" id="downbar"><div class="downbar-inner">'+downbarItem('/','fa-newspaper',{active:p==='home',id:'downbar-home'})+(g?downbarItem('/search','fa-search',{active:p==='search',id:'downbar-search'}):'<a href="'+appPath('/chat')+'" class="downbar-item'+(p==='chat'?' active':'')+'" id="downbar-chat"><span class="downbar-icon"><i class="fas fa-comments"></i></span></a>'+downbarItem('/search','fa-search',{active:p==='search',id:'downbar-search'})+downbarItem('/games','fa-gamepad',{active:p==='games'||p==='bloxdio',id:'downbar-games'}))+'<button class="downbar-item more-btn" onclick="window.toggleDownbarMore()" id="downbar-more-btn"><span class="downbar-icon"><i class="fas fa-ellipsis-h"></i></span></button></div></nav>';
}
function renderDownbarMoreNav(){
 const p=getActivePageKey(),g=!!window.isGuestMode;
 const items=g?downbarMoreItem('/leaderboard','fa-trophy','Leaderboard',{active:p==='leaderboard'})+downbarMoreItem('/info','fa-info-circle','Info',{active:p==='info'})+downbarMoreItem('/feedback','fa-comment-dots','Feedback',{active:p==='feedback'})+guestMoreGateItem('fa-comments','Chat Room')+guestMoreGateItem('fa-gamepad','Games')+guestMoreGateItem('fa-coins','Wallet')+guestMoreGateItem('fa-cog','Settings')+guestMoreGateItem('fa-bell','Notifications')+'<a href="'+appPath('/login')+'" class="downbar-more-item"><span class="downbar-more-icon"><i class="fas fa-right-to-bracket"></i></span><span class="downbar-more-label">Login / Sign up</span></a>'
 : downbarMoreItem('/','fa-newspaper','Feed',{active:p==='home'})+downbarMoreItem('/chat','fa-comments','Chat')+downbarMoreItem('/search','fa-search','Search',{active:p==='search'})+downbarMoreItem('/games','fa-gamepad','Games',{active:p==='games'||p==='bloxdio'})+downbarMoreItem('/leaderboard','fa-trophy','Leaderboard',{active:p==='leaderboard'})+downbarMoreItem('/settings','fa-cog','Settings',{active:p==='settings'})+downbarMoreItem('/wallet','quark','Wallet',{active:p==='wallet'})+downbarMoreItem('/info','fa-info-circle','Info',{active:p==='info'})+downbarMoreItem('/feedback','fa-comment-dots','Feedback',{active:p==='feedback'})+'<a href="'+appPath('/notifications')+'" class="downbar-more-item" id="downbar-more-notif"><span class="downbar-more-icon"><i class="fas fa-bell"></i></span><span class="downbar-more-label">Notifications</span></a><button class="downbar-more-item logout" onclick="window.logout()">Logout</button>';
 // TEMPORARY QA CONTROL: remove after New Year lock/celebration testing.
 const testNewYearItem = '<button type="button" class="downbar-more-item ny-test-launch-item" onclick="window.testNewYearExperience();window.closeDownbarMore()" aria-label="Test New Year lock and celebration"><span class="downbar-more-icon"><i class="fas fa-gift"></i></span><span class="downbar-more-label">Test New Year</span></button>';
 return '<div class="downbar-overlay" id="downbar-overlay" onclick="window.closeDownbarMore()"></div><div class="downbar-more" id="downbar-more"><div class="downbar-more-handle" onclick="window.closeDownbarMore()"></div><div class="downbar-more-grid">'+items+testNewYearItem+'</div>'+(g?'':'<div class="downbar-ad-slot" id="downbar-ad-slot"></div>')+'</div>';
}
// ── INJECT ALL NAV SECTIONS ──
// Called on DOMContentLoaded, BEFORE the page's initPage() runs.
// Replaces the 4 placeholder divs with the rendered nav.
function injectNav(){
 const h=document.getElementById('app-header')||document.querySelector('.top-header');
 const side=document.getElementById('app-sidebar')||document.querySelector('.sidebar');
 const down=document.getElementById('app-downbar')||document.querySelector('.downbar');
 const more=document.getElementById('app-downbar-more')||document.querySelector('.downbar-more');
 if(h)h.outerHTML=renderHeaderNav();
 if(side)side.outerHTML=renderSidebarNav();
 if(down)down.outerHTML=renderDownbarNav();
 if(more){const overlay=document.getElementById('downbar-overlay');if(overlay)overlay.remove();more.outerHTML=renderDownbarMoreNav();}
 else if(document.getElementById('app-downbar-more'))document.getElementById('app-downbar-more').outerHTML=renderDownbarMoreNav();
}
// ── QUICK REPORT (from any page) ──
// Redirects to /feedback with query params that pre-fill the target.
function openQuickReport(targetType, targetId, preview) {
  const params = new URLSearchParams({
    report_type: targetType,
    report_id: targetId,
    preview: preview || ''
  });
  window.location.href = appPath('/feedback') + '?' + params.toString();
}

// ── LOADING SCREEN ──

// Show loading screen
function showLoadingScreen() {
  const screen = document.getElementById('loading-screen');
  if (screen) {
    screen.style.display = 'flex';
    screen.style.opacity = '1';
    screen.style.visibility = 'visible';
  }
  // Reset error state
  hideLoadingError();
  document.getElementById('loading-retry-btn')?.classList.remove('show');
}

// Hide loading screen - INSTANT (no animation for debugging)
function hideLoadingScreen() {
  const screen = document.getElementById('loading-screen');
  if (screen) {
    screen.style.display = 'none';
    screen.style.opacity = '0';
    screen.style.visibility = 'hidden';
  }
  _loadingInProgress = false;
}

// Update progress
function updateLoadingProgress(percent, friendly, technical) {
  const fill = document.getElementById('loading-progress-fill');
  const text = document.getElementById('loading-progress-text');
  const friendlyEl = document.getElementById('loading-status-friendly');
  const technicalEl = document.getElementById('loading-status-technical');
  
  if (fill) {
    const clamped = Math.min(100, Math.max(0, percent));
    fill.style.width = clamped + '%';
  }
  
  if (text) {
    text.textContent = Math.min(100, Math.max(0, percent)) + '%';
  }
  
  if (friendlyEl && friendly) {
    friendlyEl.textContent = friendly;
  }
  
  if (technicalEl && technical) {
    technicalEl.textContent = technical;
  }
}

// Define loading steps
function defineLoadingSteps(steps) {
  _loadingSteps = steps;
  _currentStepIndex = 0;
}

// Advance to next loading step
function nextLoadingStep() {
  if (_currentStepIndex < _loadingSteps.length) {
    const step = _loadingSteps[_currentStepIndex];
    const percent = Math.round((_currentStepIndex / _loadingSteps.length) * 100);
    updateLoadingProgress(percent, step.label, step.technical);
    _currentStepIndex++;
    return step;
  }
  return null;
}

// Complete loading (100%)
function completeLoading() {
  updateLoadingProgress(100, 'Done! ✨', 'All systems ready');
  // Hide loading screen after a brief moment
  setTimeout(hideLoadingScreen, 300);
}

// Show loading error
function showLoadingError(friendly, technical) {
  const errorEl = document.getElementById('loading-error');
  const friendlyEl = document.getElementById('loading-error-friendly');
  const technicalEl = document.getElementById('loading-error-technical');
  const retryBtn = document.getElementById('loading-retry-btn');
  
  if (errorEl) {
    errorEl.classList.add('show');
  }
  
  if (friendlyEl) {
    friendlyEl.textContent = friendly || 'Something went wrong';
  }
  
  if (technicalEl) {
    technicalEl.textContent = technical || 'Unknown error';
  }
  
  if (retryBtn) {
    retryBtn.classList.add('show');
  }
  
  // Turn progress bar red
  const fill = document.getElementById('loading-progress-fill');
  if (fill) {
    fill.style.background = 'var(--danger)';
  }
}

// Hide loading error
function hideLoadingError() {
  const errorEl = document.getElementById('loading-error');
  const retryBtn = document.getElementById('loading-retry-btn');
  
  if (errorEl) {
    errorEl.classList.remove('show');
  }
  
  if (retryBtn) {
    retryBtn.classList.remove('show');
  }
  
  // Restore progress bar color
  const fill = document.getElementById('loading-progress-fill');
  if (fill) {
    fill.style.background = 'linear-gradient(90deg, var(--neon), var(--neon2))';
  }
}

// Set retry callback
function setLoadingRetry(callback) {
  _loadingRetryCallback = callback;
}

// Retry loading
function retryLoading() {
  if (typeof _loadingRetryCallback === 'function') {
    hideLoadingError();
    _currentStepIndex = 0;
    _loadingInProgress = true;
    _loadingRetryCallback();
  }
}

// Enable/disable escape key
function setLoadingEscapeEnabled(enabled) {
  _loadingEscapeDisabled = !enabled;
}

// ── TOAST ──
function showToast(msg, type = 'error') {
  const t = document.getElementById('toast');
  if (!t) return;
  
  t.className = 'toast';
  void t.offsetWidth;
  
  t.textContent = msg;
  t.classList.add(type, 'show');
  
  clearTimeout(t._timeout);
  t._timeout = setTimeout(() => {
    t.classList.remove('show');
  }, 2800);
}

// ── NEW YEAR 2027 LOCK + FIRST-VISIT CELEBRATION ──
function isNewYearLaunchWeek(date = new Date()) {
  return date >= new Date(2027, 0, 1) && date < new Date(2027, 0, 8);
}
function playNewYearCelebration(forceTest = false) {
  if (!forceTest && !isNewYearLaunchWeek()) return;
  // Test runs deliberately bypass the date/device guard without changing the
  // real once-per-device marker.
  if (!forceTest) {
    try {
      if (localStorage.getItem(NEW_YEAR_DEVICE_KEY) === '1') return;
      localStorage.setItem(NEW_YEAR_DEVICE_KEY, '1');
    } catch (error) {
      const cookieSeen = document.cookie.split(';').some(item => item.trim() === NEW_YEAR_DEVICE_KEY + '=1');
      if (cookieSeen || window._newYearCelebrationPlayed) return;
      window._newYearCelebrationPlayed = true;
      try {
        document.cookie = NEW_YEAR_DEVICE_KEY + '=1; max-age=31536000; path=/; SameSite=Lax';
      } catch (_) {}
    }
  }
  // Build a transparent, cinematic celebration layer over the live page.
  const overlay = document.createElement('div');
  overlay.className = 'ny-celebration';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');

  const atmosphere = document.createElement('div');
  atmosphere.className = 'ny-atmosphere';
  const fireworks = document.createElement('div');
  fireworks.className = 'ny-fireworks';
  for (let i = 0; i < 4; i++) {
    const burst = document.createElement('span');
    burst.className = 'ny-firework';
    burst.style.setProperty('--x', [16, 82, 27, 73][i] + '%');
    burst.style.setProperty('--y', [25, 22, 68, 72][i] + '%');
    burst.style.setProperty('--fire-delay', (i * .42) + 's');
    burst.style.setProperty('--fire-scale', (0.72 + Math.random() * .55).toFixed(2));
    fireworks.appendChild(burst);
  }

  const confetti = document.createElement('div');
  confetti.className = 'ny-confetti';
  for (let i = 0; i < 76; i++) {
    const piece = document.createElement('span');
    piece.className = 'ny-confetti-piece';
    piece.style.setProperty('--left', Math.random() * 100 + '%');
    piece.style.setProperty('--delay', (Math.random() * 2.1) + 's');
    piece.style.setProperty('--duration', (3.1 + Math.random() * 2.8) + 's');
    piece.style.setProperty('--spin', (Math.random() * 1080 - 540) + 'deg');
    piece.style.setProperty('--sway', (Math.random() * 130 - 65) + 'px');
    confetti.appendChild(piece);
  }

  const card = document.createElement('div');
  card.className = 'ny-celebration-card';
  card.innerHTML = '<div class="ny-celebration-kicker"><span></span> NETBASHI PRESENTS <span></span></div>'
    + '<div class="ny-year-wrap"><div class="ny-year-shadow" aria-hidden="true">2027</div><div class="ny-year">2027</div></div>'
    + '<div class="ny-message">A whole new chapter.</div>'
    + '<div class="ny-submessage">Happy New Year — let’s make it unforgettable.</div>'
    + '<div class="ny-celebration-signoff">NEW YEAR · NEW CONNECTIONS · SAME COMMUNITY</div>';

  overlay.append(atmosphere, fireworks, confetti, card);
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('is-visible'));
  setTimeout(() => {
    overlay.classList.remove('is-visible');
    overlay.classList.add('is-leaving');
    setTimeout(() => overlay.remove(), 900);
  }, 6800);
}
// TEMPORARY QA ONLY: skip the release lock and force the celebration.
function testNewYearExperience() {
  const lock = document.getElementById('new-year-lock');
  if (lock) {
    clearInterval(lock._countdownInterval);
    lock.remove();
  }
  document.documentElement.classList.remove('new-year-locked');
  document.querySelectorAll('.ny-celebration').forEach(node => node.remove());
  playNewYearCelebration(true);
}
window.testNewYearExperience = testNewYearExperience;

function initNewYearExperience() {
  if (Date.now() < NEW_YEAR_UNLOCK_AT) {
    const lock = document.createElement('section');
    lock.id = 'new-year-lock';
    lock.className = 'ny-lock-screen';
    lock.setAttribute('role', 'dialog');
    lock.setAttribute('aria-modal', 'true');
    lock.setAttribute('aria-label', 'NETBASHI New Year release countdown');
    lock.innerHTML = '<div class="ny-lock-glow"></div><div class="ny-lock-content">'
      + '<div class="ny-lock-poppers" aria-hidden="true">🎉 🎊 🎉</div>'
      + '<div class="ny-lock-brand">NETBASHI</div>'
      + '<div class="ny-lock-kicker">THE NEW YEAR IS ALMOST HERE</div>'
      + '<h1>2027</h1>'
      + '<p class="ny-lock-copy">A new chapter. A new community. Your network, your space.</p>'
      + '<div class="ny-countdown"><div><strong data-ny-days>00</strong><span>Days</span></div>'
      + '<div><strong data-ny-hours>00</strong><span>Hours</span></div>'
      + '<div><strong data-ny-minutes>00</strong><span>Minutes</span></div>'
      + '<div><strong data-ny-seconds>00</strong><span>Seconds</span></div></div>'
      + '<div class="ny-lock-status"><span class="ny-live-dot"></span> Unlocks at your local midnight</div>'
      + '<div class="ny-lock-foot">Until then, the network is getting ready.</div>'
      + '<button type="button" class="ny-test-unlock" onclick="window.testNewYearExperience()">TEST: Skip lock &amp; preview celebration</button></div>';
    document.body.appendChild(lock);
    const update = () => {
      const remaining = Math.max(0, NEW_YEAR_UNLOCK_AT - Date.now());
      const total = Math.floor(remaining / 1000);
      const values = { days: Math.floor(total / 86400), hours: Math.floor(total % 86400 / 3600), minutes: Math.floor(total % 3600 / 60), seconds: total % 60 };
      Object.entries(values).forEach(([key, value]) => {
        const node = lock.querySelector('[data-ny-' + key + ']');
        if (node) node.textContent = String(value).padStart(2, '0');
      });
      if (remaining <= 0) {
        clearInterval(lock._countdownInterval);
        lock.classList.add('is-unlocking');
        setTimeout(() => {
          lock.remove();
          document.documentElement.classList.remove('new-year-locked');
          playNewYearCelebration();
        }, 950);
      }
    };
    update();
    lock._countdownInterval = setInterval(update, 1000);
    return;
  }
  document.documentElement.classList.remove('new-year-locked');
  playNewYearCelebration();
}

// ── TIME HELPERS ──
function timeAgo(ts) {
  if (!ts) return 'never';
  const d = Math.floor((Date.now() - new Date(ts)) / 1000);
  if (d < 60) return 'just now';
  if (d < 3600) return Math.floor(d / 60) + 'm ago';
  if (d < 86400) return Math.floor(d / 3600) + 'h ago';
  if (d < 604800) return Math.floor(d / 86400) + 'd ago';
  return Math.floor(d / 604800) + 'w ago';
}

function getAccountTimeZone() {
  const fallback = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const zone = window.accountTimezone || fallback;
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return zone; }
  catch (e) { return fallback; }
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: getAccountTimeZone() });
}

function formatDate(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const zone = getAccountTimeZone();
  const key = value => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
    const part = type => parts.find(item => item.type === type)?.value || '00';
    return part('year') + '-' + part('month') + '-' + part('day');
  };
  const today = key(new Date());
  const date = key(d);
  const [year, month, day] = today.split('-').map(Number);
  const yesterdayDate = new Date(Date.UTC(year, month - 1, day - 1));
  const yesterday = yesterdayDate.toISOString().slice(0, 10);
  if (date === today) return 'Today';
  if (date === yesterday) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric', timeZone: zone });
}

// ── ESCAPE HTML ──
function escapeHTML(s) {
  if (!s) return '';
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return String(s).replace(/[&<>"']/g, m => map[m]);
}

// ── DROPDOWN ──
function toggleDropdown() {
  const chip = document.getElementById('profile-chip');
  const dd = document.getElementById('profile-dropdown');
  if (!chip || !dd) return;
  
  const open = dd.classList.contains('open');
  dd.classList.toggle('open', !open);
  chip.classList.toggle('open', !open);
}

// ── LOGOUT ──
async function logout() {
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
      // If global sign-out cannot reach Auth, still end this browser's session.
      const { error: localError } = await supabaseClient.auth.signOut({ scope: 'local' });
      if (localError) throw localError;
      console.warn('Global sign-out failed; local session was cleared:', error);
    }
    currentUser = null;
    localStorage.removeItem('cesc_last_post_time');
    window.location.replace(appPath('/login'));
  } catch (error) {
    console.error('Sign out failed:', error);
    showToast('Could not sign out. Check your connection and try again.', 'error');
  }
}

// ── FORCE UPDATE ──
// Clears SW caches + reloads the page with fresh assets.
async function forceUpdate() {
  try {
    // Unregister all service workers
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }

    // Clear all caches
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }

    showToast('Cleared cache. Reloading…', 'success');
    setTimeout(() => {
      window.location.reload(true);
    }, 600);
  } catch (e) {
    console.error('Force update failed:', e);
    showToast('Update failed — try reloading manually', 'error');
  }
}

// ── SIDEBAR TOGGLE (MOBILE ONLY) ──
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  if (!sidebar) return;
  
  // Only works on mobile
  if (window.innerWidth > 768) return;
  
  // On mobile, use the slide-in/out logic
  sidebar.classList.toggle('open');
  if (overlay) overlay.classList.toggle('show');
  
  const isOpen = sidebar.classList.contains('open');
  localStorage.setItem('cesc_sidebar_open', isOpen ? 'true' : 'false');
}

// ── SIDEBAR EXPAND TOGGLE (DESKTOP) ──
// Toggles the .expanded class on the sidebar. Persists choice in localStorage.
// Does NOT interfere with the mobile off-canvas sidebar.
function toggleSidebarExpand() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  
  const isExpanded = sidebar.classList.toggle('expanded');
  localStorage.setItem('cesc_sidebar_expanded', isExpanded ? 'true' : 'false');
}

// Restore the sidebar expanded state on desktop page load.
// Should be called on DOM ready (auto-called at bottom of this file).
function initSidebarExpand() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  
  // Only apply on desktop — mobile uses the off-canvas drawer
  if (window.innerWidth <= 768) {
    sidebar.classList.remove('expanded');
    return;
  }
  
  const saved = localStorage.getItem('cesc_sidebar_expanded');
  if (saved === 'true') {
    sidebar.classList.add('expanded');
  } else {
    sidebar.classList.remove('expanded');
  }
}

// ── DOWNBAR MORE TOGGLE (MOBILE) ──
function toggleDownbarMore() {
  const more = document.getElementById('downbar-more');
  const overlay = document.getElementById('downbar-overlay');
  
  if (!more) return;
  
  isDownbarMoreOpen = !isDownbarMoreOpen;
  
  if (isDownbarMoreOpen) {
    more.classList.add('open');
    if (overlay) {
      overlay.classList.add('show');
      overlay.style.display = 'block';
    }
    document.body.style.overflow = 'hidden';
  } else {
    more.classList.remove('open');
    if (overlay) {
      overlay.classList.remove('show');
      overlay.style.display = 'none';
    }
    document.body.style.overflow = '';
  }
}

// ── CLOSE DOWNBAR MORE ──
function closeDownbarMore() {
  if (!isDownbarMoreOpen) return;
  
  const more = document.getElementById('downbar-more');
  const overlay = document.getElementById('downbar-overlay');
  
  isDownbarMoreOpen = false;
  more.classList.remove('open');
  if (overlay) {
    overlay.classList.remove('show');
    overlay.style.display = 'none';
  }
  document.body.style.overflow = '';
}

// ── ONLINE COUNT ──
async function loadOnlineCount() {
  try {
    const { data: count, error } = await supabaseClient.rpc('get_visible_online_count');
    if (error) throw error;
    
    const el = document.getElementById('online-count');
    if (el) {
      const prev = el.textContent;
      el.textContent = count ?? 0;
      if (prev !== el.textContent) {
        el.style.transition = 'transform 0.3s';
        el.style.transform = 'scale(1.3)';
        setTimeout(() => { el.style.transform = 'scale(1)'; }, 300);
      }
    }
    
    // Update header online count
    const headerCount = document.querySelector('.online-count-number');
    if (headerCount) headerCount.textContent = count ?? 0;
  } catch (e) {
    console.error('Error loading online count:', e);
    const el = document.getElementById('online-count');
    const headerCount = document.querySelector('.online-count-number');
    if (el) el.textContent = '—';
    if (headerCount) headerCount.textContent = '—';
  }
}

// ── NOTIFICATION COUNT ──
async function loadNotifCount() {
  const userId = session?.user?.id;
  if (!userId) return;
  try {
    const { count, error } = await supabaseClient
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', userId)
      .eq('is_read', false);
    if (error) throw error;

    const unread = count || 0;
    const label = unread > 99 ? '99+' : String(unread);
    ['notif-badge', 'notif-nav-badge', 'downbar-more-notif-badge'].forEach(id => {
      const badge = document.getElementById(id);
      if (!badge) return;
      badge.textContent = label;
      badge.classList.toggle('show', unread > 0);
    });
  } catch (e) {
    console.error('Error loading notification count:', e);
  }
}

function setupNotificationRealtime() {
  const userId = session?.user?.id;
  if (!userId) return;
  if (notificationRealtimeChannel) {
    supabaseClient.removeChannel(notificationRealtimeChannel);
    notificationRealtimeChannel = null;
  }
  notificationRealtimeChannel = supabaseClient
    .channel('global-notifications-' + userId)
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'notifications',
      filter: 'recipient_id=eq.' + userId
    }, () => { loadNotifCount(); })
    .subscribe(status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('Notification realtime status:', status);
      }
    });
}

// ── CHAT UNREAD COUNT (global, across all pages) ──
// Counts how many CONVERSATIONS have unread messages, not total messages.
// Includes: DMs + GCs + Global chat.
// Updates every chat badge in the DOM.
async function loadChatUnreadCount() {
  if (!session?.user?.id) return;
  const myId = session.user.id;
  try {
    const { data: memberships, error } = await supabaseClient
      .from('conversation_participants')
      .select('conversation_id,last_read_at,conversations(id,is_group)')
      .eq('user_id', myId);
    if (error) throw error;
    const rows = (memberships || []).filter(row => row.conversations?.id);
    if (!rows.length) { updateChatBadges(0); return; }
    const checks = await Promise.all(rows.map(async row => {
      let query = supabaseClient.from('messages').select('id')
        .eq('conversation_id', row.conversation_id).neq('sender_id', myId)
        .order('created_at', { ascending: false }).limit(1);
      if (row.last_read_at) query = query.gt('created_at', row.last_read_at);
      const { data, error: queryError } = await query;
      if (queryError) throw queryError;
      return !!data?.length;
    }));
    updateChatBadges(checks.filter(Boolean).length);
  } catch (error) { console.error('loadChatUnreadCount:', error); }
}

// Update all chat badges in the DOM
function updateChatBadges(count) {
  const label = count > 99 ? '99+' : (count > 0 ? String(count) : '');
  const els = [
    document.getElementById('chat-nav-badge'),
    document.getElementById('downbar-chat-badge'),
    document.getElementById('downbar-more-chat-badge'),
  ];

  els.forEach(el => {
    if (!el) return;
    if (count > 0) {
      el.textContent = label;
      el.classList.add('show');
    } else {
      el.textContent = '0';
      el.classList.remove('show');
    }
  });
}

// ── CHAT UNREAD REALTIME SUBSCRIPTION ──
// One subscription per page load. Tear down on unload.
let _chatUnreadChannel = null;
let _chatUnreadDebounce = null;

function startChatUnreadRealtime() {
  if (!session) return;
  if (_chatUnreadChannel) return; // already running

  const scheduleRefresh = () => {
    if (_chatUnreadDebounce) clearTimeout(_chatUnreadDebounce);
    _chatUnreadDebounce = setTimeout(() => {
      _chatUnreadDebounce = null;
      loadChatUnreadCount();
    }, 500);
  };

  try {
    _chatUnreadChannel = supabaseClient
      .channel('global-chat-unread')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, scheduleRefresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversation_participants', filter: `user_id=eq.${session.user.id}` }, scheduleRefresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_participants', filter: `user_id=eq.${session.user.id}` }, scheduleRefresh)
      .subscribe();
  } catch (e) {
    console.error('startChatUnreadRealtime:', e);
  }
}

function stopChatUnreadRealtime() {
  if (_chatUnreadChannel) {
    supabaseClient.removeChannel(_chatUnreadChannel);
    _chatUnreadChannel = null;
  }
  if (_chatUnreadDebounce) {
    clearTimeout(_chatUnreadDebounce);
    _chatUnreadDebounce = null;
  }
}

// ── QUARK BALANCE IN DROPDOWN ──
async function loadQuarkBalance() {
  if (!session) return;
  try {
    const { data, error } = await supabaseClient.rpc('get_my_credits');
    if (error || !data || !data.ok) return;

    const el = document.getElementById('dd-quark-balance');
    if (el) {
      el.textContent = data.balance + ' QUARK';
    }
  } catch (e) {
    console.error('loadQuarkBalance:', e);
  }
}

// ── DAILY LOGIN QUARK CLAIM ──
// Runs once per page load. Idempotent server-side.
// Only shows a toast on the feed page (so it doesn't spam every page).
async function claimDailyLoginQuarks() {
  if (!session) return;
  try {
    const { data, error } = await supabaseClient.rpc('claim_daily_login');
    if (error) {
      console.error('claim_daily_login error:', error);
      return;
    }

    if (data && data.ok) {
      // Refresh the Quark balance shown in the dropdown
      await loadQuarkBalance();

      // Toast only on the feed page
      const isFeed = window.location.pathname === '/' || window.location.pathname === '/index.html';
      if (isFeed) {
        showToast(`+10 QUARK claimed · ${data.balance} total`, 'success');
      }
    }
    // If already claimed today, stay silent.
  } catch (e) {
    console.error('claimDailyLoginQuarks exception:', e);
  }
}

// ── AVATAR BUILDER ──
function buildAvatar(username, pfpUrl, size = 40, cls = '') {
  const div = document.createElement('div');
  div.className = cls || 'avatar';
  div.style.width = size + 'px';
  div.style.height = size + 'px';
  div.style.flexShrink = '0';
  div.style.position = 'relative';
  div.style.overflow = 'hidden';
  div.style.borderRadius = '50%';
  div.style.background = 'linear-gradient(135deg, var(--neon), var(--neon2))';
  div.style.display = 'flex';
  div.style.alignItems = 'center';
  div.style.justifyContent = 'center';
  div.style.fontWeight = '800';
  div.style.color = '#000';
  div.style.fontSize = (size * 0.4) + 'px';
  
  const span = document.createElement('span');
  span.textContent = (username?.[0] || '?').toUpperCase();
  span.style.position = 'relative';
  span.style.zIndex = '1';
  div.appendChild(span);
  
  // Resolve the pfp url from cache if not passed in
  const url = pfpUrl || pfpCache[username] || null;
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = username || 'avatar';
    img.style.position = 'absolute';
    img.style.inset = '0';
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    img.style.display = 'none';
    img.style.borderRadius = '50%';
    img.loading = 'eager';           // ← load immediately (was lazy)
    img.decoding = 'async';
    img.onload = () => {
      img.style.display = 'block';
      span.style.display = 'none';
      img.classList.add('loaded');
    };
    img.onerror = () => {
      img.remove();
      span.style.display = '';
    };
    div.appendChild(img);
  }
  return div;
}

async function loadPfpCache() {
  try {
    const { data } = await supabaseClient.from('profiles').select('username, pfp_url');
    if (data) {
      data.forEach(p => {
        // Cache even null values so we know we checked already
        pfpCache[p.username] = p.pfp_url || null;
      });
    }
  } catch (e) {
    console.error('Error loading PFP cache:', e);
  }
}

async function loadAccountPreferencesForSession() {
  if (!session?.user?.id) return null;
  try {
    const { data, error } = await supabaseClient
      .from('user_preferences')
      .select('language, theme, theme_family, timezone, show_online_status, allow_message_requests')
      .eq('user_id', session.user.id)
      .maybeSingle();
    if (error) throw error;
    if ((data?.theme === 'dark' || data?.theme === 'light') && typeof window.applyTheme === 'function') {
      const current = typeof window.getCurrentTheme === 'function' ? window.getCurrentTheme() : null;
      window.applyTheme(data?.theme_family || current?.id || 'nebula', data.theme);
    }
    window.accountLanguage = data?.language === 'bn' ? 'bn' : 'en';
    window.accountTimezone = data?.timezone || 'Asia/Dhaka';
    window.accountShowOnlineStatus = data?.show_online_status !== false;
    window.accountAllowMessageRequests = data?.allow_message_requests !== false;
    return data || null;
  } catch (e) {
    console.error('Could not load account preferences:', e);
    return null;
  }
}

// ── AUTH INIT ──
async function initAuth() {
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    console.error('Error restoring auth session:', error);
    throw new Error('Your session could not be restored. Check your connection and retry.');
  }
  session = data?.session || null;
  if (!session) {
    window.location.replace(appPath('/login'));
    return null;
  }
  return session;
}

async function loadUserProfile() {
  if (!session?.user?.id) {
    throw new Error('A signed-in account is required to load the profile.');
  }
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle();
  if (error) {
    console.error('Error loading user profile:', error);
    throw new Error('Your profile could not be loaded. Check your connection and retry.');
  }
  if (!data) {
    console.error('Profile row is missing for authenticated user:', session.user.id);
    throw new Error('Your account profile is not available yet. Please retry or contact support.');
  }
  currentUser = data;
  return data;
}

function updateUserUI(profile) {
  if (!profile) return;
  const displayName = profile.display_name || profile.username || 'you';
  const rawName = profile.username || 'you';
  
  const elements = {
    'chip-name': displayName,
    'chip-initial': rawName[0].toUpperCase(),
    'dd-name': displayName,
    'sidebar-user': displayName,
    'compose-name': displayName,
    'compose-initial': rawName[0].toUpperCase(),
    'welcome-name': displayName,
  };
  
  Object.entries(elements).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });
  
  if (profile.pfp_url) {
    ['chip-av', 'compose-av'].forEach(id => {
      const av = document.getElementById(id);
      if (!av) return;
      const initial = av.querySelector('span');
      const existingImg = av.querySelector('img');
      if (existingImg) existingImg.remove();
      
      const img = document.createElement('img');
      img.src = profile.pfp_url;
      img.loading = 'lazy';
      img.onload = () => {
        img.style.display = 'block';
        img.classList.add('loaded');
        if (initial) initial.style.display = 'none';
      };
      img.onerror = () => img.remove();
      av.appendChild(img);
    });
  }

    // Streak in dropdown
  const ddStreak = document.getElementById('dd-streak-count');
  if (ddStreak && profile.streak !== undefined) {
    ddStreak.textContent = profile.streak || 0;
  }

  // Staff-only moderation entry point. The database still enforces every permission.
  const staffRoles = Array.isArray(profile.roles) ? profile.roles : [];
  const canModerate = staffRoles.some(role => ['owner','admin','moderator'].includes(role));
  if (canModerate) {
    const sidebarNav = document.querySelector('#sidebar .sidebar-nav-scroll');
    if (sidebarNav && !document.getElementById('moderation-nav-link')) {
      const link = document.createElement('a');
      link.id = 'moderation-nav-link';
      link.href = appPath('/moderation');
      link.className = 'nav-item' + (getActivePageKey() === 'moderation' ? ' active' : '');
      link.innerHTML = '<span class="nav-icon"><i class="fas fa-shield-halved"></i></span><span class="nav-label-text">Moderation</span>';
      sidebarNav.appendChild(link);
    }
    const moreGrid = document.querySelector('#downbar-more .downbar-more-grid');
    if (moreGrid && !document.getElementById('moderation-downbar-link')) {
      const link = document.createElement('a');
      link.id = 'moderation-downbar-link';
      link.href = appPath('/moderation');
      link.className = 'downbar-more-item' + (getActivePageKey() === 'moderation' ? ' active' : '');
      link.innerHTML = '<span class="downbar-more-icon"><i class="fas fa-shield-halved"></i></span><span class="downbar-more-label">Moderation</span>';
      moreGrid.appendChild(link);
    }
  }
}

// ── UPDATE LAST SEEN / PRESENCE ──
let _lastSeenUpdate = 0;

async function updateLastSeen() {
  if (!session || document.visibilityState === 'hidden') return;
  const now = Date.now();
  if (now - _lastSeenUpdate < 10000) return;
  _lastSeenUpdate = now;
  try {
    const { data, error } = await supabaseClient.rpc('update_my_presence');
    if (error) throw error;
    if (!data?.ok) throw new Error(data?.error || 'Presence update was rejected');
  } catch (e) {
    _lastSeenUpdate = 0;
    console.error('Error updating presence:', e);
  }
}

// ── STREAK UPDATE (server-side, account-timezone aware) ──
async function updateStreak() {
  if (!session || !currentUser) return;
  try {
    const { data, error } = await supabaseClient.rpc('update_my_streak');
    if (error) throw error;
    if (!data?.ok) throw new Error(data?.error || 'Streak update was rejected');
    currentUser.streak = Number(data.streak) || 0;
    currentUser.last_active_date = data.last_active_date || currentUser.last_active_date;
    if (Number(data.bonus) > 0) {
      showToast(`🔥 ${currentUser.streak}-day streak! +${data.bonus} QUARK`, 'success');
      await loadQuarkBalance();
    }
    const streakEl = document.getElementById('dd-streak-count');
    if (streakEl) streakEl.textContent = currentUser.streak;
  } catch (e) {
    console.error('Error updating streak:', e);
  }
}

// ── DEBOUNCE ──
function debounce(fn, delay = 300) {
  let timer;
  return function(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

// ── THROTTLE ──
function throttle(fn, limit = 300) {
  let inThrottle = false;
  return function(...args) {
    if (!inThrottle) {
      fn.apply(this, args);
      inThrottle = true;
      setTimeout(() => { inThrottle = false; }, limit);
    }
  };
}

// ── BACKGROUND TASKS ──
let _backgroundInterval = null;
let _lastQuarkBalanceRefresh = 0;

function startBackgroundTasks() {
  if (_backgroundInterval) return;
  
  // Run immediately
  if (session) {
    updateLastSeen();
    loadOnlineCount();
    loadNotifCount();
    loadQuarkBalance();
    loadChatUnreadCount();
    startChatUnreadRealtime();
  }
  
  // Presence heartbeat and lightweight account refreshes.
  _backgroundInterval = setInterval(() => {
    if (!session || document.visibilityState === 'hidden') return;
    updateLastSeen();
    loadOnlineCount();
    loadNotifCount();
    loadChatUnreadCount();
    if (Date.now() - _lastQuarkBalanceRefresh >= 30000) {
      _lastQuarkBalanceRefresh = Date.now();
      loadQuarkBalance();
    }
  }, 10000);
}

function stopBackgroundTasks() {
  if (_backgroundInterval) {
    clearInterval(_backgroundInterval);
    _backgroundInterval = null;
  }
}

// ── PAGE INIT WRAPPER ──
async function initPage(pageInitFn){
 if(_loadingInProgress)return;_loadingInProgress=true;showLoadingScreen();
 setLoadingRetry(()=>{_loadingInProgress=true;_currentStepIndex=0;initPage(pageInitFn);});setLoadingEscapeEnabled(true);
 try{
  nextLoadingStep();if(typeof window.initTheme==='function')window.initTheme();
  nextLoadingStep();const {data,error}=await supabaseClient.auth.getSession();if(error)throw error;
  session=data?.session||null;window.isGuestMode=!session;
  const pageKey=getActivePageKey();
  if(!session&&!GUEST_ALLOWED_PAGES.has(pageKey)){_loadingInProgress=false;window.location.replace(appPath('/login'));return;}
  if(!session){
   currentUser=null;document.body.classList.add('guest-view');
   if(window.initGuestTheme)window.initGuestTheme();
   injectNav();
   if(typeof pageInitFn==='function')await pageInitFn();
   hideLoadingScreen();_loadingInProgress=false;return;
  }
  document.body.classList.remove('guest-view');injectNav();
  await loadAccountPreferencesForSession();nextLoadingStep();
  const profile=await loadUserProfile();
  if(profile){
   const isOnboardingPage=/(^|\/)onboarding(?:\.html)?$/.test(window.location.pathname);
   if(!profile.onboarding_completed_at&&!isOnboardingPage){_loadingInProgress=false;window.location.replace(appPath('/onboarding'));return;}
   updateUserUI(profile);try{await updateStreak();}catch(e){console.error('updateStreak failed:',e);}
   if(!window.location.pathname.endsWith('/timeout.html')){
    try{await supabaseClient.rpc('check_and_clear_my_timeout');}catch(e){console.error(e);}
    const rechecked=await loadUserProfile();if(rechecked&&rechecked.is_timed_out){_loadingInProgress=false;window.location.replace(appPath('/timeout'));return;}
   }
   try{await claimDailyLoginQuarks();}catch(e){console.error(e);}
  }
  nextLoadingStep();await loadPfpCache();if(typeof pageInitFn==='function')await pageInitFn();
  nextLoadingStep();startBackgroundTasks();nextLoadingStep();
  await Promise.all([loadOnlineCount(),loadNotifCount(),loadChatUnreadCount()]);setupNotificationRealtime();
  nextLoadingStep();try{if(window.Ads?.init)await window.Ads.init();const a=document.getElementById('loading-ad-slot');if(a&&window.Ads?.mountLoadingSlot)window.Ads.mountLoadingSlot(a);const b=document.getElementById('sidebar-ad-slot');if(b&&window.Ads?.mountSidebarSlot)window.Ads.mountSidebarSlot(b);const d=document.getElementById('downbar-ad-slot');if(d&&window.Ads?.mountDownbarSlot)window.Ads.mountDownbarSlot(d);}catch(e){console.log('[Ads init exception]',e);}
  nextLoadingStep();completeLoading();_loadingInProgress=false;
  try{if(window.Ads?.reRenderAll)setTimeout(()=>{try{window.Ads.reRenderAll();}catch(e){}},200);}catch(e){}
 }catch(error){console.error('Loading error:',error);_loadingInProgress=false;showLoadingError(error.friendly||'Something went wrong',error.technical||error.message||'Unknown error');}
}
function showGuestGate(feature){
 let modal=document.getElementById('guest-gate-modal');
 if(!modal){modal=document.createElement('div');modal.id='guest-gate-modal';modal.className='guest-gate-modal';modal.innerHTML='<div class="guest-gate-card" role="dialog" aria-modal="true" aria-labelledby="guest-gate-title"><button type="button" class="guest-gate-close" aria-label="Close">×</button><div class="guest-gate-icon"><i class="fas fa-lock"></i></div><h2 id="guest-gate-title">Sign in required</h2><p class="guest-gate-message"></p><div class="guest-gate-actions"><a href="'+appPath('/login')+'" class="guest-gate-primary">Sign in</a><a href="'+appPath('/login')+'?mode=signup" class="guest-gate-secondary">Create account</a></div></div>';document.body.appendChild(modal);modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('.guest-gate-close'))modal.classList.remove('show');});}
 modal.querySelector('.guest-gate-message').textContent=(feature||'This feature')+' is available after you sign in.';modal.classList.add('show');
}
document.addEventListener('click',e=>{
 if(!window.isGuestMode)return;
 const gate=e.target.closest('[data-guest-gate]');
 const link=e.target.closest('a[href]');
 const href=link?.getAttribute('href')||'';
 const path=href.split('?')[0].split('#')[0].toLowerCase();
 const restricted=['chat','games','wallet','settings','notifications','moderation'].some(route=>path.endsWith('/'+route+'.html')||path.endsWith('/'+route));
 if(gate||restricted){
  e.preventDefault();e.stopImmediatePropagation();
  showGuestGate(gate?.dataset.guestGate||(href.match(/(chat|games|wallet|settings|notifications|moderation)/i)||[])[0]||'This feature');
 }
},true);
window.showGuestGate=showGuestGate;window.requireSignIn=feature=>{if(!window.isGuestMode)return true;showGuestGate(feature);return false;};
// ── CLICK OUTSIDE HANDLER ──
document.addEventListener('click', e => {
  // Close dropdown
  const chip = document.getElementById('profile-chip');
  const dd = document.getElementById('profile-dropdown');
  if (chip && !chip.contains(e.target)) {
    dd?.classList.remove('open');
    chip.classList.remove('open');
  }
  
  // Close sidebar overlay on mobile
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  const mobileMenu = document.querySelector('.mobile-menu');
  
  if (window.innerWidth <= 768 && 
      sidebar?.classList.contains('open') && 
      overlay?.contains(e.target) &&
      !sidebar.contains(e.target) &&
      !mobileMenu?.contains(e.target)) {
    toggleSidebar();
  }
  
  // Close downbar more when clicking outside
  if (isDownbarMoreOpen) {
    const more = document.getElementById('downbar-more');
    const overlay = document.getElementById('downbar-overlay');
    const moreBtn = document.querySelector('.downbar-item.more-btn');
    
    if (overlay && overlay.contains(e.target) && !moreBtn?.contains(e.target)) {
      closeDownbarMore();
    }
  }
});

// ── KEYBOARD SHORTCUTS ──
document.addEventListener('keydown', e => {
  // ESC key closes downbar more
  if (e.key === 'Escape' && isDownbarMoreOpen) {
    closeDownbarMore();
  }
  
  // ESC key FORCE HIDE loading screen (debug only)
  if (e.key === 'Escape' && _loadingInProgress && !_loadingEscapeDisabled) {
    console.log('🔑 ESC pressed - force hiding loading screen (debug)');
    hideLoadingScreen();
    _loadingInProgress = false;
  }
});

// ── WINDOW RESIZE HANDLER ──
let resizeTimeout;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimeout);
  resizeTimeout = setTimeout(() => {
    // Close downbar more if open
    if (isDownbarMoreOpen) {
      closeDownbarMore();
    }
    
    // Close mobile sidebar overlay if screen becomes desktop
    if (window.innerWidth > 768) {
      const sidebar = document.getElementById('sidebar');
      const overlay = document.getElementById('sidebar-overlay');
      if (sidebar) sidebar.classList.remove('open');
      if (overlay) overlay.classList.remove('show');
    }
    
    // Re-apply desktop sidebar expansion state on breakpoint changes
    initSidebarExpand();
  }, 250);
});

// ── EXPOSE EVERYTHING TO WINDOW ──
Object.defineProperty(window, 'session', {
  get: function() { return session; },
  set: function(val) { session = val; }
});

Object.defineProperty(window, 'currentUser', {
  get: function() { return currentUser; },
  set: function(val) { currentUser = val; }
});

window.supabaseClient = supabaseClient;
window.pfpCache = pfpCache;
window.showToast = showToast;
window.timeAgo = timeAgo;
window.formatTime = formatTime;
window.formatDate = formatDate;
window.escapeHTML = escapeHTML;
window.toggleDropdown = toggleDropdown;
window.logout = logout;
window.forceUpdate = forceUpdate;
window.toggleSidebar = toggleSidebar;
window.toggleSidebarExpand = toggleSidebarExpand;
window.injectNav = injectNav;
window.getActivePageKey = getActivePageKey;
window.toggleDownbarMore = toggleDownbarMore;
window.closeDownbarMore = closeDownbarMore;
window.loadChatUnreadCount = loadChatUnreadCount;
window.updateChatBadges = updateChatBadges;
window.startChatUnreadRealtime = startChatUnreadRealtime;
window.stopChatUnreadRealtime = stopChatUnreadRealtime;
window.loadQuarkBalance = loadQuarkBalance;
window.loadCEINBalance = loadQuarkBalance;
window.claimDailyLoginQuarks = claimDailyLoginQuarks;
window.claimDailyLoginCEIN = claimDailyLoginQuarks;
window.buildAvatar = buildAvatar;
window.loadPfpCache = loadPfpCache;
window.initAuth = initAuth;
window.loadUserProfile = loadUserProfile;
window.updateUserUI = updateUserUI;
window.updateLastSeen = updateLastSeen;
window.updateStreak = updateStreak;
window.debounce = debounce;
window.throttle = throttle;
window.startBackgroundTasks = startBackgroundTasks;
window.stopBackgroundTasks = stopBackgroundTasks;
window.initPage = initPage;
window.showLoadingScreen = showLoadingScreen;
window.hideLoadingScreen = hideLoadingScreen;
window.updateLoadingProgress = updateLoadingProgress;
window.defineLoadingSteps = defineLoadingSteps;
window.nextLoadingStep = nextLoadingStep;
window.completeLoading = completeLoading;
window.showLoadingError = showLoadingError;
window.hideLoadingError = hideLoadingError;
window.setLoadingRetry = setLoadingRetry;
window.retryLoading = retryLoading;
window.setLoadingEscapeEnabled = setLoadingEscapeEnabled;
window.openQuickReport = openQuickReport;

// ── AUTO-INIT: INJECT NAV + SIDEBAR EXPANSION ──
function _autoInitOnReady() {
  if (typeof injectNav === 'function') injectNav();
  if (typeof initNewYearExperience === 'function') initNewYearExperience();
  if (typeof initSidebarExpand === 'function') initSidebarExpand();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', _autoInitOnReady);
} else {
  _autoInitOnReady();
}

// ── CLEANUP ON UNLOAD ──
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && session) updateLastSeen();
});

window.addEventListener('beforeunload', () => {
  stopChatUnreadRealtime();
});

console.log('✅ shared.js loaded successfully!');
console.log('🔑 Session:', session ? 'Logged in' : 'Not logged in');