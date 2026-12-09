// Akun pelanggan: Pesanan Saya, Riwayat, Profil
import { html, render, $, on, rupiah, dateMid, bookingCode, statusBadge, PAY_LABEL, todayYmd } from '../util.js';
import { fetchAll, Reservations, errorText, session, Auth } from '../api.js';
import { confirmBox, toast } from '../ui.js';
import { doLogout } from '../layout.js';

function shell(active, title, inner) {
  const u = session.user;
  return html`<div class="page-bg" style="background-image:none"><div class="wrap page-body" style="padding-top:36px"><div class="account">
    <aside><div class="profile-card"><span class="avatar">${(u.name || '?').charAt(0)}</span><div><b>${u.name}</b><small>${u.email}</small><span class="role-tag ${u.role}">${u.role === 'admin' ? 'ADMIN' : 'PELANGGAN'}</span></div></div>
      <nav class="side-menu">
        <a href="#/account/profile" class="${active === 'profile' ? 'active' : ''}">Data Profil</a>
        <a href="#/account/orders" class="${active === 'orders' ? 'active' : ''}">Pesanan Saya</a>
        <a href="#/account/history" class="${active === 'history' ? 'active' : ''}">Riwayat Pesanan</a>
        <button data-logout2>Keluar</button></nav></aside>
    <section><h1>${title}</h1><div id="content">${inner}</div></section></div></div></div>`;
}

const skeleton = html`<div class="skeleton" style="height:120px;margin-bottom:12px"></div><div class="skeleton" style="height:120px"></div>`;
const emptyState = (text) => html`<div class="card empty"><h3>${text}</h3><p>Yuk pesan perjalanan nyaman bersama LTrans.</p><a class="btn btn-primary" href="#/trips">Pesan Tiket</a></div>`;

function orderCard(r) {
  const t = r.trip, past = t.tanggal_berangkat < todayYmd();
  return html`<article class="order"><div class="order-top"><div><div class="rt">${t.route.asal} → ${t.route.tujuan}</div>
      <div class="sub">${dateMid(t.tanggal_berangkat)} · ${t.jam_berangkat} · ${t.bus.tipe_bus} · ${bookingCode(r.id)}</div></div>${statusBadge(r.status)}</div>
    <div class="order-mid"><div><div class="sub">${r.status === 'cancelled' ? 'Pesanan dibatalkan' : `${r.jumlah_kursi} kursi: ${r.passengers.map((p) => p.seat_number).join(', ')}`} · ${PAY_LABEL[r.payment_status] || ''}</div>
        <div class="tot">${rupiah(r.total_harga)}</div>
        ${r.status === 'pending' && html`<div class="holdline">Bayar sebelum waktu habis (sisa ±${Math.ceil(r.hold_seconds_left / 60)} menit)</div>`}</div>
      <div class="actions">
        ${r.status === 'pending' && html`<a class="btn btn-primary btn-sm" href="#/payment/${r.id}">Bayar</a><button class="btn btn-danger btn-sm" data-cancel="${r.id}">Batalkan</button>`}
        ${r.status === 'confirmed' && html`<a class="btn btn-primary btn-sm" href="#/ticket/${r.id}">Lihat Tiket</a>${!past && html`<button class="btn btn-danger btn-sm" data-cancel="${r.id}">Batalkan</button>`}`}
        ${r.status === 'cancelled' && html`<a class="btn btn-ghost btn-sm" href="#/reservation/${r.id}">Detail</a>`}</div></div></article>`;
}

async function listPage(view, active, title, pick, emptyText) {
  render(view, shell(active, title, skeleton));
  on(view, 'click', '[data-logout2]', doLogout);
  const c = $('#content', view);
  const load = async () => {
    try {
      const { items, truncated } = await fetchAll('/reservations');
      const rows = items.filter(pick);
      render(c, html`${rows.length ? rows.map(orderCard) : emptyState(emptyText)}${truncated && html`<div class="notice info">Hanya menampilkan sebagian pesanan terbaru.</div>`}`);
    } catch (e) { render(c, html`<div class="notice err">${errorText(e)}</div><button class="btn btn-primary" id="retry">Coba Lagi</button>`); $('#retry', c)?.addEventListener('click', load); }
  };
  await load();
  on(c, 'click', '[data-cancel]', async (e, btn) => {
    if (!(await confirmBox({ title: 'Batalkan pesanan?', message: 'Pesanan dibatalkan dan kursi dilepas. Jika sudah dibayar, dana dikembalikan 100% (simulasi).', okText: 'Ya, Batalkan', cancelText: 'Tidak', danger: true }))) return;
    try { await Reservations.cancel(btn.dataset.cancel); toast('Pesanan dibatalkan.', 'ok'); await load(); }
    catch (err) { toast(errorText(err), 'err'); if (err.code === 'INVALID_STATE' || err.code === 'TRIP_DEPARTED') await load(); }
  });
}

const upcoming = (r) => r.status === 'pending' || (r.status === 'confirmed' && r.trip.tanggal_berangkat >= todayYmd());
export const orders = ({ view }) => listPage(view, 'orders', 'Pesanan Saya', upcoming, 'Anda belum punya tiket pesanan');
export const history = ({ view }) => listPage(view, 'history', 'Riwayat Pesanan', (r) => !upcoming(r), 'Anda belum punya riwayat pesanan');

export async function profile({ view }) {
  render(view, shell('profile', 'Data Profil', skeleton));
  on(view, 'click', '[data-logout2]', doLogout);
  const c = $('#content', view);
  try {
    const me = (await Auth.me()).data; session.setUser(me);
    render(c, html`<div class="card card-pad"><dl class="kv">
      <dt>Member ID</dt><dd>${String(me.id).padStart(6, '0')}</dd><dt>Nama Lengkap</dt><dd>${me.name}</dd>
      <dt>Email</dt><dd>${me.email}</dd><dt>Peran</dt><dd>${me.role === 'admin' ? 'Administrator' : 'Pelanggan'}</dd></dl>
      <div class="notice info mt-24" style="margin-bottom:0">Perubahan data profil belum tersedia pada layanan saat ini.</div></div>`);
  } catch (e) { render(c, html`<div class="notice err">${errorText(e)}</div>`); }
}
