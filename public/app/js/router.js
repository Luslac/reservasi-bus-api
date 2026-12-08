// Router hash sederhana: #/path?query. Mendukung guard (guest/auth/admin) dan cleanup per halaman.
import { session, onSessionExpired } from './api.js';
import { render, $, html } from './util.js';
import { renderHeader, renderFooter, bindHeader } from './layout.js';
import { toast } from './ui.js';

const routes = [];
let cleanup = null;
let token = 0;

export function route(pattern, loader, guard = 'any') {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:([a-z]+)/gi, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ re, keys, loader, guard });
}

export const parseHash = () => {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = h.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(query)) };
};

export function navigate(to, replace = false) {
  const target = '#' + to;
  if (location.hash === target) return dispatch();
  if (replace) location.replace(target); else location.hash = target;
}

export const currentUrl = () => location.hash.replace(/^#/, '') || '/';
// Hanya izinkan tujuan internal (path diawali '/') agar tidak jadi open-redirect.
export const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/');
export const loginUrl = (next) => '/login?next=' + encodeURIComponent(next || currentUrl());

async function dispatch() {
  const { path, query } = parseHash();
  const my = ++token;
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
  document.querySelectorAll('.modal-back').forEach((m) => m.remove());
  document.body.style.overflow = '';

  const hit = routes.find((r) => r.re.test(path));
  const user = session.user;
  if (!hit) { renderHeader(path); renderFooter(); render($('#view'), html`<div class="wrap"><div class="empty"><h3>Halaman tidak ditemukan</h3><p>Alamat yang Anda tuju tidak tersedia.</p><a class="btn btn-primary" href="#/">Ke Beranda</a></div></div>`); return; }
  const params = {};
  const m = path.match(hit.re);
  hit.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));

  if (hit.guard === 'guest' && user) return navigate(safeNext(query.next), true);
  if ((hit.guard === 'auth' || hit.guard === 'admin') && !session.token) return navigate(loginUrl(currentUrl()), true);
  if (hit.guard === 'admin' && user?.role !== 'admin') { toast('Halaman ini khusus admin.', 'err'); return navigate('/', true); }

  renderHeader(path);
  renderFooter();
  const view = $('#view');
  render(view, html`<div class="page-loader"><span class="spinner dark"></span></div>`);
  window.scrollTo(0, 0);
  try {
    const mod = await hit.loader();
    if (my !== token) return;
    const result = await mod.default({ view, params, query, path });
    if (my !== token) { if (typeof result === 'function') result(); return; }
    if (typeof result === 'function') cleanup = result;
  } catch (e) {
    if (my !== token) return;
    console.error(e);
    render(view, html`<div class="wrap"><div class="empty"><h3>Terjadi kesalahan</h3><p>${e.message || 'Gagal memuat halaman.'}</p><button class="btn btn-primary" onclick="location.reload()">Muat Ulang</button></div></div>`);
  }
}

export function start() {
  bindHeader();
  onSessionExpired(() => { toast('Sesi berakhir, silakan login kembali.', 'err'); const here = currentUrl(); navigate(loginUrl(here)); });
  window.addEventListener('hashchange', dispatch);
  dispatch();
}
