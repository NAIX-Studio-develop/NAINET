/* ═══════════════════════════════════════════════════════════
   NAINET — CHAT LOGIC (Phase 1.7)
   Inbox + Global + DMs + Groups + Notes + Receipts + Presence
   + Windowed message loading (20/page) + Typing indicator
   ═══════════════════════════════════════════════════════════ */

// ═══════════════════════════════════════════════════════════
// ── CONSTANTS ──
// ═══════════════════════════════════════════════════════════
const MAX_IMAGE_SIZE = 500 * 1024;
const EDIT_WINDOW_MINUTES = 15;
const LAYOUT_KEY = 'cesc_chat_layout';
const MENTION_SPAM_WINDOW_MS = 60 * 1000;
const MENTION_SPAM_KEY = 'cesc_mention_spam';
const LONG_PRESS_MS = 500;
const GLOBAL_CHAT_SLUG = 'global-chat';
const NOTE_MAX_LEN = 60;
const ONLINE_THRESHOLD_MS = 90 * 1000;
const ACTIVE_STATUS_TICK_MS = 30 * 1000;
const NEAR_BOTTOM_THRESHOLD_PX = 120;
const MSG_PAGE_SIZE = 20;
const SCROLL_TOP_TRIGGER_PX = 60;
const TYPING_THROTTLE_MS = 2000;
const TYPING_EXPIRE_MS = 6000;

const EMOJIS = [
  '😀','😁','😂','🤣','😊','😍','🥰','😘','😜','😝','😛','🤑','🤪','😋','😇','🤗',
  '🤩','🥳','😎','🤓','🧐','😒','😞','😔','😟','😕','🙁','☹️','😣','😖','😫','😩',
  '🥺','😢','😭','😤','🔥','✨','⭐','🌟','💫','❤️','🧡','💛','💚','💙','💜','🖤',
  '💔','💕','💞','💗','💖','💘','💝','🎉','🎊','🎈','🎁','💪','🫶','🤝','👏','🙌',
  '🤘','🖐️','🌺','🌸','🌷','🌹','🌻','🌼','🌿','☘️','🍀','🌴','🌳','🌲','🍂','🍁',
  '🍃','🌵','🌊','🌅','🌄','🌈','🍕','🍔','🌮','🌯','🥗','🍣','🍱','🍜','🍲','🍛',
  '🍦','🍩','🍪','🎂','🧁','☕','🍵','🍺','🍻','🥂','⚽','🏀','🏈','⚾','🎾','🏐',
  '🏉','🎱','🏓','🏸','🎮','🎯','🎳','🎤','🎧','🎼','🎹','🥁','🎺','🎸','📱','💻',
  '⌨️','🖥️','📷','📸','📹','🎬','📺','🎵','📚','📖','✏️','📝','📌','📍','🔗','📎'
];

// ═══════════════════════════════════════════════════════════
// ── STATE ──
// ═══════════════════════════════════════════════════════════
let username = 'user';
let myUserId = null;
let currentDisplayName = '';
let myPfpUrl = null;

let activeChat = null;
let activeChannel = null;
let inboxChannel = null;
let profilesChannel = null;
let activeStatusTicker = null;

let replyTo = null;
let editingId = null;
let editingMsgCreatedAt = null;
let editingImageUrl = null;
let pendingImageFile = null;
let isUploading = false;

let emojiPickerInitialized = false;
let mentionPanelOpen = false;
let mentionMatches = [];
let mentionSelectedIndex = 0;
let mentionQueryStart = -1;
let contextMenuOpen = false;
let longPressTimer = null;
let longPressStartPos = null;

let chatLayout = 'meta';

let notificationPermission = false;
let lastNotificationTime = 0;
const NOTIFICATION_COOLDOWN = 3000;
let pendingNotificationCount = 0;
let pendingNotificationSender = null;
let notificationTimeout = null;
let unreadCount = 0;
let isPageVisible = true;

let badWords = [];

let conversationsCache = [];
let profilesIndex = {};
let currentSearchQuery = '';

// Notes
let notesCache = [];
let notesChannel = null;
let currentViewingNote = null;

// Ads (chat)
let currentChatAd = null;
let currentInboxBottomAd = null;
let chatAdRefreshTimer = null;
let preAdActiveChat = null;
let currentChatAdSlot = null;
let currentChatAdSignature = null;

// ── Windowed message loading ──
let msgWindow = {
  table: null,
  conversationId: null,
  oldestAt: null,
  newestAt: null,
  hasOlder: true,
  loading: false,
};
let _scrollLoaderAttached = false;

// ── Typing indicator ──
let typingTimeout = null;
let lastTypingSent = 0;
let typingChannel = null;
let typingPruneInterval = null;
const typingState = {};

// ── Seen-by (message reads) ──
let messageReadsCache = [];
let readsChannel = null;

// ═══════════════════════════════════════════════════════════
// ── UTILITIES ──
// ═══════════════════════════════════════════════════════════
function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
}
function fmtDate(ts) {
  const d = new Date(ts), today = new Date(), yesterday = new Date();
  yesterday.setDate(yesterday.getDate()-1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month:'long', day:'numeric', year:'numeric' });
}
function fmtRelativeShort(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const diffMs = now - d;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return diffMin + 'm';
  if (diffHr < 24) return diffHr + 'h';
  if (diffDay < 7) return diffDay + 'd';
  return d.toLocaleDateString([], { month:'short', day:'numeric' });
}
function timeAgoShort(ts) {
  if (!ts) return 'never';
  const diffSec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  const m = Math.floor(diffSec / 60);
  if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h ago';
  const d = Math.floor(h / 24);
  if (d < 7) return d + 'd ago';
  const w = Math.floor(d / 7);
  if (w < 4) return w + 'w ago';
  return new Date(ts).toLocaleDateString([], { month:'short', day:'numeric' });
}
function canEditMessage(createdAt) {
  const diffMin = (Date.now() - new Date(createdAt).getTime()) / 60000;
  return diffMin <= EDIT_WINDOW_MINUTES;
}
function dmSlug(a, b) {
  const x = String(a).toLowerCase();
  const y = String(b).toLowerCase();
  return x < y ? `${x}_${y}` : `${y}_${x}`;
}
function dmSlugForMe(otherUsername) {
  return dmSlug(username, otherUsername);
}
function resolveDMOther(convo) {
  if (!convo) return null;
  const my = username.toLowerCase();
  const a = (convo.dm_user_a || '').toLowerCase();
  const b = (convo.dm_user_b || '').toLowerCase();
  if (a && b) return (a === my) ? b : a;
  const parts = (convo.slug || '').split('_');
  return parts.find(p => p !== my) || null;
}
function isUserOnline(uname) {
  if (uname === username) return true;
  const p = profilesIndex[uname];
  if (!p || !p.last_seen) return false;
  return (Date.now() - new Date(p.last_seen).getTime()) < ONLINE_THRESHOLD_MS;
}

// ═══════════════════════════════════════════════════════════
// ── LOADING STEPS ──
// ═══════════════════════════════════════════════════════════
function definePageSteps() {
  defineLoadingSteps([
    { id: 'theme', label: 'Loading theme...', technical: 'Applying saved theme preferences' },
    { id: 'auth', label: 'Connecting...', technical: 'Checking authentication' },
    { id: 'profile', label: 'Loading your profile...', technical: 'Fetching user data' },
    { id: 'pfp', label: 'Loading profile pictures...', technical: 'Caching avatars' },
    { id: 'inbox', label: 'Loading conversations...', technical: 'Fetching chats' },
    { id: 'online', label: 'Loading online users...', technical: 'Counting active users' },
    { id: 'notifs', label: 'Loading notifications...', technical: 'Checking unread count' },
    { id: 'ready', label: 'Ready! ✨', technical: 'Chat ready' }
  ]);
}

// ═══════════════════════════════════════════════════════════
// ── BAD WORD FILTER ──
// ═══════════════════════════════════════════════════════════
async function loadBadWords() {
  try {
    const res = await fetch('/badwords.json', { cache: 'no-cache' });
    if (!res.ok) { badWords = []; return; }
    const data = await res.json();
    if (Array.isArray(data?.words)) {
      badWords = data.words
        .filter(w => typeof w === 'string' && w.trim().length > 0)
        .map(w => w.toLowerCase().trim());
    }
  } catch { badWords = []; }
}
function maskBadWords(text) {
  if (!badWords.length || !text) return text;
  let result = text;
  for (const word of badWords) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'gi');
    result = result.replace(re, m => '*'.repeat(m.length));
  }
  return result;
}

// ═══════════════════════════════════════════════════════════
// ── LAYOUT ──
// ═══════════════════════════════════════════════════════════
function loadChatLayout() {
  const saved = localStorage.getItem(LAYOUT_KEY);
  if (saved === 'discord' || saved === 'meta') {
    chatLayout = saved;
  } else {
    chatLayout = window.innerWidth >= 900 ? 'discord' : 'meta';
    localStorage.setItem(LAYOUT_KEY, chatLayout);
  }
  applyChatLayout();
}
function applyChatLayout() {
  const wrapper = document.getElementById('chat-wrapper');
  if (!wrapper) return;
  wrapper.classList.remove('discord-layout', 'meta-layout');
  wrapper.classList.add(chatLayout + '-layout');
}

// ═══════════════════════════════════════════════════════════
// ── MOBILE VIEW TOGGLE + FULL-SCREEN ──
// ═══════════════════════════════════════════════════════════
function setMobileView(view) {
  const shell = document.getElementById('chat-shell');
  if (!shell) return;
  if (view === 'chat') {
    shell.classList.add('view-chat');
    document.body.classList.add('chat-open');
  } else {
    shell.classList.remove('view-chat');
    document.body.classList.remove('chat-open');
  }
}

// ═══════════════════════════════════════════════════════════
// ── ROUTER ──
// ═══════════════════════════════════════════════════════════
function parseChatRoute() {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('c');
  if (q) return decodeURIComponent(q);
   return null;
}
function pushUrl(slug) {
  const newPath = slug ? `chat.html?c=${encodeURIComponent(slug)}` : 'chat.html';
  if (window.location.pathname + window.location.search !== newPath) {
    history.pushState({ slug }, '', newPath);
  }
}
async function navigateTo(slug, hintUsername) {
  await openChatBySlug(slug, hintUsername);
}
window.addEventListener('popstate', () => {
  const slug = parseChatRoute();
  if (slug) openChatBySlug(slug);
  else closeChat();
});

// ═══════════════════════════════════════════════════════════
// ── DATA LOADING ──
// ═══════════════════════════════════════════════════════════
let profilesIndexById = {};
async function loadProfilesIndex() {
  const { data, error } = await window.supabaseClient.from('profiles').select('id, username, display_name, pfp_url, last_seen');
  if(error)return;
  profilesIndex={};profilesIndexById={};
  (data||[]).forEach(p=>{profilesIndex[p.username]=p;profilesIndexById[p.id]=p;});
}

async function fillGlobalChatPreview(globalEntry) {}

async function loadConversations() {
  const {data:memberships,error}=await window.supabaseClient.from('conversation_participants').select('conversation_id,last_read_at,conversations(id,created_by,title,is_group,created_at,updated_at)').eq('user_id',myUserId);
  if(error){console.error('loadConversations:',error);conversationsCache=[];return;}
  const rows=memberships||[],ids=rows.map(x=>x.conversation_id).filter(Boolean);if(!ids.length){conversationsCache=[];return;}
  const {data:participants}=await window.supabaseClient.from('conversation_participants').select('conversation_id,user_id,participant_role,last_read_at').in('conversation_id',ids);
  const allMembers=participants||[],profileIds=[...new Set(allMembers.map(x=>x.user_id))];let profiles=[];
  if(profileIds.length){const {data}=await window.supabaseClient.from('profiles').select('id,username,display_name,pfp_url,last_seen').in('id',profileIds);profiles=data||[];}
  const pmap=new Map(profiles.map(p=>[p.id,p]));profiles.forEach(p=>{profilesIndexById[p.id]=p;});
  const {data:messages}=await window.supabaseClient.from('messages').select('id,conversation_id,sender_id,content,attachments,created_at').in('conversation_id',ids).order('created_at',{ascending:false}).limit(250);
  const lastMap=new Map();(messages||[]).forEach(m=>{if(!lastMap.has(m.conversation_id))lastMap.set(m.conversation_id,m);});
  conversationsCache=rows.map(row=>{const convo=row.conversations;if(!convo)return null;const members=allMembers.filter(p=>p.conversation_id===convo.id),other=members.find(p=>p.user_id!==myUserId),profile=other?pmap.get(other.user_id):null,last=lastMap.get(convo.id);
    const unread=(messages||[]).filter(m=>m.conversation_id===convo.id&&m.sender_id!==myUserId&&m.created_at>(row.last_read_at||'1970-01-01')).length;
    return {id:convo.id,slug:profile?.username||convo.id,type:convo.is_group?'group':'dm',otherUsername:profile?.username||null,otherProfile:profile||null,displayName:convo.title||profile?.display_name||profile?.username||'Conversation',createdBy:convo.created_by,pfpUrl:profile?.pfp_url||null,lastMessage:last?{content:last.content,username:pmap.get(last.sender_id)?.username||'member',display_name:pmap.get(last.sender_id)?.display_name||'Member',created_at:last.created_at}:null,lastAt:last?.created_at||convo.updated_at,unread,memberCount:members.length};
  }).filter(Boolean).sort((a,b)=>new Date(b.lastAt||0)-new Date(a.lastAt||0));
}

// ═══════════════════════════════════════════════════════════
// ── NOTES ──
// ═══════════════════════════════════════════════════════════

// Follow graph cache — who I follow + who follows me (mutual filter for notes)
let noteFollowGraph = {
  loaded: false,
  followingIds: new Set(),    // users I follow (active)
  followerIds: new Set(),     // users who follow me (active)
  mutualIds: new Set(),       // intersection — users where both directions active
};

async function loadNoteFollowGraph() {
  if (!myUserId) return;

  try {
    const [followingRes, followerRes] = await Promise.all([
      window.supabaseClient
        .from('follows')
        .select('following_id')
        .eq('follower_id', myUserId)
        .eq('status', 'active'),
      window.supabaseClient
        .from('follows')
        .select('follower_id')
        .eq('following_id', myUserId)
        .eq('status', 'active'),
    ]);

    const followingIds = new Set((followingRes.data || []).map(f => f.following_id));
    const followerIds = new Set((followerRes.data || []).map(f => f.follower_id));

    const mutualIds = new Set();
    followingIds.forEach(id => {
      if (followerIds.has(id)) mutualIds.add(id);
    });

    noteFollowGraph = {
      loaded: true,
      followingIds,
      followerIds,
      mutualIds,
    };
  } catch (e) {
    console.error('loadNoteFollowGraph:', e);
    noteFollowGraph.loaded = true; // don't block, just show own note + none others
  }
}

function isNoteVisibleToMe(note) {
  if (!note) return false;
  // Always show own note
  if (note.user_id === myUserId) return true;
  // Mutual-only filter
  return noteFollowGraph.mutualIds.has(note.user_id);
}

async function loadNotes() {
  try { window.supabaseClient.rpc('cleanup_expired_notes').then(() => {}, () => {}); } catch {}

  // Load follow graph once per session (cached)
  if (!noteFollowGraph.loaded) {
    await loadNoteFollowGraph();
  }

  const { data, error } = await window.supabaseClient
    .from('notes')
    .select('id, user_id, username, display_name, pfp_url, content, created_at, expires_at')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });

  if (error) {
    console.error('loadNotes:', error);
    notesCache = [];
    return;
  }

  // Mutual-only filter
  notesCache = (data || []).filter(isNoteVisibleToMe);
  renderNotesRow();
}

function renderNotesRow() {
  const row = document.getElementById('notes-row');
  if (!row) return;

  row.innerHTML = '';

  const noteByUser = {};
  notesCache.forEach(n => { noteByUser[n.username] = n; });

  const myNote = noteByUser[username];

  const ownCard = buildNoteCard({
    username,
    display_name: currentDisplayName,
    pfp_url: myPfpUrl,
    content: myNote ? myNote.content : null,
    isOwn: true,
    isOnline: true,
    onClick: () => {
      if (myNote) {
        currentViewingNote = myNote;
        openNoteViewModal(myNote);
      } else {
        openNoteComposeModal();
      }
    }
  });
  row.appendChild(ownCard);

  const others = Object.values(noteByUser).filter(n => n.username !== username);

  others.sort((a, b) => {
    const aOnline = isUserOnline(a.username);
    const bOnline = isUserOnline(b.username);
    if (aOnline !== bOnline) return aOnline ? -1 : 1;
    return new Date(b.created_at) - new Date(a.created_at);
  });

  others.forEach(n => {
    const card = buildNoteCard({
      username: n.username,
      display_name: n.display_name || n.username,
      pfp_url: n.pfp_url,
      content: n.content,
      isOwn: false,
      isOnline: isUserOnline(n.username),
      onClick: () => {
        currentViewingNote = n;
        openNoteViewModal(n);
      }
    });
    row.appendChild(card);
  });

  if (row.children.length === 0) row.classList.add('empty');
  else row.classList.remove('empty');
}

function buildNoteCard(opts) {
  const card = document.createElement('div');
  card.className = 'note-card' + (opts.isOwn ? ' own' : '');

  if (opts.content) {
    const bubble = document.createElement('div');
    bubble.className = 'note-bubble';
    const text = String(opts.content);
    bubble.innerHTML = text
      .split('\n')
      .map(l => window.escapeHTML(l))
      .join('<br>');
    card.appendChild(bubble);
  }

  const wrap = document.createElement('div');
  wrap.className = 'note-avatar-wrap';

  const av = document.createElement('div');
  av.className = 'note-avatar';
  const span = document.createElement('span');
  span.textContent = (opts.username?.[0] || '?').toUpperCase();
  av.appendChild(span);
  if (opts.pfp_url) {
    const img = document.createElement('img');
    img.src = opts.pfp_url;
    img.onload = () => { img.classList.add('loaded'); span.style.display = 'none'; };
    img.onerror = () => img.remove();
    av.appendChild(img);
  }
  wrap.appendChild(av);

  if (opts.isOwn && !opts.content) {
    const badge = document.createElement('div');
    badge.className = 'note-add-badge';
    badge.innerHTML = '<i class="fas fa-plus"></i>';
    wrap.appendChild(badge);
  }

  if (opts.isOnline) {
    const dot = document.createElement('div');
    dot.className = 'note-online-dot';
    wrap.appendChild(dot);
  }

  card.appendChild(wrap);

  const name = document.createElement('div');
  name.className = 'note-name';
  name.textContent = opts.isOwn ? 'Your note' : (opts.display_name || opts.username);
  card.appendChild(name);

  card.onclick = opts.onClick;
  return card;
}

// ═══════════════════════════════════════════════════════════
// ── NOTE COMPOSE MODAL ──
// ═══════════════════════════════════════════════════════════
window.openNoteComposeModal = function(opts) {
  const overlay = document.getElementById('note-modal');
  const compose = document.getElementById('note-modal-compose');
  const view = document.getElementById('note-modal-view');
  const titleEl = document.getElementById('note-modal-title');
  if (!overlay || !compose || !view) return;

  const existing = notesCache.find(n => n.username === username);
  const isReplace = !!(existing || opts?.replace);

  const input = document.getElementById('note-input');
  if (input) {
    input.value = existing ? existing.content : '';
    updateNoteCharCount();
  }

  const postBtn = document.getElementById('note-post-btn');
  if (postBtn) {
    postBtn.textContent = isReplace ? 'Replace Note' : 'Post Note';
  }
  if (titleEl) {
    titleEl.textContent = isReplace ? 'Replace your note' : 'Post a note';
  }

  compose.style.display = 'block';
  view.style.display = 'none';
  // close reply composer if it was open
  closeNoteReplyComposer();
  overlay.classList.add('show');
  if (input) setTimeout(() => input.focus(), 100);
};

// ═══════════════════════════════════════════════════════════
// ── NOTE VIEW MODAL ──
// ═══════════════════════════════════════════════════════════
function openNoteViewModal(note) {
  const overlay = document.getElementById('note-modal');
  const compose = document.getElementById('note-modal-compose');
  const view = document.getElementById('note-modal-view');
  if (!overlay || !compose || !view) return;

  const av = document.getElementById('note-view-avatar');
  av.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = (note.username?.[0] || '?').toUpperCase();
  av.appendChild(span);
  if (note.pfp_url) {
    const img = document.createElement('img');
    img.src = note.pfp_url;
    img.onload = () => { img.classList.add('loaded'); span.style.display = 'none'; };
    img.onerror = () => img.remove();
    av.appendChild(img);
  }

  document.getElementById('note-view-name').textContent = note.display_name || note.username;
  document.getElementById('note-view-username').textContent = '@' + note.username;
  const contentEl = document.getElementById('note-view-content');
  contentEl.innerHTML = String(note.content)
    .split('\n')
    .map(line => window.escapeHTML(line))
    .join('<br>');
  document.getElementById('note-view-time').textContent = timeAgoShort(note.created_at);

  // Configure footer buttons based on whose note this is
  const isOwn = note.username === username;
  const secondaryBtn = document.getElementById('note-view-secondary');
  const primaryBtn = document.getElementById('note-view-primary');

  if (isOwn) {
    // Own note → Close + New Note
    secondaryBtn.textContent = 'Close';
    secondaryBtn.onclick = () => window.closeNoteModal();
    primaryBtn.innerHTML = '<i class="fas fa-plus"></i> New Note';
    primaryBtn.onclick = () => {
      // Switch modal into compose mode
      openNoteComposeModal({ replace: true });
    };
  } else {
    // Someone else's note → Close + Reply
    secondaryBtn.textContent = 'Close';
    secondaryBtn.onclick = () => window.closeNoteModal();
    primaryBtn.innerHTML = '<i class="fas fa-reply"></i> Reply';
    primaryBtn.onclick = () => openNoteReplyComposer(note);
  }

  // Close any open reply composer when opening view
  closeNoteReplyComposer();

  compose.style.display = 'none';
  view.style.display = 'flex';
  overlay.classList.add('show');
}

// Handle legacy footer buttons (kept for safety)
window.onNoteViewSecondary = function() {
  // Default: close
  window.closeNoteModal();
};

window.onNoteViewPrimary = function() {
  // No-op by default; overridden in openNoteViewModal based on context
};

window.closeNoteModal = function(e) {
  if (e && e.target && e.target.id !== 'note-modal') return;
  const overlay = document.getElementById('note-modal');
  if (overlay) overlay.classList.remove('show');
  currentViewingNote = null;
  closeNoteReplyComposer();
};

function updateNoteCharCount() {
  const input = document.getElementById('note-input');
  const count = document.getElementById('note-char-count');
  if (!input || !count) return;
  const len = input.value.length;
  count.textContent = len;
  count.parentElement.classList.remove('near', 'full');
  if (len >= NOTE_MAX_LEN) count.parentElement.classList.add('full');
  else if (len > NOTE_MAX_LEN - 10) count.parentElement.classList.add('near');
}

// ═══════════════════════════════════════════════════════════
// ── NOTE REPLY COMPOSER ──
// ═══════════════════════════════════════════════════════════
let currentReplyingToNote = null;

function openNoteReplyComposer(note) {
  const composer = document.getElementById('note-reply-composer');
  const input = document.getElementById('note-reply-input');
  const count = document.getElementById('note-reply-count');
  if (!composer || !input) return;

  currentReplyingToNote = note;
  input.value = '';
  if (count) count.textContent = '0';

  composer.classList.add('open');
  setTimeout(() => input.focus(), 150);

  // Wire char count once
  if (!input.dataset.wired) {
    input.dataset.wired = '1';
    input.addEventListener('input', () => {
      if (count) count.textContent = input.value.length;
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        window.submitNoteReply();
      }
    });
  }
}

window.closeNoteReplyComposer = function() {
  const composer = document.getElementById('note-reply-composer');
  if (composer) composer.classList.remove('open');
  currentReplyingToNote = null;
};

window.submitNoteReply = async function() {
  if (!currentReplyingToNote) return;
  const input = document.getElementById('note-reply-input');
  if (!input) return;
  const replyText = input.value.trim();
  if (!replyText) {
    window.showToast('Write a reply first', 'error');
    return;
  }

  const noteOwner = currentReplyingToNote;
  const sendBtn = document.getElementById('note-reply-send');
  if (sendBtn) sendBtn.disabled = true;

  try {
    // 1. Check if DM conversation already exists
    const dmSlugStr = dmSlug(username, noteOwner.username);
    const { data: existingConvo } = await window.supabaseClient
      .from('conversations')
      .select('id')
      .eq('slug', dmSlugStr)
      .maybeSingle();

    let convoId = existingConvo?.id || null;

    if (!convoId) {
      // Need to create the conversation. Fetch note owner profile id first.
      const { data: ownerProfile } = await window.supabaseClient
        .from('profiles')
        .select('id, username')
        .eq('username', noteOwner.username)
        .maybeSingle();

      if (!ownerProfile?.id) {
        window.showToast('Could not find note owner', 'error');
        if (sendBtn) sendBtn.disabled = false;
        return;
      }

      const sorted = [username.toLowerCase(), noteOwner.username.toLowerCase()].sort();

      const { data: newConvo, error: cErr } = await window.supabaseClient
        .from('conversations')
        .insert({
          type: 'dm',
          slug: dmSlugStr,
          name: `${sorted[0]}-${sorted[1]}`,
          created_by: window.session.user.id,
          owner_id: null,
          dm_user_a: sorted[0],
          dm_user_b: sorted[1]
        })
        .select('id')
        .single();

      if (cErr) {
        // Retry once if it was a race (unique violation)
        if (cErr.code === '23505') {
          const { data: retry } = await window.supabaseClient
            .from('conversations')
            .select('id')
            .eq('slug', dmSlugStr)
            .maybeSingle();
          if (retry?.id) convoId = retry.id;
        }
        if (!convoId) {
          console.error('submitNoteReply create convo:', cErr);
          window.showToast('Could not send reply. @' + noteOwner.username + ' might have DMs restricted.', 'error');
          if (sendBtn) sendBtn.disabled = false;
          return;
        }
      } else {
        convoId = newConvo.id;
      }

      // Add self + other as conversation members
      try {
        await window.supabaseClient
          .from('conversation_members')
          .insert({ conversation_id: convoId, user_id: window.session.user.id, role: 'member' });
      } catch (e) { /* duplicate ok */ }

      try {
        await window.supabaseClient
          .from('conversation_members')
          .insert({ conversation_id: convoId, user_id: ownerProfile.id, role: 'member' });
      } catch (e) {
        console.error('submitNoteReply add other member:', e);
        window.showToast('Could not send reply. @' + noteOwner.username + ' might have DMs restricted.', 'error');
        if (sendBtn) sendBtn.disabled = false;
        return;
      }
    } else {
      // Conversation exists. Ensure we're both members (edge case for older convos).
      const { data: existingMembers } = await window.supabaseClient
        .from('conversation_members')
        .select('user_id')
        .eq('conversation_id', convoId);
      const existingIds = new Set((existingMembers || []).map(m => m.user_id));

      const { data: ownerProfile } = await window.supabaseClient
        .from('profiles')
        .select('id')
        .eq('username', noteOwner.username)
        .maybeSingle();

      if (ownerProfile?.id && !existingIds.has(ownerProfile.id)) {
        try {
          await window.supabaseClient
            .from('conversation_members')
            .insert({ conversation_id: convoId, user_id: ownerProfile.id, role: 'member' });
        } catch (e) {}
      }
      if (!existingIds.has(window.session.user.id)) {
        try {
          await window.supabaseClient
            .from('conversation_members')
            .insert({ conversation_id: convoId, user_id: window.session.user.id, role: 'member' });
        } catch (e) {}
      }
    }

    // 2. Compose the reply body with note context prefix
    const noteText = (noteOwner.content || '').trim();
    const prefix = noteText
      ? `Replied to your note:\n"${noteText}"\n\n`
      : `Replied to your note:\n\n`;
    const fullContent = prefix + replyText;

    // 3. Insert the DM message
    const { error: msgErr } = await window.supabaseClient
      .from('dm_messages')
      .insert({
        conversation_id: convoId,
        user_id: window.session.user.id,
        username: username,
        display_name: currentDisplayName,
        content: fullContent,
        receiver_username: noteOwner.username,
      });

    if (msgErr) {
      console.error('submitNoteReply dm insert:', msgErr);
      window.showToast('Could not send reply: ' + msgErr.message, 'error');
      if (sendBtn) sendBtn.disabled = false;
      return;
    }

    // 4. Success
    window.showToast('Reply sent to @' + noteOwner.username, 'success');
    closeNoteReplyComposer();
    window.closeNoteModal();
  } catch (e) {
    console.error('submitNoteReply exception:', e);
    window.showToast('Something went wrong', 'error');
  } finally {
    if (sendBtn) sendBtn.disabled = false;
  }
};

// ═══════════════════════════════════════════════════════════
// ── SUBMIT / DELETE NOTE ──
// ═══════════════════════════════════════════════════════════
window.submitNote = async function() {
  const input = document.getElementById('note-input');
  if (!input) return;
  const content = input.value.trim();
  if (!content) {
    window.showToast('Write something first 💀', 'error');
    return;
  }
  if (content.length > NOTE_MAX_LEN) {
    window.showToast(`Max ${NOTE_MAX_LEN} characters`, 'error');
    return;
  }

  const btn = document.getElementById('note-post-btn');
  btn.disabled = true;
  btn.textContent = 'Posting...';

  const { error } = await window.supabaseClient
    .from('notes')
    .insert({
      user_id: myUserId,
      username,
      display_name: currentDisplayName,
      pfp_url: myPfpUrl,
      content,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    });

  btn.disabled = false;
  btn.textContent = 'Post Note';

  if (error) {
    window.showToast('Failed: ' + error.message, 'error');
    return;
  }

  window.closeNoteModal();
  window.showToast('Note posted ✨', 'success');
  await loadNotes();
};

// Keep for backwards compatibility — not wired to any button now
window.deleteMyNote = async function() {
  if (!currentViewingNote || currentViewingNote.username !== username) return;
  if (!confirm('Delete your note?')) return;
  const { error } = await window.supabaseClient
    .from('notes')
    .delete()
    .eq('id', currentViewingNote.id);
  if (error) {
    window.showToast('Delete failed: ' + error.message, 'error');
    return;
  }
  window.closeNoteModal();
  window.showToast('Note deleted', 'success');
  await loadNotes();
};


function setupNotesRealtime() {
  if (notesChannel) window.supabaseClient.removeChannel(notesChannel);
  notesChannel = window.supabaseClient.channel('notes-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, () => {
      clearTimeout(window._notesRefreshTimeout);
      window._notesRefreshTimeout = setTimeout(loadNotes, 300);
    })
    .subscribe();
}

// ═══════════════════════════════════════════════════════════
// ── PROFILES REALTIME (online status) ──
// ═══════════════════════════════════════════════════════════
function setupProfilesRealtime() {
  if (profilesChannel) window.supabaseClient.removeChannel(profilesChannel);

  profilesChannel = window.supabaseClient.channel('profiles-watch')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
      const p = payload.new;
      if (!p || !p.username) return;

      if (profilesIndex[p.username]) {
        profilesIndex[p.username].last_seen = p.last_seen;
        if (p.pfp_url) profilesIndex[p.username].pfp_url = p.pfp_url;
        if (p.display_name) profilesIndex[p.username].display_name = p.display_name;
      } else {
        profilesIndex[p.username] = {
          username: p.username,
          display_name: p.display_name,
          pfp_url: p.pfp_url,
          last_seen: p.last_seen,
        };
      }

      updateInboxPresenceDots();

      if (activeChat && activeChat.otherUsername === p.username) {
        updateActiveStatusLine(p.username);
      }
    })
    .subscribe();
}

function updateInboxPresenceDots() {
  const list = document.getElementById('inbox-list');
  if (!list) return;

  list.querySelectorAll('.inbox-row').forEach(row => {
    if (row.classList.contains('inbox-row-ad')) return;

    const avatar = row.querySelector('.inbox-row-avatar');
    if (!avatar) return;

    const uname = row.dataset.username;
    if (!uname) return;

    const isOnline = isUserOnline(uname);
    const existingDot = avatar.querySelector('.active-dot');

    if (isOnline && !existingDot) {
      const dot = document.createElement('div');
      dot.className = 'active-dot';
      avatar.appendChild(dot);
    } else if (!isOnline && existingDot) {
      existingDot.remove();
    }
  });
}

// ═══════════════════════════════════════════════════════════
// ── ACTIVE STATUS TICKER + LINE UPDATER ──
// ═══════════════════════════════════════════════════════════
function updateActiveStatusLine(uname) {
  if (!activeChat || activeChat.type !== 'dm') return;
  if (activeChat.otherUsername !== uname) return;

  // Don't overwrite an active typing line
  if (Object.keys(typingState).length > 0) {
    renderTypingLine();
    return;
  }

  const subEl = document.getElementById('chat-head-sub');
  const av = document.getElementById('chat-head-avatar');
  if (!subEl) return;

  const isOnline = isUserOnline(uname);

  if (isOnline) {
    subEl.textContent = 'Active now';
    subEl.classList.add('active-now');
  } else {
    const lastSeen = profilesIndex[uname]?.last_seen;
    subEl.textContent = 'Active ' + timeAgoShort(lastSeen);
    subEl.classList.remove('active-now');
  }

  if (av) {
    const existingDot = av.querySelector('.active-dot');
    if (isOnline && !existingDot) {
      const dot = document.createElement('div');
      dot.className = 'active-dot';
      av.appendChild(dot);
    } else if (!isOnline && existingDot) {
      existingDot.remove();
    }
  }
}

function startActiveStatusTicker() {
  stopActiveStatusTicker();
  activeStatusTicker = setInterval(() => {
    if (!activeChat || activeChat.type !== 'dm' || !activeChat.otherUsername) return;
    updateActiveStatusLine(activeChat.otherUsername);
  }, ACTIVE_STATUS_TICK_MS);
}

function stopActiveStatusTicker() {
  if (activeStatusTicker) {
    clearInterval(activeStatusTicker);
    activeStatusTicker = null;
  }
}

// ═══════════════════════════════════════════════════════════
// ── INBOX RENDERING ──
// ═══════════════════════════════════════════════════════════
async function loadMessageRequests() {
  const {data:rows,error}=await window.supabaseClient.from('message_requests')
    .select('id,sender_id,recipient_id,initial_message,status,created_at')
    .eq('recipient_id',myUserId).eq('status','pending').order('created_at',{ascending:false});
  if(error){console.error('loadMessageRequests:',error);return [];}
  const ids=[...new Set((rows||[]).map(r=>r.sender_id))];
  let profiles=[];if(ids.length){const {data}=await window.supabaseClient.from('profiles').select('id,username,display_name,pfp_url').in('id',ids);profiles=data||[];}
  const pmap=new Map(profiles.map(p=>[p.id,p]));
  return (rows||[]).map(r=>({...r,sender:pmap.get(r.sender_id)||{username:'member',display_name:'Member'}}));
}
async function respondToMessageRequest(requestId,accept) {
  const {data:conversationId,error}=await window.supabaseClient.rpc('respond_message_request',{p_request_id:requestId,p_accept:accept});
  if(error){window.showToast('Could not update request: '+error.message,'error');return;}
  window.showToast(accept?'Message request accepted':'Message request declined','success');
  await loadConversations();await refreshMessageRequestPanel();renderInbox();
  if(accept&&conversationId){
    const convo=conversationsCache.find(x=>x.id===conversationId);
    if(convo)await openConversationBySlug(convo.slug,convo.otherUsername);
  }
}
async function refreshMessageRequestPanel() {
  const panel=document.getElementById('message-request-panel');if(!panel)return;
  const requests=await loadMessageRequests();panel.innerHTML='';
  const heading=document.createElement('div');heading.className='inbox-section-label';heading.textContent='Message requests'+(requests.length?' ('+requests.length+')':'');panel.appendChild(heading);
  if(!requests.length){const empty=document.createElement('div');empty.className='request-empty';empty.textContent='No pending requests';panel.appendChild(empty);return;}
  requests.forEach(request=>{
    const card=document.createElement('div');card.className='message-request-card';
    const info=document.createElement('div');info.className='message-request-info';
    const name=document.createElement('strong');name.textContent=request.sender.display_name||request.sender.username;
    const handle=document.createElement('span');handle.textContent='@'+request.sender.username;
    const message=document.createElement('p');message.textContent=request.initial_message||'';
    info.append(name,handle,message);
    const actions=document.createElement('div');actions.className='message-request-actions';
    const accept=document.createElement('button');accept.type='button';accept.className='request-accept';accept.textContent='Accept';accept.addEventListener('click',()=>respondToMessageRequest(request.id,true));
    const decline=document.createElement('button');decline.type='button';decline.className='request-decline';decline.textContent='Decline';decline.addEventListener('click',()=>respondToMessageRequest(request.id,false));
    actions.append(accept,decline);card.append(info,actions);panel.appendChild(card);
  });
}


/* NAINET group conversations */
window.openCreateGroupModal=openCreateGroupModal;
window.closeCreateGroupModal=closeCreateGroupModal;
window.createGroupConversation=createGroupConversation;
function openCreateGroupModal(){
  const modal=document.getElementById('group-create-modal');
  if(!modal)return;
  modal.classList.add('show');
  document.getElementById('group-name-input')?.focus();
}
function closeCreateGroupModal(){
  document.getElementById('group-create-modal')?.classList.remove('show');
}
async function createGroupConversation(){
  const name=(document.getElementById('group-name-input')?.value||'').trim();
  const raw=(document.getElementById('group-members-input')?.value||'').trim();
  const usernames=[...new Set(raw.split(/[,\s]+/).map(x=>x.replace(/^@/,'').toLowerCase()).filter(Boolean))];
  if(!name){window.showToast('Enter a group name.','error');return;}
  if(!usernames.length){window.showToast('Add at least one member username.','error');return;}
  if(usernames.includes(username.toLowerCase())){window.showToast('You are already added as the group owner.','error');return;}
  const btn=document.getElementById('group-create-submit');if(btn)btn.disabled=true;
  try{
    const {data:found,error:lookupError}=await window.supabaseClient.from('profiles').select('id,username,display_name,pfp_url').in('username',usernames);
    if(lookupError)throw lookupError;
    const byName=new Map((found||[]).map(p=>[p.username.toLowerCase(),p]));
    const missing=usernames.filter(u=>!byName.has(u));
    if(missing.length)throw new Error('Usernames not found: '+missing.map(x=>'@'+x).join(', '));
    const {data:created,error:createError}=await window.supabaseClient.from('conversations').insert({created_by:myUserId,title:name,is_group:true}).select('id,created_by,title,is_group,created_at,updated_at').single();
    if(createError)throw createError;
    const members=[myUserId,...usernames.map(u=>byName.get(u).id)];
    const {error:memberError}=await window.supabaseClient.from('conversation_participants').insert(members.slice(1).map(user_id=>({conversation_id:created.id,user_id,participant_role:'member'})));
    if(memberError)throw memberError;
    closeCreateGroupModal();
    document.getElementById('group-name-input').value='';
    document.getElementById('group-members-input').value='';
    await loadConversations();
    const memberProfiles=(found||[]);
    activeChat={type:'group',slug:created.id,conversationId:created.id,displayName:name,createdBy:myUserId,pfpUrl:null,memberCount:members.length,memberProfiles};
    const groupBtn=document.getElementById('chat-group-details');if(groupBtn)groupBtn.style.display='';
    renderInbox();
    const title=document.getElementById('chat-head-name');if(title)title.textContent=name;
    const sub=document.getElementById('chat-head-sub');if(sub)sub.textContent=members.length+' members';
    const av=document.getElementById('chat-head-avatar');if(av)av.innerHTML='<span><i class="fas fa-users"></i></span>';
    showChatView();setMobileView('chat');
    await loadMessagesForChat();setupRealtimeForChat();await markConversationRead(created.id);
    window.showToast('Group created.','success');
  }catch(e){console.error('createGroupConversation:',e);window.showToast(e.message||'Could not create group.','error');}
  finally{if(btn)btn.disabled=false;}
}
async function openGroupConversation(conversationId){
  const convo=conversationsCache.find(c=>c.id===conversationId);
  if(!convo)return;
  activeChat={type:'group',slug:convo.id,conversationId:convo.id,displayName:convo.displayName,createdBy:convo.createdBy,pfpUrl:convo.pfpUrl,memberCount:convo.memberCount};
  renderInbox();
  const groupBtn=document.getElementById('chat-group-details');if(groupBtn)groupBtn.style.display='';
  const title=document.getElementById('chat-head-name');if(title)title.textContent=convo.displayName;
  const sub=document.getElementById('chat-head-sub');if(sub)sub.textContent=(convo.memberCount||0)+' members';
  const av=document.getElementById('chat-head-avatar');if(av)av.innerHTML='<span><i class="fas fa-users"></i></span>';
  showChatView();setMobileView('chat');
  await loadMessagesForChat();setupRealtimeForChat();await markConversationRead(convo.id);
  pushUrl(convo.id);
}

function renderInbox() {
  const list = document.getElementById('inbox-list');
  if (!list) return;

  if (currentSearchQuery.trim()) {
    renderSearchResults(list, currentSearchQuery.trim());
    return;
  }

  list.innerHTML = '';
  const requestPanel=document.getElementById('message-request-panel');
  if(requestPanel)refreshMessageRequestPanel();

  if (conversationsCache.length > 0) {
    const label = document.createElement('div');
    label.className = 'inbox-section-label';
    label.textContent = 'Conversations';
    list.appendChild(label);
  }

  if (conversationsCache.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'inbox-empty';
    empty.innerHTML = `<span class="big">💬</span>No conversations yet.<br>Search someone to start one.`;
    list.appendChild(empty);
    maybeInjectChatAdRow(list);maybeInjectBottomAd(list);
    return;
  }

  conversationsCache.forEach(c => {
    // Skip global-chat — it has its own dedicated row at the top
    if (c.slug === 'global-chat') return;

    const previewText = buildPreviewText(c.lastMessage);
    const isGroup = c.type === 'group';
    const row = buildInboxRow({
      kind: c.type,
      slug: c.slug,
      name: c.displayName,
      sub: previewText,
      avatarType: isGroup ? 'group' : 'user',
      avatarUser: isGroup ? { username: c.slug, pfp_url: c.pfpUrl } : (c.otherProfile || { username: c.otherUsername }),
      time: c.lastAt,
      unread: c.unread,
      active: activeChat && activeChat.slug === c.slug,
      isGroup,
      conversation: c
    });
    list.appendChild(row);
  });

  maybeInjectChatAdRow(list);
  maybeInjectBottomAd(list);
}

function maybeInjectBottomAd(list) {
  if (!list) return;
  if (!window.Ads || !window.Ads.getCached) return;
  const ads = window.Ads.getCached() || [];
  if (ads.length === 0) return;

  const existingBottom = list.querySelector('.inbox-row-bottom-ad');
  if (existingBottom && currentInboxBottomAd) {
    const existingId = existingBottom.dataset.adId;
    if (existingId === currentInboxBottomAd.id) {
      return;
    }
  }

  const excludeIds = currentChatAd ? [currentChatAd.id] : [];
  let ad = null;
  if (typeof window.Ads.pickWeightedAd === 'function') {
    ad = window.Ads.pickWeightedAd(ads.filter(a => {
      const p = a.placements || [];
      return Array.isArray(p) && p.includes('inbox') && !excludeIds.includes(a.id);
    }));
  }
  if (!ad && typeof window.Ads.pickWeightedAd === 'function') {
    ad = window.Ads.pickWeightedAd(ads.filter(a => {
      const p = a.placements || [];
      return Array.isArray(p) && p.includes('inbox');
    }));
  }
  if (!ad) return;

  currentInboxBottomAd = ad;

  const row = document.createElement('div');
  row.className = 'inbox-row inbox-row-ad inbox-row-bottom-ad';
  row.dataset.adId = ad.id;

  const rowTitle = ad.title || ad.advertiser_display_name || ad.advertiser_username || 'Sponsored';
  const rowAvatarUrl =
    ad.image_square_url ||
    ad.advertiser_pfp_url ||
    ad.image_wide_url ||
    (window.pfpCache && ad.advertiser_username ? window.pfpCache[ad.advertiser_username] : null);

  const av = document.createElement('div');
  av.className = 'inbox-row-avatar';
  const span = document.createElement('span');
  span.textContent = (rowTitle[0] || '?').toUpperCase();
  av.appendChild(span);
  if (rowAvatarUrl) {
    const img = document.createElement('img');
    img.src = rowAvatarUrl;
    img.onload = () => { img.classList.add('loaded'); span.style.display = 'none'; };
    img.onerror = () => img.remove();
    av.appendChild(img);
  }
  row.appendChild(av);

  const body = document.createElement('div');
  body.className = 'inbox-row-body';
  const nameEl = document.createElement('div');
  nameEl.className = 'inbox-row-name';
  nameEl.textContent = rowTitle;
  const preview = document.createElement('div');
  preview.className = 'inbox-row-preview';
  preview.innerHTML = `${window.escapeHTML(ad.advertiser_display_name || ad.advertiser_username || 'Sponsored')} <span style="color:var(--neon);font-weight:600">· Ad</span>`;
  body.appendChild(nameEl);
  body.appendChild(preview);
  row.appendChild(body);

  const meta = document.createElement('div');
  meta.className = 'inbox-row-meta';
  meta.innerHTML = '<div class="ad-badge-inline">Ad</div>';
  row.appendChild(meta);

  row.addEventListener('click', (e) => {
    e.stopPropagation();
    openChatAdView(ad);
  });

  list.appendChild(row);
}

function buildPreviewText(lastMessage) {
  if (!lastMessage) return 'No messages yet';
  const isMine = lastMessage.username === username;
  let body = lastMessage.content || '';
  if (!body && lastMessage.image_url) body = '📷 Photo';
  if (body === '📷') body = '📷 Photo';
  const masked = maskBadWords(body);
  return isMine ? `<span class="preview-you">You: </span>${window.escapeHTML(masked)}` : masked;
}

function buildInboxRow(opts) {
  const row = document.createElement('div');
  row.className = 'inbox-row' + (opts.active ? ' active' : '');
  if (opts.avatarType === 'user' && opts.avatarUser && opts.avatarUser.username) {
    row.dataset.username = opts.avatarUser.username;
  }

  const av = document.createElement('div');
  av.className = 'inbox-row-avatar';
  if (opts.avatarType === 'global') {
    av.classList.add('global');
    av.innerHTML = '<i class="fas fa-globe"></i>';
  } else if (opts.avatarType === 'group') {
    // Group chat: use PFP if available, else show the users icon
    av.classList.add('global');
    const pfp = opts.avatarUser?.pfp_url || null;
    if (pfp) {
      const img = document.createElement('img');
      img.src = pfp;
      img.onload = () => img.classList.add('loaded');
      img.onerror = () => {
        img.remove();
        av.innerHTML = '<i class="fas fa-users"></i>';
      };
      av.appendChild(img);
    } else {
      av.innerHTML = '<i class="fas fa-users"></i>';
    }
  } else {
    const u = opts.avatarUser || {};
    const span = document.createElement('span');
    span.textContent = (u.username?.[0] || '?').toUpperCase();
    av.appendChild(span);
    const pfp = u.pfp_url || (window.pfpCache && u.username ? window.pfpCache[u.username] : null);
    if (pfp) {
      const img = document.createElement('img');
      img.src = pfp;
      img.onload = () => { img.classList.add('loaded'); span.style.display = 'none'; };
      img.onerror = () => img.remove();
      av.appendChild(img);
    }
    if (opts.kind === 'dm' && u.username && isUserOnline(u.username)) {
      const dot = document.createElement('div');
      dot.className = 'active-dot';
      av.appendChild(dot);
    }
  }
  row.appendChild(av);

  const body = document.createElement('div');
  body.className = 'inbox-row-body';
  const nameEl = document.createElement('div');
  nameEl.className = 'inbox-row-name';
  nameEl.textContent = opts.name;
  body.appendChild(nameEl);

  const preview = document.createElement('div');
  preview.className = 'inbox-row-preview';
  preview.innerHTML = opts.sub || '';
  body.appendChild(preview);
  row.appendChild(body);

  const meta = document.createElement('div');
  meta.className = 'inbox-row-meta';
  if (opts.time) {
    const t = document.createElement('div');
    t.className = 'inbox-row-time';
    t.textContent = fmtRelativeShort(opts.time);
    meta.appendChild(t);
  }
  if (opts.unread && opts.unread > 0) {
    const badge = document.createElement('div');
    badge.className = 'inbox-row-badge';
    badge.textContent = opts.unread > 99 ? '99+' : opts.unread;
    meta.appendChild(badge);
  }
  row.appendChild(meta);

  row.onclick = () => {
    if (opts.kind === 'global') navigateTo(GLOBAL_CHAT_SLUG);
    else if (opts.kind === 'group') openGroupConversation(opts.conversation.id);
    else navigateTo(opts.slug);
  };

  if (opts.conversation && opts.conversation.type === 'dm') {
    attachInboxDeleteTrigger(row, opts.conversation);
  }

  return row;
}

// ═══════════════════════════════════════════════════════════
// ── CHAT ADS: pseudo-DM row + ad chat view + inbox bottom slot ──
// ═══════════════════════════════════════════════════════════

function startChatAdRotation() {
  stopChatAdRotation();
  chatAdRefreshTimer = setInterval(() => {
    renderInbox();
  }, 10 * 60 * 1000);
}
function stopChatAdRotation() {
  if (chatAdRefreshTimer) {
    clearInterval(chatAdRefreshTimer);
    chatAdRefreshTimer = null;
  }
}

function maybeInjectChatAdRow(list) {
  if (!list) return;
  if (!window.Ads || typeof window.Ads.buildInboxChatAdRow !== 'function') return;

  const prepareAd = async () => {
    const ads = window.Ads.getCached ? window.Ads.getCached() : [];
    ads.forEach(a => {
      if (a.advertiser_pfp_url && a.advertiser_username && !window.pfpCache[a.advertiser_username]) {
        window.pfpCache[a.advertiser_username] = a.advertiser_pfp_url;
      }
    });
  };
  prepareAd();

  const excludeIds = currentInboxBottomAd ? [currentInboxBottomAd.id] : [];
  const ad = window.Ads.pickChatAdForInbox({ excludeIds });
  if (!ad) {
    currentChatAd = null;
    currentChatAdSignature = null;
    return;
  }

  const signature = `${ad.id}`;
  const existing = list.querySelector(`.inbox-row-ad[data-ad-id="${ad.id}"]`);
  if (existing && currentChatAdSignature === signature) {
    currentChatAd = ad;
    return;
  }

  currentChatAd = ad;
  currentChatAdSignature = signature;

  const { el: row } = window.Ads.buildInboxChatAdRow(ad, openChatAdView);

  const children = Array.from(list.children);
  const convStartIndex = children.length > 1 && children[1].classList.contains('inbox-section-label') ? 2 : 1;
  const convCount = children.length - convStartIndex;

  if (convCount < 1) {
    list.appendChild(row);
    if (currentChatAdSlot === null) currentChatAdSlot = 0;
    return;
  }

  const maxAfter = Math.min(3, convCount);

  if (currentChatAdSlot === null || currentChatAdSlot < 1 || currentChatAdSlot > maxAfter) {
    currentChatAdSlot = 1 + Math.floor(Math.random() * maxAfter);
  }
  const afterCount = Math.min(currentChatAdSlot, maxAfter);
  const insertAt = convStartIndex + afterCount;

  if (insertAt >= children.length) {
    list.insertBefore(row, children[children.length - 1]?.nextSibling || null);
  } else {
    list.insertBefore(row, children[insertAt]);
  }
}

function openChatAdView(ad) {
  if (!ad) return;

  preAdActiveChat = activeChat;

  const empty = document.getElementById('chat-empty');
  const chatView = document.getElementById('chat-view');
  if (empty) empty.style.display = 'none';
  if (chatView) chatView.style.display = 'none';

  const adView = document.getElementById('ad-chat-view');
  const adHead = document.getElementById('ad-chat-head');
  const adBody = document.getElementById('ad-chat-body');

  if (!adView || !adHead || !adBody) return;

  if (window.Ads && typeof window.Ads.renderAdChatView === 'function') {
    window.Ads.renderAdChatView(ad, adView, adHead, adBody);

    const closeBtns = adHead.querySelectorAll('[data-ad-close], .chat-back-btn');
    closeBtns.forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        closeChatAdView();
      };
    });

    const ctaBtn = adBody.querySelector('.ad-chat-cta');
    if (ctaBtn) {
      ctaBtn.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();

        if (window.Ads && typeof window.Ads.logClick === 'function') {
          window.Ads.logClick(ad.id, 'chat');
        }
        if (window.Ads && typeof window.Ads.markChatAdSeen === 'function') {
          window.Ads.markChatAdSeen(ad.id);
        }
        try { window.open(ad.link_url, '_blank', 'noopener,noreferrer'); } catch {}

        const row = document.querySelector(`.inbox-row-ad[data-ad-id="${ad.id}"]`);
        if (row) row.remove();

        closeChatAdView();

        setTimeout(() => {
          try { renderInbox(); } catch (e) {}
        }, 500);
      };
    }

    const imgWrap = adBody.querySelector('.ad-chat-img-wrap');
    if (imgWrap) {
      imgWrap.onclick = (e) => {
        e.stopPropagation();
        e.preventDefault();

        if (window.Ads && typeof window.Ads.logClick === 'function') {
          window.Ads.logClick(ad.id, 'chat');
        }
        if (window.Ads && typeof window.Ads.markChatAdSeen === 'function') {
          window.Ads.markChatAdSeen(ad.id);
        }
        try { window.open(ad.link_url, '_blank', 'noopener,noreferrer'); } catch {}

        const row = document.querySelector(`.inbox-row-ad[data-ad-id="${ad.id}"]`);
        if (row) row.remove();

        closeChatAdView();
      };
    }
  } else {
    adHead.innerHTML = `
      <button class="chat-back-btn" title="Back"><i class="fas fa-arrow-left"></i></button>
      <div class="chat-head-info">
        <div class="chat-head-name">Sponsored</div>
        <div class="chat-head-sub">Ad</div>
      </div>
    `;
    adBody.innerHTML = `<div style="padding:40px;text-align:center;color:var(--muted)">Ad unavailable</div>`;
  }

  adView.style.display = 'flex';
  setMobileView('chat');
}

function closeChatAdView() {
  const adView = document.getElementById('ad-chat-view');
  if (adView) {
    adView.style.display = 'none';
    const head = document.getElementById('ad-chat-head');
    const body = document.getElementById('ad-chat-body');
    if (head) head.innerHTML = '';
    if (body) body.innerHTML = '';
  }

  if (preAdActiveChat) {
    const remembered = preAdActiveChat;
    preAdActiveChat = null;

    if (remembered.type === 'global') {
      openGlobalChat();
    } else if (remembered.slug) {
      openChatBySlug(remembered.slug, remembered.otherUsername);
    } else {
      showEmptyView();
    }
  } else {
    showEmptyView();
  }
}

function showEmptyView() {
  const empty = document.getElementById('chat-empty');
  const chatView = document.getElementById('chat-view');
  const adView = document.getElementById('ad-chat-view');
  if (empty) empty.style.display = 'flex';
  if (chatView) chatView.style.display = 'none';
  if (adView) adView.style.display = 'none';
  setMobileView('inbox');
}

function attachInboxDeleteTrigger(row, convo) {
  let timer = null;
  let startPos = null;

  const start = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest('button, a')) return;
    startPos = { x: e.clientX || 0, y: e.clientY || 0 };
    timer = setTimeout(() => {
      timer = null;
      row.classList.remove('long-pressing');
      if (navigator.vibrate) navigator.vibrate(30);
      confirmDeleteConversation(convo);
    }, LONG_PRESS_MS);
    setTimeout(() => {
      if (timer) row.classList.add('long-pressing');
    }, 200);
  };

  const cancel = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    row.classList.remove('long-pressing');
    startPos = null;
  };

  row.addEventListener('mousedown', start);
  row.addEventListener('mouseup', cancel);
  row.addEventListener('mouseleave', cancel);
  row.addEventListener('touchstart', start, { passive: true });
  row.addEventListener('touchend', cancel);
  row.addEventListener('touchcancel', cancel);
  row.addEventListener('touchmove', cancel, { passive: true });
  row.addEventListener('mousemove', (e) => {
    if (!startPos) return;
    const dx = Math.abs((e.clientX || 0) - startPos.x);
    const dy = Math.abs((e.clientY || 0) - startPos.y);
    if (dx > 15 || dy > 15) cancel();
  });

  row.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    confirmDeleteConversation(convo);
  });
}

async function confirmDeleteConversation(convo) {
  if (!convo || convo.type !== 'dm') return;
  const otherName = convo.displayName || convo.otherUsername || 'this user';
  const ok = confirm(`Delete your conversation with ${otherName}?\n\nThis removes the conversation from your inbox. The other participant keeps their copy.`);
  if (!ok) return;

  const { error } = await window.supabaseClient
    .from('conversation_participants')
    .delete()
    .eq('conversation_id', convo.id)
    .eq('user_id', myUserId);

  if (error) {
    window.showToast('Delete failed: ' + error.message, 'error');
    return;
  }

  window.showToast('Conversation deleted', 'success');

  if (activeChat && activeChat.conversationId === convo.id) {
    closeChat();
  }

  await loadConversations();
  renderInbox();
}

function renderSearchResults(list, query) {
  list.innerHTML = '';
  const q = query.toLowerCase();
  const matches = Object.values(profilesIndex).filter(p => {
    if (!p) return false;
    if (p.username === username) return false;
    const u = (p.username || '').toLowerCase();
    const d = (p.display_name || '').toLowerCase();
    return u.includes(q) || d.includes(q);
  }).slice(0, 20);

  if (matches.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'inbox-empty';
    empty.innerHTML = `<span class="big">🔍</span>No people found for "<strong>${window.escapeHTML(query)}</strong>"`;
    list.appendChild(empty);
    return;
  }

  const label = document.createElement('div');
  label.className = 'inbox-section-label';
  label.textContent = 'People';
  list.appendChild(label);

  matches.forEach(p => {
    const row = document.createElement('div');
    row.className = 'inbox-row';

    const av = document.createElement('div');
    av.className = 'inbox-row-avatar';
    const span = document.createElement('span');
    span.textContent = (p.username?.[0] || '?').toUpperCase();
    av.appendChild(span);
    if (p.pfp_url) {
      const img = document.createElement('img');
      img.src = p.pfp_url;
      img.onload = () => { img.classList.add('loaded'); span.style.display = 'none'; };
      img.onerror = () => img.remove();
      av.appendChild(img);
    }
    if (isUserOnline(p.username)) {
      const dot = document.createElement('div');
      dot.className = 'active-dot';
      av.appendChild(dot);
    }
    row.appendChild(av);

    const body = document.createElement('div');
    body.className = 'inbox-row-body';
    const nameEl = document.createElement('div');
    nameEl.className = 'inbox-row-name';
    nameEl.textContent = p.display_name || p.username;
    const unEl = document.createElement('div');
    unEl.className = 'inbox-row-preview';
    unEl.textContent = '@' + p.username;
    body.appendChild(nameEl);
    body.appendChild(unEl);
    row.appendChild(body);

    row.onclick = () => {
      clearSearchInput();
      const slug = dmSlugForMe(p.username);
      navigateTo(slug, p.username);
    };

    list.appendChild(row);
  });
}

// ═══════════════════════════════════════════════════════════
// ── SEARCH INPUT ──
// ═══════════════════════════════════════════════════════════
function initSearchInput() {
  const input = document.getElementById('inbox-search-input');
  const clearBtn = document.getElementById('inbox-search-clear');
  const wrap = input?.closest('.inbox-search');
  if (!input) return;
  input.addEventListener('input', () => {
    currentSearchQuery = input.value;
    if (wrap) wrap.classList.toggle('has-value', !!input.value);
    renderInbox();
  });
  if (clearBtn) {
    clearBtn.onclick = () => {
      input.value = '';
      currentSearchQuery = '';
      if (wrap) wrap.classList.remove('has-value');
      input.focus();
      renderInbox();
    };
  }
}
function clearSearchInput() {
  const input = document.getElementById('inbox-search-input');
  const wrap = input?.closest('.inbox-search');
  if (input) input.value = '';
  currentSearchQuery = '';
  if (wrap) wrap.classList.remove('has-value');
}

// ═══════════════════════════════════════════════════════════
// ── OPEN A CHAT ──
// ═══════════════════════════════════════════════════════════
async function openChatBySlug(slug, hintUsername) {
  if (!slug) { closeChat(); return; }
  pushUrl(slug);

  if (slug === GLOBAL_CHAT_SLUG) { window.showToast('Global Chat is not available in this NAINET release.','error'); closeChat(); return; }
  const group=conversationsCache.find(c=>c.id===slug&&c.type==='group');
  if(group){await openGroupConversation(group.id);return;}
  await openConversationBySlug(slug, hintUsername);
}

async function ensureGlobalChatConversation() {
  const { data: existing } = await window.supabaseClient
    .from('conversations')
    .select('id')
    .eq('slug', 'global-chat')
    .maybeSingle();

  if (existing?.id) return existing.id;

  // Create if missing
  const { data: created } = await window.supabaseClient
    .from('conversations')
    .insert({
      type: 'group',
      slug: 'global-chat',
      name: 'Global Chat',
      member_count: 0,
      message_count: 0
    })
    .select('id')
    .single();

  return created?.id || null;
}

async function ensureGlobalMembership(globalConvId) {
  if (!globalConvId || !window.session?.user?.id) return false;

  try {
    const { data: existing } = await window.supabaseClient
      .from('conversation_members')
      .select('user_id')
      .eq('conversation_id', globalConvId)
      .eq('user_id', window.session.user.id)
      .maybeSingle();

    if (existing) return true;

    const { error } = await window.supabaseClient
      .from('conversation_members')
      .insert({
        conversation_id: globalConvId,
        user_id: window.session.user.id,
        role: 'member'
      });

    if (error) {
      // Duplicate is fine — treat as success
      if (error.code === '23505') return true;
      console.error('ensureGlobalMembership:', error);
      return false;
    }

    return true;
  } catch (e) {
    console.error('ensureGlobalMembership exception:', e);
    return false;
  }
}

async function openGlobalChat() {
  stopActiveStatusTicker();
  stopTyping();

  const globalConvId = await ensureGlobalChatConversation();
  if (globalConvId) {
    await ensureGlobalMembership(globalConvId);
  }

  activeChat = {
    type: 'global',
    slug: GLOBAL_CHAT_SLUG,
    conversationId: globalConvId
  };


  renderInbox();
  updateChatHeader({
    name: 'Global Chat',
    sub: 'Everyone on NAINET',
    avatarType: 'global'
  });
  showChatView();
  setMobileView('chat');
  await loadMessagesForChat();
  setupRealtimeForChat();
  subscribeTyping();

  if (globalConvId) {
    await markConversationRead(globalConvId);
    subscribeMessageReads(globalConvId);
  }
}



async function openConversationBySlug(slug,hintUsername) {
  const target=hintUsername||slug,profile=profilesIndex[target]||profilesIndex[slug];if(!profile){window.showToast('User not found','error');closeChat();return;}
  const existing=conversationsCache.find(x=>x.otherProfile?.id===profile.id);
  activeChat={type:'dm',slug:profile.username,conversationId:existing?.id||null,ephemeral:!existing,otherUsername:profile.username,otherProfile:profile,displayName:profile.display_name||profile.username,pfpUrl:profile.pfp_url||null};
  const groupBtn=document.getElementById('chat-group-details');if(groupBtn)groupBtn.style.display='none';
  renderInbox();updateChatHeader({name:activeChat.displayName,sub:'@'+profile.username,avatarType:'user',avatarUser:profile});showChatView();setMobileView('chat');await loadMessagesForChat();
  if(activeChat.conversationId){setupRealtimeForChat();await markConversationRead(activeChat.conversationId);}
}

// ═══════════════════════════════════════════════════════════
// ── MESSAGES LOADING (windowed: 20 per page) ──
// ═══════════════════════════════════════════════════════════
async function loadMessagesForChat() {
  const container=document.getElementById('messages');if(!container)return;resetMessageRenderState();
  msgWindow={table:'messages',conversationId:activeChat?.conversationId||null,oldestAt:null,newestAt:null,hasOlder:true,loading:false};
  if(!activeChat?.conversationId){container.innerHTML='<div class="system-msg">Send a message request to start this conversation.</div>';return;}
  await loadMessagesWindow({initial:true});installScrollLoader();
}

async function loadMessagesWindow({ initial = false } = {}) {
  const container = document.getElementById('messages');
  if (!container || msgWindow.loading || !msgWindow.table) return;
  msgWindow.loading = true;

  let query = window.supabaseClient
    .from(msgWindow.table)
    .select('*')
    .order('created_at', { ascending: false })
    .limit(MSG_PAGE_SIZE);

  if (msgWindow.conversationId) {
    query = query.eq('conversation_id', msgWindow.conversationId);
  }

  if (!initial && msgWindow.oldestAt) {
    query = query.lt('created_at', msgWindow.oldestAt);
  }

  const { data, error } = await query;
  msgWindow.loading = false;

  if (error) {
    window.showToast('Failed to load messages', 'error');
    return;
  }

  const rawRows = (data || []).reverse();
  const senderIds=[...new Set(rawRows.map(m=>m.sender_id).filter(Boolean))];
  const missingIds=senderIds.filter(id=>!profilesIndexById[id]);
  if(missingIds.length){const {data:senderProfiles}=await window.supabaseClient.from('profiles').select('id,username,display_name,pfp_url').in('id',missingIds);(senderProfiles||[]).forEach(p=>{profilesIndexById[p.id]=p;profilesIndex[p.username]=p;});}
  const replyIds=[...new Set(rawRows.map(m=>m.reply_to_id).filter(Boolean))];
  let replyRows=[];
  if(replyIds.length){
    const {data:replies}=await window.supabaseClient.from('messages').select('id,content,sender_id').in('id',replyIds);
    replyRows=replies||[];
    const replySenderIds=[...new Set(replyRows.map(m=>m.sender_id).filter(Boolean))].filter(id=>!profilesIndexById[id]);
    if(replySenderIds.length){const {data:replyProfiles}=await window.supabaseClient.from('profiles').select('id,username,display_name').in('id',replySenderIds);(replyProfiles||[]).forEach(p=>{profilesIndexById[p.id]=p;profilesIndex[p.username]=p;});}
  }
  const replyMap=new Map(replyRows.map(m=>[m.id,m]));
  const rows=rawRows.map(row=>{
    const msg=normalizeNainetMessage(row),reply=replyMap.get(row.reply_to_id);
    if(reply){const profile=profilesIndexById[reply.sender_id]||{};msg.reply_username=profile.display_name||profile.username||'Member';msg.reply_preview=(reply.content||'').slice(0,120);}
    return msg;
  });

  if (rows.length === 0) {
    if (initial) {
      container.innerHTML = activeChat.type === 'global'
        ? '<div class="system-msg">chat is live ⚡ say something</div>'
        : '<div class="system-msg">Say hi 👋</div>';
    }
    msgWindow.hasOlder = false;
    return;
  }

  if (initial) {
    container.innerHTML = '';
    resetMessageRenderState();
    rows.forEach(m => appendMessage(m, false));
    container.scrollTop = container.scrollHeight;
    msgWindow.oldestAt = rows[0].created_at;
    msgWindow.newestAt = rows[rows.length - 1].created_at;
    msgWindow.hasOlder = rows.length === MSG_PAGE_SIZE;
  } else {
    const prevHeight = container.scrollHeight;
    const prevTop = container.scrollTop;

    let localDate = null;
    let localUser = null;
    let localTs = null;
    const frag = document.createDocumentFragment();

    rows.forEach(m => {
      const msgDate = fmtDate(m.created_at);
      const dateDivNeeded = msgDate !== localDate;
      const timeDiff = localTs ? (new Date(m.created_at) - new Date(localTs)) / 60000 : 999;
      const isContinued = m.username === localUser && timeDiff < 5 && !m.reply_to && !dateDivNeeded;

      if (dateDivNeeded) {
        const div = document.createElement('div');
        div.className = 'date-divider';
        div.textContent = msgDate;
        frag.appendChild(div);
      }
      frag.appendChild(buildMessageGroup(m, isContinued));

      localDate = msgDate;
      localUser = m.username;
      localTs = m.created_at;
    });

    container.insertBefore(frag, container.firstChild);

    const newHeight = container.scrollHeight;
    container.scrollTop = prevTop + (newHeight - prevHeight);

    msgWindow.oldestAt = rows[0].created_at;
    msgWindow.hasOlder = rows.length === MSG_PAGE_SIZE;
  }
}

function installScrollLoader() {
  const container = document.getElementById('messages');
  if (!container || _scrollLoaderAttached) return;
  _scrollLoaderAttached = true;

  container.addEventListener('scroll', () => {
    if (container.scrollTop < SCROLL_TOP_TRIGGER_PX) {
      maybeLoadOlder();
    }
  }, { passive: true });
}

async function maybeLoadOlder() {
  if (!msgWindow.hasOlder || msgWindow.loading) return;
  const container = document.getElementById('messages');
  if (!container) return;

  const ind = document.createElement('div');
  ind.className = 'msg-loading-older';
  ind.textContent = 'loading older messages…';
  container.insertBefore(ind, container.firstChild);

  const anchorFix = container.scrollHeight - container.scrollTop;
  await loadMessagesWindow({ initial: false });
  ind.remove();
  container.scrollTop = container.scrollHeight - anchorFix;
}

async function markConversationRead(conversationId) {
  if(!conversationId)return;await window.supabaseClient.from('conversation_participants').update({last_read_at:new Date().toISOString()}).eq('conversation_id',conversationId).eq('user_id',myUserId);
  const item=conversationsCache.find(x=>x.id===conversationId);if(item)item.unread=0;renderInbox();
}

async function markDMMessagesSeen(conversationId) {
  if (!conversationId) return;
  const { error } = await window.supabaseClient
    .from('dm_messages')
    .update({ seen_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('receiver_username', username)
    .is('seen_at', null);

  if (error) {
    console.error('markDMMessagesSeen error:', error);
  }
}


// ═══════════════════════════════════════════════════════════
// ── SEEN BY (GC + Global Chat) ──
// ═══════════════════════════════════════════════════════════

async function loadMessageReads(conversationId) {
  if (!conversationId) { messageReadsCache = []; return; }
  try {
    const { data } = await window.supabaseClient
      .from('message_reads')
      .select('username, display_name, last_read_at')
      .eq('conversation_id', conversationId);
    messageReadsCache = data || [];
  } catch (e) {
    console.error('loadMessageReads:', e);
    messageReadsCache = [];
  }
}

function renderSeenBy() {
  // Remove existing elements
  document.querySelectorAll('.msg-seen-by').forEach(el => el.remove());

  // Only show for GC + Global chat
  if (!activeChat) return;
  if (activeChat.type === 'dm') return;
  if (activeChat.type !== 'group' && activeChat.type !== 'global') return;

  // Find last message group
  const groups = document.querySelectorAll('.msg-group');
  if (groups.length === 0) return;
  const lastGroup = groups[groups.length - 1];

  const msgTime = new Date(lastGroup.dataset.created_at).getTime();
  if (isNaN(msgTime)) return;

  // Compute seen-by list (excluding self, only if they've read up to this message)
  const seenBy = messageReadsCache
    .filter(r =>
      r.username !== username &&
      new Date(r.last_read_at).getTime() >= msgTime
    )
    .map(r => r.display_name || r.username);

  if (seenBy.length === 0) return;

  // Build label
  let label;
  let isOverflow = false;
  if (seenBy.length === 1) {
    label = `Seen by ${seenBy[0]}`;
  } else if (seenBy.length <= 3) {
    label = `Seen by ${seenBy.join(', ')}`;
  } else {
    label = `Seen by ${seenBy.slice(0, 3).join(', ')} +${seenBy.length - 3}`;
    isOverflow = true;
  }

  const el = document.createElement('div');
  el.className = 'msg-seen-by';
  el.textContent = label;
  el.style.cursor = 'pointer';
  el.title = 'Tap to see full list';
  el.onclick = (e) => {
    e.stopPropagation();
    window.openSeenByModal(seenBy);
  };
  lastGroup.appendChild(el);
}

window.openSeenByModal = function(seenByList) {
  const modal = document.getElementById('seen-by-modal');
  const body = document.getElementById('seen-by-modal-body');
  if (!modal || !body) return;

  if (!seenByList || seenByList.length === 0) {
    body.innerHTML = '<div class="seen-by-empty">No one has seen this message yet.</div>';
  } else {
    body.innerHTML = seenByList
      .map(name => `
        <div class="seen-by-row">
          <i class="fas fa-check-double"></i>
          <span>${window.escapeHTML(name)}</span>
        </div>
      `)
      .join('');
  }

  modal.classList.add('show');
};

window.closeSeenByModal = function(e) {
  if (e && e.target && e.target.id !== 'seen-by-modal') return;
  const modal = document.getElementById('seen-by-modal');
  if (modal) modal.classList.remove('show');
};

function subscribeMessageReads(conversationId) {
  if (readsChannel) {
    window.supabaseClient.removeChannel(readsChannel);
    readsChannel = null;
  }
  if (!conversationId) return;

  readsChannel = window.supabaseClient
    .channel('reads-' + conversationId + '-' + Date.now())
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'message_reads',
      filter: `conversation_id=eq.${conversationId}`
    }, (payload) => {
      const row = payload.new;
      if (!row) return;

      const idx = messageReadsCache.findIndex(r => r.username === row.username);
      if (idx >= 0) {
        messageReadsCache[idx] = {
          username: row.username,
          display_name: row.display_name,
          last_read_at: row.last_read_at
        };
      } else {
        messageReadsCache.push({
          username: row.username,
          display_name: row.display_name,
          last_read_at: row.last_read_at
        });
      }

      renderSeenBy();
    })
    .subscribe();
}

function teardownMessageReads() {
  if (readsChannel) {
    window.supabaseClient.removeChannel(readsChannel);
    readsChannel = null;
  }
  messageReadsCache = [];
  document.querySelectorAll('.msg-seen-by').forEach(el => el.remove());
}

// ═══════════════════════════════════════════════════════════
// ── READ RECEIPTS ──
// ═══════════════════════════════════════════════════════════
function attachAllReceipts() {
  // Per-message seen_at receipts belong to the retired CESC schema.
  document.querySelectorAll('.msg-receipt').forEach(el => el.remove());
  return;
  
  if (!activeChat || activeChat.type !== 'dm') return;

  const groups = Array.from(document.querySelectorAll('.msg-group.own'));
  if (groups.length === 0) return;
  const lastOwn = groups[groups.length - 1];

  const seenAt = lastOwn.dataset.seen_at || '';
  const isSeen = !!seenAt;

  const receipt = document.createElement('div');
  receipt.className = 'msg-receipt ' + (isSeen ? 'seen' : 'delivered');
  receipt.innerHTML = isSeen
    ? '<i class="fas fa-check-double"></i> Seen'
    : '<i class="fas fa-check"></i> Delivered';

  const content = lastOwn.querySelector('.msg-content');
  if (content) content.appendChild(receipt);
}

function updateReceiptForMessage(msg) {
  if (!activeChat || activeChat.type !== 'dm') return;
  if (msg.username !== username) return;

  const group = document.querySelector(`.msg-group[data-id="${msg.id}"]`);
  if (group) group.dataset.seen_at = msg.seen_at || '';

  const ownGroups = Array.from(document.querySelectorAll('.msg-group.own'));
  if (ownGroups.length === 0) return;
  const lastOwn = ownGroups[ownGroups.length - 1];
  if (lastOwn.dataset.id === msg.id) {
    attachAllReceipts();
  }
}

// ═══════════════════════════════════════════════════════════
// ── MESSAGE RENDERING ──
// ═══════════════════════════════════════════════════════════
let lastDate = null, lastUser = null, lastTimestamp = null;

function resetMessageRenderState() {
  lastDate = null; lastUser = null; lastTimestamp = null;
}

function isNearBottom() {
  const container = document.getElementById('messages');
  if (!container) return true;
  const dist = container.scrollHeight - container.scrollTop - container.clientHeight;
  return dist < NEAR_BOTTOM_THRESHOLD_PX;
}

function appendMessage(msg, scroll = true) {
  const container = document.getElementById('messages');
  const loading = container.querySelector('.loading-msgs');
  if (loading) loading.remove();

  if (document.querySelector(`.msg-group[data-id="${msg.id}"]`)) return;

  const wasNearBottom = isNearBottom();

  const msgDate = fmtDate(msg.created_at);
  if (msgDate !== lastDate) {
    const div = document.createElement('div');
    div.className = 'date-divider';
    div.textContent = msgDate;
    container.appendChild(div);
    lastDate = msgDate;
    lastUser = null;
  }

  const timeDiff = lastTimestamp ? (new Date(msg.created_at) - new Date(lastTimestamp)) / 60000 : 999;
  const isContinued = msg.username === lastUser && timeDiff < 5 && !msg.reply_to;

  const group = buildMessageGroup(msg, isContinued);
  container.appendChild(group);
  lastUser = msg.username;
  lastTimestamp = msg.created_at;

  if (scroll && wasNearBottom) {
    container.scrollTop = container.scrollHeight;
  }

  attachAllReceipts();
}

function buildMsgAvatar(uname) {
  const div = document.createElement('div');
  div.className = 'msg-avatar';
  const initial = document.createElement('span');
  initial.textContent = (uname?.[0] || '?').toUpperCase();
  div.appendChild(initial);
  const pfpUrl = window.pfpCache && window.pfpCache[uname];
  if (pfpUrl) {
    const img = document.createElement('img');
    img.src = pfpUrl;
    img.alt = uname;
    img.onload = () => { img.classList.add('loaded'); initial.style.display = 'none'; };
    img.onerror = () => { img.remove(); initial.style.display = ''; };
    div.appendChild(img);
  }
  return div;
}

// ═══════════════════════════════════════════════════════════
// ── CHAT: URL DETECTION + LINK PREVIEW ──
// ═══════════════════════════════════════════════════════════

// Find the first http(s) URL in a plain text string. Returns null if none.
function extractFirstUrl(text) {
  if (!text) return null;
  // Match http(s) URLs. Trailing punctuation (.,!?;:) gets trimmed off.
  const re = /\bhttps?:\/\/[^\s<>"']+/gi;
  const m = text.match(re);
  if (!m || m.length === 0) return null;
  let url = m[0];
  // Strip common trailing punctuation that was probably not part of the URL
  url = url.replace(/[.,!?;:)\]]+$/, '');
  return url;
}

// Turn URLs in plain text into clickable <a> tags. Escapes everything else.
function linkifyText(text) {
  if (!text) return '';
  // Escape first, then linkify
  const escaped = window.escapeHTML(text);
  // URL regex over escaped text — safe because http(s):// won't be altered by escaping
  return escaped.replace(/\bhttps?:\/\/[^\s<>"']+/gi, (match) => {
    // Trim trailing punctuation
    const trailingMatch = match.match(/[.,!?;:)\]]+$/);
    const trailing = trailingMatch ? trailingMatch[0] : '';
    const clean = trailing ? match.slice(0, -trailing.length) : match;
    return `<a href="${clean}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">${clean}</a>${trailing}`;
  });
}

// Extract domain from a URL (without www.)
function extractDomain(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

// Build a link preview card element for the first URL in the message.
// Returns null if no URL exists, or if the message already has an image.
function buildChatLinkPreview(msg) {
  if (!msg || msg.image_url) return null;
  if (!msg.content) return null;
  const url = extractFirstUrl(msg.content);
  if (!url) return null;

  const domain = extractDomain(url);
  if (!domain) return null;

  const card = document.createElement('a');
  card.className = 'chat-link-preview';
  card.href = url;
  card.target = '_blank';
  card.rel = 'noopener noreferrer';
  card.onclick = (e) => e.stopPropagation();

  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
  const fallbackIcon = 'https://www.google.com/s2/favicons?domain=example.com&sz=32';

  card.innerHTML = `
    <div class="chat-link-preview-icon">
      <img src="${faviconUrl}" alt="" onerror="this.src='${fallbackIcon}'"/>
    </div>
    <div class="chat-link-preview-body">
      <div class="chat-link-preview-domain">${window.escapeHTML(domain)}</div>
      <div class="chat-link-preview-url">${window.escapeHTML(url)}</div>
    </div>
    <div class="chat-link-preview-arrow"><i class="fas fa-external-link-alt"></i></div>
  `;

  return card;
}

function buildMessageGroup(msg, isContinued) {
  const group = document.createElement('div');
  group.className = 'msg-group' + (isContinued ? '' : ' first-in-group');
  group.dataset.id = msg.id;
  group.dataset.username = msg.username;
  group.dataset.display_name = msg.display_name || msg.username;
  group.dataset.content = msg.content;
  group.dataset.created_at = msg.created_at;
  group.dataset.image_url = msg.image_url || '';
  group.dataset.seen_at = msg.seen_at || '';

  const displayName = msg.display_name || msg.username;
  const isOwn = msg.username === username;
  if (isOwn) group.classList.add('own');

  const maskedContent = maskBadWords(msg.content);
  const isMentioned = msg.content && username &&
    new RegExp(`@${username}\\b`, 'i').test(msg.content) && !isOwn;

  const actions = document.createElement('div');
  actions.className = 'msg-actions';
  const replyBtn = document.createElement('button');
  replyBtn.className = 'action-btn';
  replyBtn.innerHTML = '<i class="fas fa-reply"></i>';
  replyBtn.onclick = (e) => { e.stopPropagation(); window.startReply(msg.id, displayName, maskedContent.slice(0, 80)); };
  actions.appendChild(replyBtn);
  if (isOwn) {
    const canEdit = canEditMessage(msg.created_at);
    const editBtn = document.createElement('button');
    editBtn.className = 'action-btn' + (!canEdit ? ' disabled' : '');
    editBtn.innerHTML = '<i class="fas fa-edit"></i>';
    if (canEdit) editBtn.onclick = (e) => { e.stopPropagation(); window.startEditMode(msg.id); };
    actions.appendChild(editBtn);
    const delBtn = document.createElement('button');
    delBtn.className = 'action-btn del';
    delBtn.innerHTML = '<i class="fas fa-trash"></i>';
    delBtn.onclick = (e) => { e.stopPropagation(); window.deleteMsg(msg.id); };
    actions.appendChild(delBtn);
  }
  group.appendChild(actions);

  const row = document.createElement('div');
  row.className = 'msg-row';

  let replyHTML = '';
  if (msg.reply_to && msg.reply_username) {
    replyHTML = `
      <div class="reply-quote" onclick="event.stopPropagation(); window.scrollToMsg('${msg.reply_to}')">
        <div class="reply-body">
          <div class="reply-who">${window.escapeHTML(msg.reply_username)}</div>
          <div class="reply-text">${window.escapeHTML(maskBadWords(msg.reply_preview || ''))}</div>
        </div>
      </div>`;
  }
  let imageHTML = '';
  if (msg.image_url) {
    imageHTML = `<img src="${msg.image_url}" alt="Image" onclick="event.stopPropagation(); window.openChatImageModal('${msg.image_url}')"/>`;
  }

  if (!isContinued) {
    row.appendChild(buildMsgAvatar(msg.username));
    const content = document.createElement('div');
    content.className = 'msg-content';
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.innerHTML = `
      ${replyHTML}
      <div class="msg-header">
        <span class="msg-username">${window.escapeHTML(displayName)}</span>
        ${isMentioned ? '<span class="mention-badge">@you</span>' : ''}
        <span class="msg-time">${fmtTime(msg.created_at)}</span>
        ${msg.edited ? '<span class="msg-edited">(edited)</span>' : ''}
      </div>
      <div class="msg-text" id="text-${msg.id}">${linkifyText(maskedContent)} ${imageHTML}</div>    `;
    content.appendChild(bubble);
    row.appendChild(content);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'msg-avatar-placeholder';
    placeholder.innerHTML = `<span class="msg-timestamp-inline">${fmtTime(msg.created_at)}</span>`;
    row.appendChild(placeholder);
    const content = document.createElement('div');
    content.className = 'msg-content';
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.innerHTML = `
      ${replyHTML}
      <div class="msg-text" id="text-${msg.id}">${linkifyText(maskedContent)} ${imageHTML}</div>    `;
    content.appendChild(bubble);
    row.appendChild(content);
  }

  group.appendChild(row);

  // Link preview — only if message has no image and contains a URL
  const linkPreview = buildChatLinkPreview(msg);
  if (linkPreview) {
    const previewWrap = document.createElement('div');
    previewWrap.className = 'chat-link-preview-wrap';
    previewWrap.appendChild(linkPreview);
    group.appendChild(previewWrap);
  }

  attachContextTrigger(group, msg.id);
  return group;
}

// ═══════════════════════════════════════════════════════════
// ── REALTIME (active chat) ──
// ═══════════════════════════════════════════════════════════
function normalizeNainetMessage(row) {
  const profile=(profilesIndexById||{})[row.sender_id]||{},attachments=Array.isArray(row.attachments)?row.attachments:[];
  return {...row,username:profile.username||(row.sender_id===myUserId?username:'member'),display_name:profile.display_name||profile.username||'Member',image_url:attachments.find(a=>a&&a.url)?.url||null,reply_to:row.reply_to_id||null,edited:!!row.edited_at};
}
function setupRealtimeForChat() {
  teardownRealtime();if(!activeChat?.conversationId)return;const filter='conversation_id=eq.'+activeChat.conversationId;
  activeChannel=window.supabaseClient.channel('chat-'+activeChat.conversationId)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter},p=>handleIncoming(normalizeNainetMessage(p.new)))
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'messages',filter},p=>handleMessageUpdate(normalizeNainetMessage(p.new)))
    .on('postgres_changes',{event:'DELETE',schema:'public',table:'messages',filter},p=>document.querySelector('.msg-group[data-id="'+p.old.id+'"]')?.remove()).subscribe();
}

function teardownRealtime() {
  if (activeChannel) {
    window.supabaseClient.removeChannel(activeChannel);
    activeChannel = null;
  }
}

async function handleIncoming(msg) {
  if (!activeChat) return;
  if (msg.conversation_id && activeChat.conversationId && msg.conversation_id !== activeChat.conversationId) return;

  const sys = document.querySelector('#messages .system-msg');
  if (sys) sys.remove();

  if (msg.username && msg.username !== username) {
    if (!document.hidden) playNotificationSound();
    sendChatNotification(msg.display_name || msg.username, msg.content || '', msg.image_url || null);
  }
  if (window.pfpCache && !window.pfpCache[msg.username]) {
    window.supabaseClient.from('profiles').select('pfp_url').eq('username', msg.username).maybeSingle()
      .then(({ data }) => { if (data?.pfp_url) window.pfpCache[msg.username] = data.pfp_url; });
  }
  if (msg.reply_to_id) {
    const { data: reply } = await window.supabaseClient
      .from('messages')
      .select('id,content,sender_id')
      .eq('id', msg.reply_to_id)
      .maybeSingle();
    if (reply) {
      const profile = profilesIndexById[reply.sender_id] || {};
      msg.reply_username = profile.display_name || profile.username || 'Member';
      msg.reply_preview = (reply.content || '').slice(0, 120);
    }
  }
  appendMessage(msg);

  // Their message means they stopped typing
  if (msg.username && msg.username !== username) {
    delete typingState[msg.username];
    renderTypingLine();
  }

  // NAINET read state is tracked per participant, not on individual message rows.
  if (activeChat.conversationId) markConversationRead(activeChat.conversationId);
}

function handleMessageUpdate(msg) {
  const textEl = document.getElementById(`text-${msg.id}`);
  if (textEl) {
    let imageHTML = '';
    if (msg.image_url) {
      imageHTML = `<img src="${msg.image_url}" alt="Image" onclick="event.stopPropagation(); window.openChatImageModal('${msg.image_url}')"/>`;
    }
    textEl.innerHTML = window.escapeHTML(maskBadWords(msg.content)) + ' ' + imageHTML;
    const header = textEl.closest('.msg-content')?.querySelector('.msg-header');
    if (header && msg.edited && !header.querySelector('.msg-edited')) {
      const badge = document.createElement('span');
      badge.className = 'msg-edited';
      badge.textContent = '(edited)';
      header.appendChild(badge);
    }
  }
  const group = document.querySelector(`.msg-group[data-id="${msg.id}"]`);
  if (group) {
    group.dataset.content = msg.content;
    group.dataset.image_url = msg.image_url || '';
    if (msg.seen_at !== undefined) group.dataset.seen_at = msg.seen_at || '';
  }

  if (msg.username === username && msg.seen_at) {
    updateReceiptForMessage(msg);
  }
}

// ═══════════════════════════════════════════════════════════
// ── INBOX REALTIME (all DMs & GCs) ──
// ═══════════════════════════════════════════════════════════
function setupInboxRealtime() {
  if(inboxChannel)window.supabaseClient.removeChannel(inboxChannel);
  inboxChannel=window.supabaseClient.channel('nainet-inbox')
    .on('postgres_changes',{event:'*',schema:'public',table:'messages'},()=>scheduleInboxRefresh())
    .on('postgres_changes',{event:'*',schema:'public',table:'conversation_participants',filter:'user_id=eq.'+myUserId},()=>scheduleInboxRefresh())
    .on('postgres_changes',{event:'*',schema:'public',table:'message_requests'},()=>scheduleInboxRefresh())
    .subscribe();
}

let _inboxRefreshTimeout = null;
function scheduleInboxRefresh() {
  if (_inboxRefreshTimeout) clearTimeout(_inboxRefreshTimeout);
  _inboxRefreshTimeout = setTimeout(async () => {
    _inboxRefreshTimeout = null;
    await loadConversations();
    renderInbox();
  }, 250);
}

function handleInboxMessage(msg, kind) {
  scheduleInboxRefresh();

  if (activeChat) {
    if (activeChat.type === 'dm' && kind === 'dm' && msg.conversation_id === activeChat.conversationId) return;
    if (activeChat.type === 'group' && kind === 'gc' && msg.conversation_id === activeChat.conversationId) return;
  }

  if (msg.username === username) return;

  if (!document.hidden) playNotificationSound();
  sendChatNotification(msg.display_name || msg.username, msg.content || '', msg.image_url || null);

  if (kind === 'dm' && msg.receiver_username === username && !msg.seen_at) {
    window.supabaseClient
      .from('dm_messages')
      .update({ seen_at: new Date().toISOString() })
      .eq('id', msg.id)
      .then(() => {}, () => {});
  }
}

// ═══════════════════════════════════════════════════════════
// ── NOTIFICATIONS ──
// ═══════════════════════════════════════════════════════════
function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = 880; osc.type = 'sine';
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.2);
  } catch {}
}
function updateBadgeCounter() {
  if (document.hidden) {
    if (unreadCount > 0) {
      const label = unreadCount > 99 ? '99+' : unreadCount;
      document.title = `(${label}) NAINET — Chat`;
      if ('setAppBadge' in navigator) navigator.setAppBadge(unreadCount).catch(() => {});
    } else {
      document.title = 'NAINET — Chat';
      if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(() => {});
    }
  }
}
function requestNotificationPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') notificationPermission = true;
}
function askNotificationPermissionOnce() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().then(p => { notificationPermission = p === 'granted'; });
  } else if (Notification.permission === 'granted') {
    notificationPermission = true;
  }
}
function sendGroupedNotification(sender, count) {
  if (!notificationPermission || Notification.permission !== 'granted') return;
  try {
    const message = count > 1 ? `${count} new messages from ${sender}` : `New message from ${sender}`;
    const n = new Notification(`💬 ${count > 1 ? 'Multiple messages' : sender}`, {
      body: message,
      icon: 'https://uploads.onecompiler.io/43m56waex/44huzak7q/232a0cec-1d90-4e0b-8377-41d13d78b763.png',
      tag: 'chat-group'
    });
    n.onclick = function() { window.focus(); n.close(); };
    setTimeout(() => { if (n && !n.closed) n.close(); }, 8000);
  } catch {}
}
function checkForMentions(content, sender) {
  if (!content || !username) return false;
  const re = new RegExp(`@${username}\\b`, 'i');
  const isMentioned = re.test(content);
  if (isMentioned) {
    playNotificationSound();
    if (notificationPermission && Notification.permission === 'granted') {
      try {
        const n = new Notification(`🔔 ${sender} mentioned you!`, {
          body: content.length > 50 ? content.slice(0, 50) + '...' : content,
          icon: 'https://uploads.onecompiler.io/43m56waex/44huzak7q/232a0cec-1d90-4e0b-8377-41d13d78b763.png',
          tag: 'mention-' + Date.now(),
          requireInteraction: true
        });
        n.onclick = function() { window.focus(); n.close(); };
      } catch {}
    }
  }
  return isMentioned;
}
function sendChatNotification(sender, content, imageUrl) {
  if (!document.hidden) return;
  if (sender === username) return;
  if (checkForMentions(content, sender)) {
    unreadCount++;
    updateBadgeCounter();
    return;
  }
  const now = Date.now();
  if (now - lastNotificationTime > 10000 || (pendingNotificationSender && pendingNotificationSender !== sender)) {
    if (pendingNotificationCount > 0 && pendingNotificationSender) {
      sendGroupedNotification(pendingNotificationSender, pendingNotificationCount);
      playNotificationSound();
    }
    pendingNotificationCount = 0;
    pendingNotificationSender = null;
  }
  if (now - lastNotificationTime < NOTIFICATION_COOLDOWN) {
    pendingNotificationCount++;
    if (!pendingNotificationSender) pendingNotificationSender = sender;
    if (notificationTimeout) clearTimeout(notificationTimeout);
    notificationTimeout = setTimeout(() => {
      if (pendingNotificationCount > 0 && pendingNotificationSender) {
        sendGroupedNotification(pendingNotificationSender, pendingNotificationCount);
        playNotificationSound();
        pendingNotificationCount = 0;
        pendingNotificationSender = null;
      }
    }, 3000);
    unreadCount++;
    updateBadgeCounter();
    return;
  }
  lastNotificationTime = now;
  if (!notificationPermission || Notification.permission !== 'granted') return;
  let displayContent = content || '📷 Image';
  if (content && content.length > 60) displayContent = content.slice(0, 60) + '...';
  if (imageUrl && !content) displayContent = '📷 Sent an image';
  try {
    const n = new Notification(`💬 ${sender}`, {
      body: displayContent,
      icon: 'https://uploads.onecompiler.io/43m56waex/44huzak7q/232a0cec-1d90-4e0b-8377-41d13d78b763.png',
      tag: 'chat-message-' + Date.now()
    });
    n.onclick = function() { window.focus(); n.close(); };
    setTimeout(() => { if (n && !n.closed) n.close(); }, 8000);
    unreadCount++;
    updateBadgeCounter();
  } catch {}
}

// ═══════════════════════════════════════════════════════════
// ── MENTION NOTIFICATIONS ──
// ═══════════════════════════════════════════════════════════
function loadMentionSpamMap() {
  try { return JSON.parse(localStorage.getItem(MENTION_SPAM_KEY) || '{}'); } catch { return {}; }
}
function saveMentionSpamMap(map) {
  try { localStorage.setItem(MENTION_SPAM_KEY, JSON.stringify(map)); } catch {}
}
function canSendMentionNotification(recipientUsername) {
  const map = loadMentionSpamMap();
  const key = recipientUsername;
  const now = Date.now();
  const last = map[key] || 0;
  if (now - last < MENTION_SPAM_WINDOW_MS) return false;
  map[key] = now;
  saveMentionSpamMap(map);
  return true;
}
async function sendMentionNotifications(content, messageId) {
  if (!content || !window.session) return;
  const tokens = content.match(/@([a-zA-Z0-9_]+)/g);
  if (!tokens || tokens.length === 0) return;
  const unames = [...new Set(tokens.map(t => t.slice(1).toLowerCase()))];
  const myU = username.toLowerCase();
  const filtered = unames.filter(u => u !== myU);
  if (filtered.length === 0) return;
  const { data: profiles, error } = await window.supabaseClient
    .from('profiles')
    .select('id, username, display_name, pfp_url')
    .in('username', filtered);
  if (error || !profiles || profiles.length === 0) return;
  const toNotify = profiles.filter(p => p.id && canSendMentionNotification(p.username));
  if (toNotify.length === 0) return;
  const inserts = toNotify.map(p => ({
    recipient_id: p.id,
    actor_username: username,
    actor_display_name: currentDisplayName,
    actor_pfp_url: myPfpUrl,
    type: 'chat_mention',
    ref_id: messageId || null,
    preview: content.slice(0, 80)
  }));
  try { await window.supabaseClient.from('notifications').insert(inserts); } catch {}
}

// ═══════════════════════════════════════════════════════════
// ── TYPING INDICATOR ──
// ═══════════════════════════════════════════════════════════
function onInputTyping() {
  // Typing presence is intentionally disabled: NAINET has no typing RPC/table.
}

function stopTyping() {
  clearTimeout(typingTimeout);
  lastTypingSent = 0;
  for (const key in typingState) delete typingState[key];
  const subEl = document.getElementById('chat-head-sub');
  if (subEl) subEl.classList.remove('typing-active');
}

function subscribeTyping() {
  if (typingChannel) {
    window.supabaseClient.removeChannel(typingChannel);
    typingChannel = null;
  }
  if (typingPruneInterval) {
    clearInterval(typingPruneInterval);
    typingPruneInterval = null;
  }
  for (const key in typingState) delete typingState[key];
}

function renderTypingLine() {
  const subEl = document.getElementById('chat-head-sub');
  if (!subEl) return;
  const names = Object.values(typingState).map(v => v.displayName);
  if (names.length === 0) {
    if (activeChat?.type === 'dm' && activeChat.otherUsername) {
      updateActiveStatusLine(activeChat.otherUsername);
    }
    return;
  }
  const text =
    names.length === 1
      ? `${names[0]} is typing…`
      : names.length === 2
      ? `${names[0]} and ${names[1]} are typing…`
      : `${names.length} people are typing…`;
  subEl.textContent = text;
  subEl.classList.add('active-now');
}

// ═══════════════════════════════════════════════════════════
// ── SEND MESSAGE ──
// ═══════════════════════════════════════════════════════════
window.sendMsg = function() {
  const input = document.getElementById('msg-input');
  const text = input.value.trim();
  askNotificationPermissionOnce();
  if (editingId) { saveEdit(); return; }
  if (!activeChat) return;
  if (!text && !pendingImageFile) {
    window.showToast('write something or add an image 💀', 'error');
    return;
  }
  if (!window.session) { window.showToast('Not logged in', 'error'); return; }
  if (isUploading) return;
  const btn = document.getElementById('send-btn');
  btn.disabled = true;
  isUploading = true;
  sendMessageToActive(text, btn);
};

async function sendMessageToActive(text,btn) {
  if(!activeChat||!window.session)return;const clean=(text||'').trim();if(!clean&&!pendingImageFile)return;btn.disabled=true;isUploading=true;let attachment=null;
  if(pendingImageFile&&!activeChat.conversationId){window.showToast('Image attachments are available after the message request is accepted. Send a text request first.','info');btn.disabled=false;isUploading=false;return;}
  let uploadedAttachmentPath=null;
  if(pendingImageFile){
    const file=pendingImageFile,extByType={'image/jpeg':'jpg','image/png':'png','image/gif':'gif','image/webp':'webp'},ext=extByType[file.type];
    if(!ext){window.showToast('Unsupported image type','error');btn.disabled=false;isUploading=false;return;}
    if(file.size>MAX_IMAGE_SIZE){window.showToast('Chat images must be 500 KB or smaller.','error');btn.disabled=false;isUploading=false;return;}
    const path=myUserId+'/'+Date.now()+'_chat.'+ext;
    const {error:upErr}=await window.supabaseClient.storage.from('post-images').upload(path,file,{contentType:file.type});
    if(upErr){window.showToast('Image upload failed: '+upErr.message,'error');btn.disabled=false;isUploading=false;return;}
    uploadedAttachmentPath=path;
    attachment={type:'image',url:window.supabaseClient.storage.from('post-images').getPublicUrl(path).data.publicUrl};
    pendingImageFile=null;document.getElementById('image-preview-wrap')?.classList.remove('show');
  }
  if(!activeChat.conversationId){const {data:requestId,error}=await window.supabaseClient.rpc('send_message_request',{p_recipient_id:activeChat.otherProfile.id,p_initial_message:clean||'📷'});
    if(error){window.showToast('Could not send request: '+error.message,'error');btn.disabled=false;isUploading=false;return;}
    activeChat.pendingRequestId=requestId;window.showToast('Message request sent. It must be accepted before chatting.','success');
  }else{const {data:inserted,error}=await window.supabaseClient.from('messages').insert({conversation_id:activeChat.conversationId,sender_id:myUserId,content:clean,attachments:attachment?[attachment]:[],reply_to_id:replyTo?.id||null}).select('*').single();
    if(error){if(uploadedAttachmentPath)await window.supabaseClient.storage.from('post-images').remove([uploadedAttachmentPath]);window.showToast('Send failed: '+error.message,'error');btn.disabled=false;isUploading=false;return;}appendMessage(normalizeNainetMessage(inserted),false);const container=document.getElementById('messages');if(container)container.scrollTop=container.scrollHeight;
  }
  document.getElementById('msg-input').value='';document.getElementById('msg-input').style.height='auto';btn.disabled=false;isUploading=false;window.cancelReply?.();stopTyping();await loadConversations();renderInbox();
}

async function createDMConversation() {
  if (!activeChat.otherProfile || !activeChat.otherProfile.id) {
    const { data: p } = await window.supabaseClient
      .from('profiles')
      .select('id, username, display_name, pfp_url')
      .eq('username', activeChat.otherUsername)
      .maybeSingle();
    if (!p) {
      window.showToast('User not found', 'error');
      return false;
    }
    activeChat.otherProfile = p;
    profilesIndex[p.username] = p;
  }

  const { data: existing } = await window.supabaseClient
    .from('conversations').select('id').eq('slug', activeChat.slug).maybeSingle();
  if (existing) {
    activeChat.conversationId = existing.id;
    await ensureMembership(existing.id);
    return true;
  }

  const sorted = [username.toLowerCase(), activeChat.otherUsername.toLowerCase()].sort();

  const { data: newConvo, error: cErr } = await window.supabaseClient
    .from('conversations')
    .insert({
      type: 'dm',
      slug: activeChat.slug,
      name: `${sorted[0]}-${sorted[1]}`,
      created_by: window.session.user.id,
      owner_id: null,
      dm_user_a: sorted[0],
      dm_user_b: sorted[1]
    })
    .select('id')
    .single();

  if (cErr) {
    if (cErr.code === '23505') {
      const { data: retry } = await window.supabaseClient
        .from('conversations').select('id').eq('slug', activeChat.slug).maybeSingle();
      if (retry) {
        activeChat.conversationId = retry.id;
        await ensureMembership(retry.id);
        return true;
      }
    }
    console.error('createDMConversation error:', cErr);
    window.showToast('Create conversation failed: ' + cErr.message, 'error');
    return false;
  }

  activeChat.conversationId = newConvo.id;
  activeChat.ephemeral = false;

  const { error: selfErr } = await window.supabaseClient
    .from('conversation_members')
    .insert({
      conversation_id: newConvo.id,
      user_id: window.session.user.id,
      role: 'member'
    })
    .select('user_id')
    .single();

  if (selfErr) {
    console.error('add self as member failed:', selfErr);
    window.showToast('Could not join conversation: ' + selfErr.message, 'error');
    return false;
  }

  if (activeChat.otherProfile?.id) {
    const { error: otherErr } = await window.supabaseClient
      .from('conversation_members')
      .insert({
        conversation_id: newConvo.id,
        user_id: activeChat.otherProfile.id,
        role: 'member'
      })
      .select('user_id')
      .single();

    if (otherErr) {
      console.error('add other as member failed:', otherErr);
      window.showToast('Note: recipient not added yet: ' + otherErr.message, 'error');
    }
  }

  return true;
}

async function ensureMembership(conversationId) {
  const { data: existing } = await window.supabaseClient
    .from('conversation_members')
    .select('user_id')
    .eq('conversation_id', conversationId);

  const existingIds = new Set((existing || []).map(r => r.user_id));
  const toAdd = [];

  if (!existingIds.has(window.session.user.id)) {
    toAdd.push({ conversation_id: conversationId, user_id: window.session.user.id, role: 'member' });
  }
  if (activeChat.otherProfile?.id && !existingIds.has(activeChat.otherProfile.id)) {
    toAdd.push({ conversation_id: conversationId, user_id: activeChat.otherProfile.id, role: 'member' });
  }

  if (toAdd.length === 0) return;

  for (const row of toAdd) {
    const { error } = await window.supabaseClient
      .from('conversation_members')
      .insert(row)
      .select('user_id')
      .single();
    if (error) {
      console.error('ensureMembership insert row failed:', error);
      await window.supabaseClient.from('conversation_members').insert(row);
    }
  }
}

// ═══════════════════════════════════════════════════════════
// ── CHAT-HEAD ACTIONS: refresh + read all ──
// ═══════════════════════════════════════════════════════════
window.refreshChat = async function() {
  const btn = document.getElementById('chat-head-refresh');
  if (btn) btn.classList.add('spinning');

  try {
    await loadProfilesIndex();
    await loadConversations();
    renderInbox();
    if (activeChat) {
      await loadMessagesForChat();
      if (activeChat.conversationId) setupRealtimeForChat();
    }
  } catch (e) {
    console.error('refreshChat:', e);
  }

  setTimeout(() => {
    if (btn) btn.classList.remove('spinning');
  }, 600);
  window.showToast('Refreshed ✅', 'success');
};

window.markAllChatRead = async function() {
  if (!activeChat || !activeChat.conversationId) {
    window.showToast('No chat open', 'info');
    return;
  }
  // Read position is stored on conversation_participants for NAINET.
  await markConversationRead(activeChat.conversationId);
  await loadConversations();
  renderInbox();
  attachAllReceipts();
  window.showToast('Marked all as read ✅', 'success');
};

// ═══════════════════════════════════════════════════════════
// ── EDIT ──
// ═══════════════════════════════════════════════════════════
window.startEditMode = async function(id) {
  const group = document.querySelector(`.msg-group[data-id="${id}"]`);
  if (!group) return;
  const createdAt = group.dataset.created_at;
  if (!canEditMessage(createdAt)) {
    window.showToast('Edit window expired (15 min)', 'error');
    return;
  }
  if (editingId) window.cancelEditMode();
  editingId = id;
  editingMsgCreatedAt = createdAt;
  const currentText = group.dataset.content || '';
  editingImageUrl = group.dataset.image_url || null;
  window.__nainetEditingMessage = {attachments:[]};
  const {data:messageRow} = await window.supabaseClient.from('messages').select('attachments').eq('id',id).maybeSingle();
  if(messageRow)window.__nainetEditingMessage=messageRow;
  document.getElementById('edit-banner').classList.add('show');
  document.getElementById('edit-banner-text').textContent =
    currentText.slice(0, 60) + (currentText.length > 60 ? '...' : '');
  const input = document.getElementById('msg-input');
  input.value = currentText;
  input.focus();
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 160) + 'px';
  const btn = document.getElementById('send-btn');
  btn.innerHTML = '<i class="fas fa-check"></i>';
  btn.classList.add('editing');
  document.getElementById('input-hint').textContent = 'edit message · esc to cancel';
  if (editingImageUrl) {
    document.getElementById('image-preview').src = editingImageUrl;
    document.getElementById('image-preview-size').textContent = 'existing';
    document.getElementById('edit-image-label').style.display = 'block';
    document.getElementById('image-preview-wrap').classList.add('show');
  } else {
    window.removeImage();
  }
  window.cancelReply();
  closeMentionPanel();
};

window.cancelEditMode = function() {
  if (!editingId) return;
  editingId = null;
  editingMsgCreatedAt = null;
  editingImageUrl = null;
  document.getElementById('edit-banner').classList.remove('show');
  const input = document.getElementById('msg-input');
  input.value = '';
  input.style.height = 'auto';
  const btn = document.getElementById('send-btn');
  btn.innerHTML = '<i class="fas fa-arrow-up"></i>';
  btn.classList.remove('editing');
  document.getElementById('input-hint').textContent = 'enter to send · shift+enter for new line · @ to mention';
  window.removeImage();
  closeMentionPanel();
};

async function saveEdit() {
  if (!editingId) return;
  const input = document.getElementById('msg-input');
  const newText = input.value.trim();
  if (!newText && !pendingImageFile && !editingImageUrl) {
    window.showToast('Message cannot be empty', 'error');
    return;
  }
  if (!canEditMessage(editingMsgCreatedAt)) {
    window.showToast('Edit window expired (15 min)', 'error');
    window.cancelEditMode();
    return;
  }

  let image_url = editingImageUrl;
  let newlyUploadedEditPath = null;
  if (pendingImageFile) {
    const extByType = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' };
    const ext = extByType[pendingImageFile.type];
    if (!ext) { window.showToast('Unsupported image type', 'error'); return; }
    if (pendingImageFile.size > MAX_IMAGE_SIZE) { window.showToast('Chat images must be 500 KB or smaller.', 'error'); return; }
    const path = `${window.session.user.id}/${Date.now()}_chat.${ext}`;
    const { error: upErr } = await window.supabaseClient.storage
      .from('post-images').upload(path, pendingImageFile, { contentType: pendingImageFile.type });
    if (upErr) { window.showToast('Image upload failed: ' + upErr.message, 'error'); return; }
    newlyUploadedEditPath = path;
    const { data: urlData } = window.supabaseClient.storage.from('post-images').getPublicUrl(path);
    image_url = urlData.publicUrl;
    pendingImageFile = null;
    document.getElementById('image-preview-wrap').classList.remove('show');
  }

  const currentAttachments = Array.isArray((window.__nainetEditingMessage||{}).attachments) ? window.__nainetEditingMessage.attachments : [];
  let nextAttachments = currentAttachments.filter(a => a && a.type !== 'image');
  if (document.getElementById('image-preview-wrap').classList.contains('show') && image_url) nextAttachments = [...nextAttachments,{type:'image',url:image_url}];
  const updateData = { content: newText || '📷', attachments: nextAttachments };

  const { error } = await window.supabaseClient.from('messages')
    .update(updateData)
    .eq('id', editingId)
    .eq('sender_id', window.session.user.id);

  if (error) {
    if (newlyUploadedEditPath) await window.supabaseClient.storage.from('post-images').remove([newlyUploadedEditPath]);
    window.showToast('Edit failed: ' + error.message, 'error');
    return;
  }

  const group = document.querySelector(`.msg-group[data-id="${editingId}"]`);
  if (group) {
    group.dataset.content = newText;
    group.dataset.image_url = image_url || '';
  }

  if (activeChat && activeChat.type !== 'global') {
    await loadConversations();
    renderInbox();
  }

  window.cancelEditMode();
  window.showToast('Message edited ✅', 'success');
}

// ═══════════════════════════════════════════════════════════
// ── REPLY ──
// ═══════════════════════════════════════════════════════════
window.startReply = function(id, uname, content) {
  if (editingId) window.cancelEditMode();
  replyTo = { id, username: uname, content };
  document.getElementById('reply-banner').classList.add('show');
  document.getElementById('reply-banner-who').textContent = 'replying to ' + uname;
  document.getElementById('reply-banner-text').textContent = content;
  document.getElementById('msg-input').focus();
  closeMentionPanel();
};
window.cancelReply = function() {
  replyTo = null;
  document.getElementById('reply-banner').classList.remove('show');
};
window.scrollToMsg = function(id) {
  const el = document.querySelector(`.msg-group[data-id="${id}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.style.background = 'rgba(74,158,255,0.06)';
  setTimeout(() => { el.style.background = ''; }, 1200);
};

// ═══════════════════════════════════════════════════════════
// ── DELETE ──
// ═══════════════════════════════════════════════════════════
window.deleteMsg = async function(id) {
  if (!confirm('Delete this message? No undo.')) return;
  const { error } = await window.supabaseClient.from('messages')
    .delete()
    .eq('id', id)
    .eq('sender_id', window.session.user.id);
  if (error) { window.showToast('Delete failed: ' + error.message, 'error'); return; }
  document.querySelector(`.msg-group[data-id="${id}"]`)?.remove();

  if (activeChat && activeChat.type !== 'global') {
    await loadConversations();
    renderInbox();
  }
  attachAllReceipts();
  window.showToast('Message deleted', 'success');
};

// ═══════════════════════════════════════════════════════════
// ── EMOJI PICKER ──
// ═══════════════════════════════════════════════════════════
function initEmojiPicker() {
  if (emojiPickerInitialized) return;
  const grid = document.getElementById('emoji-grid');
  if (!grid) return;
  const frag = document.createDocumentFragment();
  EMOJIS.forEach(e => {
    const span = document.createElement('span');
    span.textContent = e;
    span.onclick = () => insertEmoji(e);
    frag.appendChild(span);
  });
  grid.appendChild(frag);
  emojiPickerInitialized = true;
}
function positionEmojiPicker() {
  const picker = document.getElementById('emoji-picker');
  const inputBox = document.getElementById('input-box');
  if (!picker || !inputBox) return;
  const rect = inputBox.getBoundingClientRect();
  const pickerHeight = 280;
  if (rect.top >= pickerHeight + 16) {
    picker.style.bottom = (window.innerHeight - rect.top + 8) + 'px';
    picker.style.top = 'auto';
  } else {
    picker.style.top = (rect.bottom + 8) + 'px';
    picker.style.bottom = 'auto';
  }
  picker.style.left = rect.left + 'px';
  picker.style.width = Math.min(rect.width, 360) + 'px';
}
window.toggleEmojiPicker = function(e) {
  if (e) e.stopPropagation();
  const picker = document.getElementById('emoji-picker');
  if (!picker) return;
  if (!emojiPickerInitialized) initEmojiPicker();
  if (picker.classList.contains('open')) picker.classList.remove('open');
  else {
    positionEmojiPicker();
    picker.classList.add('open');
    closeMentionPanel();
    closeContextMenu();
  }
};
function insertEmoji(emoji) {
  const input = document.getElementById('msg-input');
  const pos = input.selectionStart ?? input.value.length;
  input.value = input.value.slice(0, pos) + emoji + input.value.slice(pos);
  input.selectionStart = input.selectionEnd = pos + emoji.length;
  input.focus();
}

// ═══════════════════════════════════════════════════════════
// ── MENTION PANEL ──
// ═══════════════════════════════════════════════════════════
function positionMentionPanel() {
  const panel = document.getElementById('mention-panel');
  const inputBox = document.getElementById('input-box');
  if (!panel || !inputBox) return;
  const rect = inputBox.getBoundingClientRect();
  const panelHeight = 260;
  if (rect.top >= panelHeight + 16) {
    panel.style.bottom = (window.innerHeight - rect.top + 8) + 'px';
    panel.style.top = 'auto';
  } else {
    panel.style.top = (rect.bottom + 8) + 'px';
    panel.style.bottom = 'auto';
  }
  panel.style.left = rect.left + 'px';
  panel.style.width = Math.min(rect.width, 360) + 'px';
}
function renderMentionPanel() {
  const list = document.getElementById('mention-list');
  if (!list) return;
  if (mentionMatches.length === 0) { closeMentionPanel(); return; }
  list.innerHTML = '';
  mentionMatches.forEach((u, idx) => {
    const row = document.createElement('div');
    row.className = 'mention-row' + (idx === mentionSelectedIndex ? ' selected' : '');
    const av = document.createElement('div');
    av.className = 'mention-avatar';
    const sp = document.createElement('span');
    sp.textContent = (u.username?.[0] || '?').toUpperCase();
    av.appendChild(sp);
    if (u.pfp_url) {
      const img = document.createElement('img');
      img.src = u.pfp_url;
      img.onload = () => { img.classList.add('loaded'); sp.style.display = 'none'; };
      img.onerror = () => img.remove();
      av.appendChild(img);
    }
    row.appendChild(av);
    const text = document.createElement('div');
    text.className = 'mention-text';
    const dn = document.createElement('div');
    dn.className = 'mention-display';
    dn.textContent = u.display_name || u.username;
    const un = document.createElement('div');
    un.className = 'mention-username';
    un.textContent = '@' + u.username;
    text.appendChild(dn); text.appendChild(un);
    row.appendChild(text);
    row.onclick = (e) => { e.stopPropagation(); selectMention(u); };
    row.onmouseenter = () => { mentionSelectedIndex = idx; renderMentionPanel(); };
    list.appendChild(row);
  });
}
function openMentionPanel() {
  const panel = document.getElementById('mention-panel');
  if (!panel) return;
  if (!mentionPanelOpen) {
    mentionPanelOpen = true;
    positionMentionPanel();
    panel.classList.add('open');
  }
}
function closeMentionPanel() {
  const panel = document.getElementById('mention-panel');
  if (!panel) return;
  panel.classList.remove('open');
  mentionPanelOpen = false;
  mentionMatches = [];
  mentionSelectedIndex = 0;
  mentionQueryStart = -1;
}
function selectMention(user) {
  const input = document.getElementById('msg-input');
  const value = input.value;
  const cursorPos = input.selectionStart ?? value.length;
  if (mentionQueryStart < 0) return;
  const before = value.slice(0, mentionQueryStart);
  const after = value.slice(cursorPos);
  const inserted = `@${user.username} `;
  input.value = before + inserted + after;
  const newPos = (before + inserted).length;
  input.selectionStart = input.selectionEnd = newPos;
  input.focus();
  closeMentionPanel();
}
function updateMentionPanelForInput() {
  const input = document.getElementById('msg-input');
  const value = input.value;
  const cursorPos = input.selectionStart ?? value.length;
  const beforeCursor = value.slice(0, cursorPos);
  const lastAt = beforeCursor.lastIndexOf('@');
  if (lastAt === -1) { closeMentionPanel(); return; }
  const between = beforeCursor.slice(lastAt + 1);
  if (!/^[a-zA-Z0-9_]*$/.test(between)) { closeMentionPanel(); return; }
  mentionQueryStart = lastAt;
  const q = between.toLowerCase();
  const matches = Object.values(profilesIndex).filter(p => {
    if (!p || p.username === username) return false;
    const u = (p.username || '').toLowerCase();
    const d = (p.display_name || '').toLowerCase();
    return u.includes(q) || d.includes(q);
  }).slice(0, 5);
  mentionMatches = matches;
  if (mentionMatches.length === 0) { closeMentionPanel(); return; }
  mentionSelectedIndex = 0;
  renderMentionPanel();
  openMentionPanel();
}

// ═══════════════════════════════════════════════════════════
// ── IMAGE HANDLERS ──
// ═══════════════════════════════════════════════════════════
window.handleImageUpload = function(e) {
  const file = e.target.files[0];
  if (!file) return;
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
  if (!allowedTypes.has(file.type)) {
    window.showToast('Use a JPEG, PNG, GIF or WebP image', 'error');
    e.target.value = '';
    return;
  }
  if (file.size > MAX_IMAGE_SIZE) {
    window.showToast(`Image too large (${(file.size/1024).toFixed(0)}KB). Max 500KB 💀`, 'error');
    e.target.value = '';
    return;
  }
  pendingImageFile = file;
  const reader = new FileReader();
  reader.onload = ev => {
    document.getElementById('image-preview').src = ev.target.result;
    document.getElementById('image-preview-size').textContent = (file.size / 1024).toFixed(1) + ' KB';
    document.getElementById('edit-image-label').style.display = 'none';
    document.getElementById('image-preview-wrap').classList.add('show');
  };
  reader.readAsDataURL(file);
  e.target.value = '';
};
window.removeImage = function() {
  pendingImageFile = null;
  editingImageUrl = null;
  document.getElementById('image-preview-wrap').classList.remove('show');
  document.getElementById('image-preview').src = '';
  document.getElementById('edit-image-label').style.display = 'none';
};
window.insertNewline = function() {
  const input = document.getElementById('msg-input');
  const pos = input.selectionStart;
  input.value = input.value.slice(0, pos) + '\n' + input.value.slice(pos);
  input.selectionStart = input.selectionEnd = pos + 1;
  input.focus();
};
window.openChatImageModal = function(url) {
  const modal = document.getElementById('chat-img-modal');
  document.getElementById('chat-modal-img').src = url;
  modal.classList.add('show');
};
window.closeChatImageModal = function() {
  document.getElementById('chat-img-modal').classList.remove('show');
};

// ═══════════════════════════════════════════════════════════
// ── CONTEXT MENU ──
// ═══════════════════════════════════════════════════════════
function openContextMenu(msgId) {
  const group = document.querySelector(`.msg-group[data-id="${msgId}"]`);
  if (!group) return;
  contextMenuOpen = true;
  const menu = document.getElementById('context-menu');
  const body = menu.querySelector('.ctx-menu-body');
  body.innerHTML = '';
  const isOwn = group.classList.contains('own');
  const content = group.dataset.content || '';
  const createdAt = group.dataset.created_at;
  const canEdit = isOwn && canEditMessage(createdAt);
  const displayName = group.dataset.display_name || group.dataset.username;

  const replyBtn = document.createElement('button');
  replyBtn.className = 'ctx-item';
  replyBtn.innerHTML = '<i class="fas fa-reply"></i> Reply';
  replyBtn.onclick = () => { closeContextMenu(); window.startReply(msgId, displayName, maskBadWords(content).slice(0, 80)); };
  body.appendChild(replyBtn);

  const copyBtn = document.createElement('button');
  copyBtn.className = 'ctx-item';
  copyBtn.innerHTML = '<i class="fas fa-copy"></i> Copy';
  copyBtn.onclick = async () => {
    closeContextMenu();
    try { await navigator.clipboard.writeText(content); window.showToast('copied 📋', 'success'); }
    catch { window.showToast('copy failed', 'error'); }
  };
  body.appendChild(copyBtn);

  if (isOwn) {
    const editBtn = document.createElement('button');
    editBtn.className = 'ctx-item' + (!canEdit ? ' disabled' : '');
    editBtn.innerHTML = '<i class="fas fa-edit"></i> Edit' + (!canEdit ? ' <span style="opacity:0.5;font-size:0.7rem">(expired)</span>' : '');
    if (canEdit) editBtn.onclick = () => { closeContextMenu(); window.startEditMode(msgId); };
    body.appendChild(editBtn);

    const delBtn = document.createElement('button');
    delBtn.className = 'ctx-item danger';
    delBtn.innerHTML = '<i class="fas fa-trash"></i> Delete';
    delBtn.onclick = () => { closeContextMenu(); window.deleteMsg(msgId); };
    body.appendChild(delBtn);
  } else {
    // Not your message → Report option
    const reportBtn = document.createElement('button');
    reportBtn.className = 'ctx-item danger';
    reportBtn.innerHTML = '<i class="fas fa-flag"></i> Report';
    const msgPreview = (content || '').slice(0, 60);
    reportBtn.onclick = () => {
      closeContextMenu();
      const targetType = activeChat.type === 'global'
        ? 'dm_message'     // use valid enum — global chat uses "messages" table but the enum doesn't have a specific "chat_message" value
        : activeChat.type === 'dm'
          ? 'dm_message'
          : 'gc_message';
      window.openQuickReport(targetType, msgId, msgPreview);
    };
    body.appendChild(reportBtn);
  }
  menu.classList.add('open');
}
function closeContextMenu() {
  const menu = document.getElementById('context-menu');
  if (menu) menu.classList.remove('open');
  contextMenuOpen = false;
}
function attachContextTrigger(group, msgId) {
  group.addEventListener('dblclick', (e) => {
    if (chatLayout !== 'meta') return;
    e.preventDefault(); e.stopPropagation();
    openContextMenu(msgId);
  });
  const startTouch = (e) => {
    if (chatLayout !== 'meta') return;
    if (e.target.closest('button, a, img')) return;
    if (e.target.closest('.reply-quote')) return;
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      openContextMenu(msgId);
      if (navigator.vibrate) navigator.vibrate(30);
    }, LONG_PRESS_MS);
  };
  const cancelTouch = () => { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; } };
  group.addEventListener('touchstart', startTouch, { passive: true });
  group.addEventListener('touchend', cancelTouch);
  group.addEventListener('touchcancel', cancelTouch);
  group.addEventListener('mousedown', (e) => {
    if (chatLayout !== 'meta') return;
    if (e.button !== 0) return;
    if (e.target.closest('button, a, img')) return;
    if (e.target.closest('.reply-quote')) return;
    longPressStartPos = { x: e.clientX, y: e.clientY };
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      openContextMenu(msgId);
    }, LONG_PRESS_MS);
  });
  group.addEventListener('mouseup', () => { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; } longPressStartPos = null; });
  group.addEventListener('mousemove', (e) => {
    if (!longPressStartPos) return;
    const dx = Math.abs(e.clientX - longPressStartPos.x);
    const dy = Math.abs(e.clientY - longPressStartPos.y);
    if (dx > 15 || dy > 15) {
      if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
      longPressStartPos = null;
    }
  });
}

// ═══════════════════════════════════════════════════════════
// ── GLOBAL CLICK HANDLERS ──
// ═══════════════════════════════════════════════════════════
document.addEventListener('click', (e) => {
  const picker = document.getElementById('emoji-picker');
  if (picker && picker.classList.contains('open')) {
    if (!picker.contains(e.target) && !e.target.closest('#emoji-btn')) picker.classList.remove('open');
  }
  if (mentionPanelOpen) {
    const panel = document.getElementById('mention-panel');
    if (panel && !panel.contains(e.target) && e.target.id !== 'msg-input') closeMentionPanel();
  }
  if (contextMenuOpen) {
    const menu = document.getElementById('context-menu');
    if (menu && !menu.contains(e.target) && !e.target.closest('.msg-group')) closeContextMenu();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.getElementById('emoji-picker')?.classList.remove('open');
    closeMentionPanel();
    closeContextMenu();
    if (editingId) window.cancelEditMode();
    window.closeChatImageModal();
    const noteModal = document.getElementById('note-modal');
    if (noteModal && noteModal.classList.contains('show')) window.closeNoteModal();
  }
});
window.addEventListener('scroll', () => {
  const ep = document.getElementById('emoji-picker');
  if (ep && ep.classList.contains('open')) positionEmojiPicker();
  if (mentionPanelOpen) positionMentionPanel();
}, { passive: true });
window.addEventListener('resize', () => {
  const ep = document.getElementById('emoji-picker');
  if (ep && ep.classList.contains('open')) positionEmojiPicker();
  if (mentionPanelOpen) positionMentionPanel();
});

// ═══════════════════════════════════════════════════════════
// ── BACK BUTTON (mobile) ──
// ═══════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  const backBtn = document.getElementById('chat-back-btn');
  if (backBtn) backBtn.onclick = () => { closeChat(); };

  const noteInput = document.getElementById('note-input');
  if (noteInput) noteInput.addEventListener('input', updateNoteCharCount);
});

// ═══════════════════════════════════════════════════════════
// ── INPUT HANDLERS ──
// ═══════════════════════════════════════════════════════════
function initMsgInput() {
  const ta = document.getElementById('msg-input');
  if (!ta) return;
  ta.addEventListener('input', function () {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 160) + 'px';
    updateMentionPanelForInput();
    if (activeChat && activeChat.conversationId) {
      if (this.value.trim().length > 0) onInputTyping();
      else stopTyping();
    }
  });
  ta.addEventListener('keydown', e => {
    if (mentionPanelOpen && mentionMatches.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); mentionSelectedIndex = (mentionSelectedIndex + 1) % mentionMatches.length; renderMentionPanel(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); mentionSelectedIndex = (mentionSelectedIndex - 1 + mentionMatches.length) % mentionMatches.length; renderMentionPanel(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); selectMention(mentionMatches[mentionSelectedIndex]); return; }
      if (e.key === 'Escape') { e.preventDefault(); closeMentionPanel(); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); window.sendMsg(); }
    if (e.key === 'Escape' && editingId) window.cancelEditMode();
  });
  ta.addEventListener('blur', () => { setTimeout(() => { if (mentionPanelOpen) closeMentionPanel(); }, 200); });
  ta.addEventListener('click', () => updateMentionPanelForInput());
}

// ═══════════════════════════════════════════════════════════
// ── CHAT AD DEBUG HOOKS ──
// ═══════════════════════════════════════════════════════════
window.openChatAdView = openChatAdView;
window.closeChatAdView = closeChatAdView;
window.refreshChatAds = () => {
  renderInbox();
};

// ═══════════════════════════════════════════════════════════
// ── PAGE INIT ──
// ═══════════════════════════════════════════════════════════
async function pageInit() {
  definePageSteps();
  nextLoadingStep();
  loadChatLayout();
  await loadBadWords();

  nextLoadingStep();
  nextLoadingStep();
  nextLoadingStep();

  requestNotificationPermission();
  document.addEventListener('visibilitychange', () => {
    isPageVisible = !document.hidden;
    if (isPageVisible) {
      unreadCount = 0;
      document.title = 'NAINET — Chat';
      if ('clearAppBadge' in navigator) navigator.clearAppBadge().catch(() => {});
      window.updateLastSeen?.();
    }
  });

  const sess = window.session;
  if (!sess) return;

  const { data: profile } = await window.supabaseClient
    .from('profiles')
    .select('username, display_name, pfp_url')
    .eq('id', window.session.user.id)
    .single();

  if (window.currentUser) {
    window.currentUser.username = profile?.username || window.currentUser.username;
    window.currentUser.display_name = profile?.display_name || profile?.username;
    window.currentUser.pfp_url = profile?.pfp_url || null;
  }

  username = window.currentUser.username || 'user';
  currentDisplayName = window.currentUser.display_name || username;
  myPfpUrl = window.currentUser.pfp_url || null;
  myUserId = window.session.user.id;

  const chipName = document.getElementById('chip-name');
  const ddName = document.getElementById('dd-name');
  const chipInitial = document.getElementById('chip-initial');
  if (chipName) chipName.textContent = currentDisplayName;
  if (ddName) ddName.textContent = currentDisplayName;
  if (chipInitial) chipInitial.textContent = (currentDisplayName[0] || '?').toUpperCase();
  if (myPfpUrl) {
    const av = document.getElementById('chip-av');
    if (av) {
      const initial = av.querySelector('span');
      const img = document.createElement('img');
      img.src = myPfpUrl;
      img.onload = () => { img.classList.add('loaded'); if (initial) initial.style.display = 'none'; };
      img.onerror = () => img.remove();
      av.appendChild(img);
    }
  }

  await loadProfilesIndex();

  // NAINET uses private conversations; the legacy public global chat is disabled.

  nextLoadingStep();
  await loadConversations();
  renderInbox();
  setupInboxRealtime();
  setupProfilesRealtime();

  // Notes are not part of the current NAINET schema; keep legacy UI code dormant.
  const notesRow = document.getElementById('notes-row');
  if (notesRow) notesRow.hidden = true;

  startChatAdRotation();

  nextLoadingStep();
  nextLoadingStep();

  initSearchInput();
  initMsgInput();

  nextLoadingStep();

  const slug = parseChatRoute();
  if (slug) {
    await openChatBySlug(slug);
  } else {
    closeChat();
  }
}

// Cleanup on unload
window.addEventListener('beforeunload', () => {
  teardownRealtime();
  teardownMessageReads();
  stopActiveStatusTicker();
  stopChatAdRotation();
  stopTyping();
  if (typingChannel) { window.supabaseClient.removeChannel(typingChannel); typingChannel = null; }
  if (typingPruneInterval) { clearInterval(typingPruneInterval); typingPruneInterval = null; }
  if (inboxChannel) { window.supabaseClient.removeChannel(inboxChannel); inboxChannel = null; }
  if (notesChannel) { window.supabaseClient.removeChannel(notesChannel); notesChannel = null; }
  if (profilesChannel) { window.supabaseClient.removeChannel(profilesChannel); profilesChannel = null; }
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initPage(pageInit));
} else {
  initPage(pageInit);
}

/* Group details and membership controls */
window.openGroupDetails=openGroupDetails;
window.closeGroupDetails=closeGroupDetails;
window.saveGroupDetails=saveGroupDetails;
window.addGroupMembers=addGroupMembers;
window.leaveGroupConversation=leaveGroupConversation;
async function openGroupDetails(){
  if(!activeChat||activeChat.type!=='group')return;
  const modal=document.getElementById('group-details-modal');if(!modal)return;
  modal.classList.add('show');
  const nameInput=document.getElementById('group-details-name');
  if(nameInput)nameInput.value=activeChat.displayName||'';
  const isOwner=conversationsCache.some(c=>c.id===activeChat.conversationId&&c.createdBy===myUserId);
  if(nameInput)nameInput.disabled=!isOwner;
  const save=document.getElementById('group-details-save');if(save)save.style.display=isOwner?'':'none';
  const add=document.getElementById('group-details-add-wrap');if(add)add.style.display=isOwner?'':'none';
  await refreshGroupDetailsMembers();
}
function closeGroupDetails(){document.getElementById('group-details-modal')?.classList.remove('show');}
async function refreshGroupDetailsMembers(){
  const box=document.getElementById('group-details-members');if(!box||!activeChat?.conversationId)return;
  box.textContent='Loading members…';
  const {data:rows,error}=await window.supabaseClient.from('conversation_participants').select('user_id,participant_role,joined_at').eq('conversation_id',activeChat.conversationId).order('joined_at',{ascending:true});
  if(error){box.textContent='Could not load members.';return;}
  const ids=(rows||[]).map(x=>x.user_id);
  const {data:profiles}=ids.length?await window.supabaseClient.from('profiles').select('id,username,display_name,pfp_url').in('id',ids):{data:[]};
  const map=new Map((profiles||[]).map(p=>[p.id,p]));
  box.replaceChildren();
  const heading=document.createElement('strong');heading.textContent='Members ('+rows.length+')';box.appendChild(heading);
  (rows||[]).forEach(row=>{const p=map.get(row.user_id);const item=document.createElement('div');item.className='group-details-member';const label=document.createElement('span');label.textContent=(p?.display_name||p?.username||'Member')+(row.user_id===activeChat.createdBy?' · Owner':'');const handle=document.createElement('small');handle.textContent=p?.username?'@'+p.username:'';item.append(label,handle);box.appendChild(item);});
}
async function saveGroupDetails(){
  if(!activeChat||activeChat.type!=='group')return;
  const title=(document.getElementById('group-details-name')?.value||'').trim();if(!title){window.showToast('Enter a group name.','error');return;}
  const {error}=await window.supabaseClient.from('conversations').update({title}).eq('id',activeChat.conversationId).eq('created_by',myUserId);
  if(error){window.showToast(error.message||'Could not rename group.','error');return;}
  activeChat.displayName=title;const head=document.getElementById('chat-head-name');if(head)head.textContent=title;
  await loadConversations();renderInbox();window.showToast('Group name updated.','success');
}
async function addGroupMembers(){
  if(!activeChat||activeChat.type!=='group')return;
  const raw=(document.getElementById('group-details-add')?.value||'').trim();
  const names=[...new Set(raw.split(/[,\\s]+/).map(x=>x.replace(/^@/,'').toLowerCase()).filter(Boolean))];
  if(!names.length){window.showToast('Enter at least one username.','error');return;}
  if(names.includes(username.toLowerCase())){window.showToast('You are already in this group.','error');return;}
  const {data:found,error}=await window.supabaseClient.from('profiles').select('id,username').in('username',names);
  if(error){window.showToast(error.message||'Could not find members.','error');return;}
  const byName=new Map((found||[]).map(p=>[p.username.toLowerCase(),p]));
  const missing=names.filter(n=>!byName.has(n));if(missing.length){window.showToast('Unknown usernames: '+missing.map(n=>'@'+n).join(', '),'error');return;}
  const {data:existing,error:memberError}=await window.supabaseClient.from('conversation_participants').select('user_id').eq('conversation_id',activeChat.conversationId).in('user_id',found.map(p=>p.id));
  if(memberError){window.showToast(memberError.message||'Could not check members.','error');return;}
  const existingIds=new Set((existing||[]).map(x=>x.user_id));const add=found.filter(p=>!existingIds.has(p.id));
  if(!add.length){window.showToast('Those users are already members.','info');return;}
  const {error:insertError}=await window.supabaseClient.from('conversation_participants').insert(add.map(p=>({conversation_id:activeChat.conversationId,user_id:p.id,participant_role:'member'})));
  if(insertError){window.showToast(insertError.message||'Could not add members.','error');return;}
  document.getElementById('group-details-add').value='';await loadConversations();await refreshGroupDetailsMembers();
  const sub=document.getElementById('chat-head-sub');if(sub)sub.textContent=(add.length+(activeChat.memberCount||0))+' members';
  window.showToast('Members added.','success');
}
async function leaveGroupConversation(){
  if(!activeChat||activeChat.type!=='group')return;
  if(!window.confirm('Leave this group? You will no longer see its messages.'))return;
  const id=activeChat.conversationId;
  const {error}=await window.supabaseClient.from('conversation_participants').delete().eq('conversation_id',id).eq('user_id',myUserId);
  if(error){window.showToast(error.message||'Could not leave group.','error');return;}
  closeGroupDetails();activeChat=null;closeChat();await loadConversations();renderInbox();window.showToast('You left the group.','success');
}
