// Header & footer + penanda menu aktif.
import { html, render, $, on, esc } from './util.js';
import { session, Auth } from './api.js';
import { toast } from './ui.js';
import { navigate } from './router.js';

export function renderHeader(path) {
  const u = session.user;
  const act = (p) => (path === p || (p !== '/' && path.startsWith(p)) ? 'active' : '');
  const links = html`
    <a href="#/" class="${path === '/' ? 'active' : ''}">Beranda</a>
    <a href="#/trips" class="${act('/trips')}">Cari Tiket</a>
    ${u && html`<a href="#/account/orders" class="${act('/account')}">Pesanan Saya</a>`}
    ${u?.role === 'admin' && html`<a href="#/admin" class="${act('/admin')}">Admin Panel</a>`}`;
  const right = u
    ? html`<div class="user-menu" id="um">
        <button class="user-trigger" data-um aria-haspopup="true"><span class="avatar">${(u.name || '?').trim().charAt(0)}</span><span class="nm">${u.name}</span></button>
        <div class="dropdown">
          <div style="padding:8px 14px;font-size:13px;color:#777">${u.email}</div><div class="sep"></div>
          <a href="#/account/orders">Pesanan Saya</a>
          <a href="#/account/history">Riwayat Pesanan</a>
          <a href="#/account/profile">Profil</a>
          ${u.role === 'admin' && html`<a href="#/admin">Admin Panel</a>`}
          <div class="sep"></div><button data-logout>Keluar</button>
        </div></div>`
    : html`<a class="btn btn-outline" href="#/login">Masuk</a><a class="btn btn-light" href="#/register">Daftar</a>`;
  render($('#header'), html`<header class="site-header" id="sh"><div class="wrap">
    <a class="brand" href="#/" aria-label="LTrans"><img src="img/logo.png" alt="LTrans"></a>
    <nav class="nav">${links}</nav>
    <div class="header-actions">${right}</div>
    <button class="burger" aria-label="Menu" data-burger>&#9776;</button>
  </div></header>`);
}

export function bindHeader() {
  const h = $('#header');
  on(h, 'click', '[data-burger]', () => $('#sh').classList.toggle('open'));
  on(h, 'click', '[data-um]', (e) => { e.stopPropagation(); $('#um').classList.toggle('open'); });
  on(h, 'click', '.nav a', () => $('#sh')?.classList.remove('open'));
  on(h, 'click', '[data-logout]', doLogout);
  document.addEventListener('click', (e) => { if (!e.target.closest('#um')) $('#um')?.classList.remove('open'); });
}

export async function doLogout() {
  try { await Auth.logout(); } catch { /* token mungkin sudah tidak valid; tetap keluar */ }
  session.clear();
  sessionStorage.removeItem('ltrans_booking');
  toast('Anda telah keluar.');
  navigate('/');
}

export function renderFooter() {
  const col = (t, items) => html`<div class="footer-col"><h4>${t}</h4><ul>${items.map((i) => html`<li>${i}</li>`)}</ul></div>`;
  render($('#footer'), html`<footer class="site-footer">
    <div class="footer-top"><div class="wrap">
      <div class="footer-grid">
        <div><img class="footer-logo" src="img/logo.png" alt="LTrans"></div>
        ${col('Layanan', ['Booking Online', 'Pelayanan Prima', 'Berita Terbaru', 'Pencarian Agen'])}
        ${col('Perusahaan', ['Sejarah', 'Visi Misi', 'Nilai Perusahaan', 'Esensi Layanan'])}
        ${col('Lainnya', ['Karir', 'Merchant', 'Syarat dan Ketentuan', 'Kebijakan Privasi', 'FAQ'])}
        <div><div class="pay-chips">${['Mastercard', 'BCA', 'Permata', 'Alfamart', 'VISA', 'CIMB', 'BRI', 'Indomaret', 'Mandiri', 'OVO', 'ShopeePay', 'QRIS'].map((x) => html`<span>${x}</span>`)}</div></div>
      </div>
      <div class="footer-address"><h3>PT LTrans Transport</h3><p>Head Office : Jl. Temu Putih - Pancawaringin km 0,75, Cilegon - Banten 57771</p></div>
    </div></div>
    <div class="footer-copy">©Copyright 2026, LTrans Transport, All Rights Reserved</div>
  </footer>`);
}
