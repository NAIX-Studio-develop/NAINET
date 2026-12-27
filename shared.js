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
// Static-page navigation works on GitHub Pages, OneCompiler, and local previews.
function appPath(path = '') {
  const clean = String(path || '').replace(/^\/+|\/+$/g, '');
  return './' + (clean ? clean + '.html' : 'index.html');
}

