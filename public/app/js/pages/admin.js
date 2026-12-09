// Panel admin: Ringkasan, Pemesanan, Jadwal, Pengguna, Bus & Kursi, Rute
import { html, render, $, $$, on, rupiah, num, dateMid, dateTime, bookingCode, statusBadge, todayYmd, esc } from '../util.js';
import { Admin, fetchAll, errorText, session } from '../api.js';
import { openModal, confirmBox, toast, withLoading, clearFormErrors, showFormErrors } from '../ui.js';
import { doLogout } from '../layout.js';

const TABS = [['/admin', 'Ringkasan'], ['/admin/reservations', 'Pemesanan'], ['/admin/trips', 'Jadwal'], ['/admin/users', 'Pengguna'], ['/admin/buses', 'Bus & Kursi'], ['/admin/routes', 'Rute']];

function shell(view, active, title, inner = '') {
  render(view, html`
    <section class="admin-head" style="background-image:url('img/fleet.jpg')"><div class="wrap"><h1>${title}</h1>
      <div class="who"><span>Masuk sebagai ${session.user.name}</span><button class="btn btn-outline btn-sm" data-logout3>Keluar</button></div></div></section>
    <div class="admin-bar"><div class="wrap">${TABS.map(([p, l]) => html`<a href="#${p}" class="${p === active ? 'active' : ''}">${l}</a>`)}</div></div>
    <div class="page-bg" style="background-image:none"><div class="wrap page-body" id="adm">${inner}</div></div>`);
  on(view, 'click', '[data-logout3]', doLogout);
  return $('#adm', view);
}
const loading = html`<div class="panel"><div class="skeleton" style="height:220px"></div></div>`;
const errBox = (e, retry) => html`<div class="panel"><div class="notice err">${errorText(e)}</div>${retry && html`<button class="btn btn-primary" data-retry>Coba Lagi</button>`}</div>`;

const pager = (meta) => meta.last_page > 1 || meta.total ? html`<div class="pager"><span>${num(meta.total)} data · halaman ${meta.current_page} dari ${meta.last_page}</span>
  <div class="btns"><button class="btn btn-ghost btn-sm" data-page="${meta.current_page - 1}" ${meta.current_page <= 1 ? 'disabled' : ''}>‹ Sebelumnya</button>
  <button class="btn btn-ghost btn-sm" data-page="${meta.current_page + 1}" ${meta.current_page >= meta.last_page ? 'disabled' : ''}>Berikutnya ›</button></div></div>` : '';
const activeBadge = (s) => html`<span class="badge ${String(s).toLowerCase()}">${s === 'Active' ? 'Aktif' : 'Nonaktif'}</span>`;

// ---------- Ringkasan ----------
export async function dashboard({ view }) {
  const c = shell(view, '/admin', 'Ringkasan', loading);
  try {
    const [d, recent, buses] = await Promise.all([Admin.dashboard(), Admin.reservations({ per_page: 5 }), Admin.buses({ per_page: 1 })]);
    const x = d.data, max = Math.max(1, ...x.pendapatan_per_rute.map((r) => +r.pendapatan));
    render(c, html`<div class="panel">
      <div class="stat-cards">
        <div class="stat main"><small>Pendapatan</small><div class="v">${rupiah(x.pendapatan)}</div></div>
        <div class="stat"><small>Pesanan</small><div class="v">${num(x.total_reservasi)}</div></div>
        <div class="stat"><small>Menunggu Bayar</small><div class="v">${num(x.reservasi_pending)}</div></div>
        <div class="stat"><small>Jadwal Mendatang</small><div class="v">${num(x.trip_mendatang)}</div></div>
        <div class="stat"><small>Bus</small><div class="v">${num(buses.meta.total)}</div></div>
      </div>
      <div class="two-col">
        <div class="box"><h3>Pendapatan Per Rute</h3>${x.pendapatan_per_rute.length ? x.pendapatan_per_rute.map((r) => html`<div class="bar-row"><div class="rw"><span>${r.asal} ke ${r.tujuan}</span><span>${rupiah(r.pendapatan)}</span></div><div class="bar-track"><div class="bar-fill" style="width:${(+r.pendapatan / max) * 100}%"></div></div></div>`) : html`<p class="muted">Belum ada data pendapatan.</p>`}</div>
        <div class="box"><h3>Pesanan Terbaru</h3>${recent.data.length ? recent.data.map((r) => html`<div class="recent"><div><b>${r.user?.name || '-'}</b><div class="muted">${r.trip.route.asal} - ${r.trip.route.tujuan}</div></div><div class="right"><div>${rupiah(r.total_harga)}</div>${statusBadge(r.status)}</div></div>`) : html`<p class="muted">Belum ada pesanan.</p>`}
          <div class="mt-16" style="font-size:13px" class="muted">Menunggu ${x.per_status.pending} · Terkonfirmasi ${x.per_status.confirmed} · Dibatalkan ${x.per_status.cancelled}</div></div>
      </div></div>`);
  } catch (e) { render(c, errBox(e, true)); $('[data-retry]', c)?.addEventListener('click', () => dashboard({ view })); }
}

// ---------- Generic list ----------
async function listView(c, { fetcher, table, state }) {
  const body = $('#tbl', c);
  const load = async () => {
    render(body, html`<div class="skeleton" style="height:180px"></div>`);
    try { const r = await fetcher(state); render(body, table(r)); }
    catch (e) { render(body, html`<div class="notice err">${errorText(e)}</div><button class="btn btn-primary btn-sm" data-retry>Coba Lagi</button>`); }
  };
  on(c, 'click', '[data-page]', (e, t) => { state.page = +t.dataset.page; load(); });
  on(c, 'click', '[data-retry]', load);
  await load();
  return load;
}

// ---------- Pemesanan ----------
export async function reservations({ view }) {
  const st = { page: 1, status: '', q: '', tanggal: '' };
  const c = shell(view, '/admin/reservations', 'Pemesanan', html`<div class="panel">
    <div class="pills">${[['', 'Semua'], ['pending', 'Menunggu'], ['confirmed', 'Terkonfirmasi'], ['cancelled', 'Dibatalkan']].map(([v, l]) => html`<button class="pill ${v === '' ? 'on' : ''}" data-status="${v}">${l}</button>`)}</div>
    <form class="toolbar" id="flt"><input class="input" name="q" placeholder="Cari nama / email pemesan"><input class="input" type="date" name="tanggal" title="Tanggal berangkat"><button class="btn btn-primary btn-sm">Terapkan</button><button class="btn btn-ghost btn-sm" type="button" id="rst">Reset</button></form>
    <div id="tbl"></div></div>`);
  const reload = await listView(c, {
    state: st,
    fetcher: (s) => Admin.reservations({ page: s.page, per_page: 10, status: s.status, q: s.q, tanggal: s.tanggal }),
    table: (r) => r.data.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>No. Booking</th><th>Pemesan</th><th>Rute &amp; Jadwal</th><th>Total</th><th>Kursi</th><th>Status</th><th></th></tr></thead><tbody>
      ${r.data.map((x) => html`<tr><td><b>${bookingCode(x.id)}</b></td><td>${x.user?.name}<div class="muted" style="font-size:12px">${x.user?.email}</div></td>
        <td>${x.trip.route.asal} → ${x.trip.route.tujuan}<div class="muted" style="font-size:12px">${dateMid(x.trip.tanggal_berangkat)} ${x.trip.jam_berangkat}</div></td>
        <td>${rupiah(x.total_harga)}</td><td>${x.jumlah_kursi}</td><td>${statusBadge(x.status)}</td>
        <td><div class="acts"><button class="btn btn-ghost btn-sm" data-detail="${x.id}">Detail</button>${x.status !== 'cancelled' && html`<button class="btn btn-danger btn-sm" data-cancel="${x.id}">Batalkan</button>`}</div></td></tr>`)}</tbody></table></div>${pager(r.meta)}`
      : html`<div class="empty" style="padding:40px"><h3>Tidak ada pemesanan</h3><p>Tidak ditemukan pesanan dengan filter ini.</p></div>`,
  });
  on(c, 'click', '[data-status]', (e, t) => { st.status = t.dataset.status; st.page = 1; $$('.pill', c).forEach((p) => p.classList.toggle('on', p === t)); reload(); });
  $('#flt', c).addEventListener('submit', (e) => { e.preventDefault(); st.q = e.target.q.value.trim(); st.tanggal = e.target.tanggal.value; st.page = 1; reload(); });
  $('#rst', c).addEventListener('click', () => { $('#flt', c).reset(); st.q = ''; st.tanggal = ''; st.page = 1; reload(); });
  on(c, 'click', '[data-detail]', async (e, t) => {
    try {
      const x = (await Admin.reservation(t.dataset.detail)).data;
      openModal(html`<dl class="kv"><dt>No. Booking</dt><dd>${bookingCode(x.id)}</dd><dt>Pemesan</dt><dd>${x.user?.name} (${x.user?.email})</dd>
        <dt>Rute</dt><dd>${x.trip.route.asal} → ${x.trip.route.tujuan}</dd><dt>Berangkat</dt><dd>${dateMid(x.trip.tanggal_berangkat)} ${x.trip.jam_berangkat} · ${x.trip.bus.tipe_bus}</dd>
        <dt>Status</dt><dd>${statusBadge(x.status)} ${x.payment_status}</dd><dt>Total</dt><dd>${rupiah(x.total_harga)}</dd><dt>Dibuat</dt><dd>${dateTime(x.created_at)}</dd>
        <dt>Penumpang</dt><dd>${x.passengers.length ? x.passengers.map((p) => html`<div>${p.seat_number} — ${p.nama_penumpang}</div>`) : '—'}</dd></dl>`, { title: 'Detail Pemesanan' });
    } catch (err) { toast(errorText(err), 'err'); }
  });
  on(c, 'click', '[data-cancel]', async (e, t) => {
    if (!(await confirmBox({ title: 'Batalkan pemesanan?', message: 'Kursi dilepas. Pesanan yang sudah dibayar akan ditandai refunded (simulasi).', okText: 'Ya, Batalkan', cancelText: 'Tidak', danger: true }))) return;
    try { await Admin.cancelReservation(t.dataset.cancel); toast('Pemesanan dibatalkan.', 'ok'); reload(); }
    catch (err) { toast(errorText(err), 'err'); if (err.code === 'INVALID_STATE') reload(); }
  });
}

// ---------- Form modal generik ----------
function formModal({ title, fields, submitText = 'Simpan', onSubmit }) {
  const m = openModal(html`<form id="mf" novalidate>${fields}<div class="form-error"></div>
    <div class="modal-foot" style="padding:8px 0 0"><button type="button" class="btn btn-ghost" data-close>Batal</button><button class="btn btn-primary" type="submit" data-loading="Menyimpan…">${submitText}</button></div></form>`, { title });
  const form = $('#mf', m.el);
  form.addEventListener('submit', (e) => {
    e.preventDefault(); clearFormErrors(form);
    withLoading($('button[type=submit]', form), async () => {
      try { await onSubmit(Object.fromEntries(new FormData(form)), form); m.close(); }
      catch (err) { showFormErrors(form, err); if (err.code && err.code !== 'VALIDATION_ERROR') $('.form-error', form).innerHTML = `<div class="notice err">${esc(err.message)}</div>`; }
    });
  });
  return m;
}
const fld = (label, name, control, hint) => html`<div class="form-row"><label class="l" for="f-${name}">${label}</label>${control}<div class="field-error" data-for="${name}"></div>${hint && html`<div class="hint">${hint}</div>`}</div>`;
const statusSel = (v) => html`<select class="select" id="f-status" name="status"><option value="Active" ${v !== 'Inactive' ? 'selected' : ''}>Aktif</option><option value="Inactive" ${v === 'Inactive' ? 'selected' : ''}>Nonaktif</option></select>`;

async function del(kind, fn, after) {
  if (!(await confirmBox({ title: `Hapus ${kind}?`, message: 'Data yang dihapus tidak bisa dikembalikan.', okText: 'Ya, Hapus', cancelText: 'Batal', danger: true }))) return;
  try { await fn(); toast(`${kind} dihapus.`, 'ok'); after(); } catch (err) { toast(errorText(err), 'err'); }
}

// ---------- Bus & Kursi ----------
export async function buses({ view }) {
  const st = { page: 1 };
  const c = shell(view, '/admin/buses', 'Bus & Kursi', html`<div class="panel"><div class="panel-head"><h2>Daftar Bus</h2><button class="btn btn-primary btn-sm" id="add">+ Tambah Bus</button></div><div id="tbl"></div></div>`);
  const reload = await listView(c, { state: st, fetcher: (s) => Admin.buses({ page: s.page, per_page: 10 }),
    table: (r) => r.data.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Plat</th><th>Tipe</th><th>Kapasitas</th><th>Status</th><th></th></tr></thead><tbody>
      ${r.data.map((b) => html`<tr><td><b>${b.plat_nomor}</b></td><td>${b.tipe_bus}</td><td>${b.kapasitas} kursi</td><td>${activeBadge(b.status)}</td>
        <td><div class="acts"><button class="btn btn-ghost btn-sm" data-seats="${b.id}">Kursi</button><button class="btn btn-ghost btn-sm" data-edit='${esc(JSON.stringify(b))}'>Ubah</button><button class="btn btn-danger btn-sm" data-del="${b.id}">Hapus</button></div></td></tr>`)}</tbody></table></div>${pager(r.meta)}`
      : html`<div class="empty" style="padding:40px"><h3>Belum ada bus</h3></div>` });
  const form = (b) => formModal({ title: b ? 'Ubah Bus' : 'Tambah Bus', onSubmit: async (d) => {
    if (b) await Admin.updateBus(b.id, { plat_nomor: d.plat_nomor, tipe_bus: d.tipe_bus, status: d.status });
    else await Admin.createBus({ plat_nomor: d.plat_nomor, tipe_bus: d.tipe_bus, jumlah_baris: +d.jumlah_baris, status: d.status });
    toast('Bus disimpan.', 'ok'); reload();
  }, fields: html`${fld('Plat Nomor', 'plat_nomor', html`<input class="input" id="f-plat_nomor" name="plat_nomor" maxlength="20" value="${b?.plat_nomor || ''}" required>`)}
    ${fld('Tipe Bus', 'tipe_bus', html`<input class="input" id="f-tipe_bus" name="tipe_bus" maxlength="50" value="${b?.tipe_bus || ''}" placeholder="Executive" required>`)}
    ${b ? html`<div class="hint" style="margin-bottom:14px">Kapasitas (${b.kapasitas} kursi) tidak dapat diubah setelah bus dibuat.</div>`
      : fld('Jumlah Baris', 'jumlah_baris', html`<input class="input" id="f-jumlah_baris" name="jumlah_baris" type="number" min="1" max="20" value="8" required>`, 'Kapasitas = jumlah baris × 4 (kursi 1A … nD).')}
    ${fld('Status', 'status', statusSel(b?.status))}` });
  $('#add', c).addEventListener('click', () => form(null));
  on(c, 'click', '[data-edit]', (e, t) => form(JSON.parse(t.dataset.edit)));
  on(c, 'click', '[data-del]', (e, t) => del('bus', () => Admin.deleteBus(t.dataset.del), reload));
  on(c, 'click', '[data-seats]', async (e, t) => {
    try { const b = (await Admin.bus(t.dataset.seats)).data;
      openModal(html`<p class="muted" style="margin-bottom:12px">${b.plat_nomor} · ${b.tipe_bus} · ${b.kapasitas} kursi</p><div class="mini-seats">${b.seats.map((s) => html`<span>${s.seat_number}</span>`)}</div>`, { title: 'Denah Kursi' });
    } catch (err) { toast(errorText(err), 'err'); }
  });
}

// ---------- Rute ----------
export async function routes({ view }) {
  const st = { page: 1 };
  const c = shell(view, '/admin/routes', 'Rute', html`<div class="panel"><div class="panel-head"><h2>Daftar Rute</h2><button class="btn btn-primary btn-sm" id="add">+ Tambah Rute</button></div><div id="tbl"></div></div>`);
  const reload = await listView(c, { state: st, fetcher: (s) => Admin.routes({ page: s.page, per_page: 10 }),
    table: (r) => r.data.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Asal</th><th>Tujuan</th><th>Status</th><th></th></tr></thead><tbody>
      ${r.data.map((x) => html`<tr><td>${x.asal}</td><td>${x.tujuan}</td><td>${activeBadge(x.status)}</td><td><div class="acts"><button class="btn btn-ghost btn-sm" data-edit='${esc(JSON.stringify(x))}'>Ubah</button><button class="btn btn-danger btn-sm" data-del="${x.id}">Hapus</button></div></td></tr>`)}</tbody></table></div>${pager(r.meta)}`
      : html`<div class="empty" style="padding:40px"><h3>Belum ada rute</h3></div>` });
  const form = (x) => formModal({ title: x ? 'Ubah Rute' : 'Tambah Rute', onSubmit: async (d) => {
    const body = { asal: d.asal, tujuan: d.tujuan, status: d.status };
    x ? await Admin.updateRoute(x.id, body) : await Admin.createRoute(body); toast('Rute disimpan.', 'ok'); reload();
  }, fields: html`${fld('Asal', 'asal', html`<input class="input" id="f-asal" name="asal" maxlength="100" value="${x?.asal || ''}" required>`)}
    ${fld('Tujuan', 'tujuan', html`<input class="input" id="f-tujuan" name="tujuan" maxlength="100" value="${x?.tujuan || ''}" required>`)}
    ${fld('Status', 'status', statusSel(x?.status))}` });
  $('#add', c).addEventListener('click', () => form(null));
  on(c, 'click', '[data-edit]', (e, t) => form(JSON.parse(t.dataset.edit)));
  on(c, 'click', '[data-del]', (e, t) => del('rute', () => Admin.deleteRoute(t.dataset.del), reload));
}

// ---------- Jadwal (trip) ----------
export async function trips({ view }) {
  const st = { page: 1, route_id: '', bus_id: '', tanggal_dari: '', tanggal_sampai: '' };
  const c = shell(view, '/admin/trips', 'Jadwal', loading);
  let busList, routeList;
  try { [busList, routeList] = await Promise.all([fetchAll('/admin/buses'), fetchAll('/admin/routes')]); }
  catch (e) { render(c, errBox(e)); return; }
  render(c, html`<div class="panel"><div class="panel-head"><h2>Jadwal Keberangkatan</h2><button class="btn btn-primary btn-sm" id="add">+ Tambah Jadwal</button></div>
    <form class="toolbar" id="flt"><select class="select" name="route_id"><option value="">Semua rute</option>${routeList.items.map((r) => html`<option value="${r.id}">${r.asal} → ${r.tujuan}</option>`)}</select>
      <select class="select" name="bus_id"><option value="">Semua bus</option>${busList.items.map((b) => html`<option value="${b.id}">${b.plat_nomor} (${b.tipe_bus})</option>`)}</select>
      <input class="input" type="date" name="tanggal_dari" title="Dari tanggal"><input class="input" type="date" name="tanggal_sampai" title="Sampai tanggal">
      <button class="btn btn-primary btn-sm">Terapkan</button><button class="btn btn-ghost btn-sm" type="button" id="rst">Reset</button></form><div id="tbl"></div></div>`);
  const reload = await listView(c, { state: st, fetcher: (s) => Admin.trips({ ...s, per_page: 10 }),
    table: (r) => r.data.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Rute</th><th>Berangkat</th><th>Bus</th><th>Harga</th><th>Terisi</th><th></th></tr></thead><tbody>
      ${r.data.map((t) => html`<tr><td>${t.route.asal} → ${t.route.tujuan}</td><td>${dateMid(t.tanggal_berangkat)}<div class="muted" style="font-size:12px">${t.jam_berangkat}</div></td>
        <td>${t.bus.tipe_bus}<div class="muted" style="font-size:12px">${t.bus.plat_nomor}</div></td><td>${rupiah(t.harga)}</td><td>${t.kursi_terisi}/${t.bus.kapasitas}</td>
        <td><div class="acts"><button class="btn btn-ghost btn-sm" data-edit='${esc(JSON.stringify(t))}'>Ubah</button><button class="btn btn-danger btn-sm" data-del="${t.id}">Hapus</button></div></td></tr>`)}</tbody></table></div>${pager(r.meta)}`
      : html`<div class="empty" style="padding:40px"><h3>Belum ada jadwal</h3><p>Tidak ada jadwal dengan filter ini.</p></div>` });
  $('#flt', c).addEventListener('submit', (e) => { e.preventDefault(); Object.assign(st, Object.fromEntries(new FormData(e.target)), { page: 1 }); reload(); });
  $('#rst', c).addEventListener('click', () => { $('#flt', c).reset(); Object.assign(st, { route_id: '', bus_id: '', tanggal_dari: '', tanggal_sampai: '', page: 1 }); reload(); });
  const form = (t) => {
    const activeBuses = busList.items.filter((b) => b.status === 'Active' || b.id === t?.bus.id), activeRoutes = routeList.items.filter((r) => r.status === 'Active' || r.id === t?.route.id);
    formModal({ title: t ? 'Ubah Jadwal' : 'Tambah Jadwal', onSubmit: async (d) => {
      const body = { bus_id: +d.bus_id, route_id: +d.route_id, tanggal_berangkat: d.tanggal_berangkat, jam_berangkat: d.jam_berangkat, harga: d.harga };
      t ? await Admin.updateTrip(t.id, body) : await Admin.createTrip(body); toast('Jadwal disimpan.', 'ok'); reload();
    }, fields: html`
      ${fld('Rute', 'route_id', html`<select class="select" id="f-route_id" name="route_id" required><option value="">Pilih rute</option>${activeRoutes.map((r) => html`<option value="${r.id}" ${t?.route.id === r.id ? 'selected' : ''}>${r.asal} → ${r.tujuan}</option>`)}</select>`)}
      ${fld('Bus', 'bus_id', html`<select class="select" id="f-bus_id" name="bus_id" required><option value="">Pilih bus</option>${activeBuses.map((b) => html`<option value="${b.id}" ${t?.bus.id === b.id ? 'selected' : ''}>${b.plat_nomor} — ${b.tipe_bus} (${b.kapasitas})</option>`)}</select>`)}
      <div class="grid-2">${fld('Tanggal', 'tanggal_berangkat', html`<input class="input" id="f-tanggal_berangkat" type="date" name="tanggal_berangkat" min="${todayYmd()}" value="${t?.tanggal_berangkat || ''}" required>`)}
        ${fld('Jam', 'jam_berangkat', html`<input class="input" id="f-jam_berangkat" type="time" name="jam_berangkat" value="${t?.jam_berangkat || ''}" required>`)}</div>
      ${fld('Harga per kursi (Rp)', 'harga', html`<input class="input" id="f-harga" type="number" name="harga" min="1" max="9999999" step="1" value="${t ? Math.round(t.harga) : ''}" required>`, t ? 'Jika sudah ada reservasi, hanya harga yang boleh diubah.' : '')}` });
  };
  $('#add', c).addEventListener('click', () => form(null));
  on(c, 'click', '[data-edit]', (e, t) => form(JSON.parse(t.dataset.edit)));
  on(c, 'click', '[data-del]', (e, t) => del('jadwal', () => Admin.deleteTrip(t.dataset.del), reload));
}

// ---------- Pengguna ----------
// Server belum menyediakan endpoint daftar pengguna; daftar disusun dari data pemesanan.
export async function users({ view }) {
  const c = shell(view, '/admin/users', 'Pengguna', loading);
  try {
    const { items, truncated } = await fetchAll('/admin/reservations');
    const map = new Map();
    items.forEach((r) => { if (!r.user) return; const u = map.get(r.user.id) || { ...r.user, orders: 0, spent: 0 }; u.orders++; if (r.payment_status === 'paid') u.spent += +r.total_harga; map.set(r.user.id, u); });
    const list = [...map.values()].sort((a, b) => b.orders - a.orders);
    render(c, html`<div class="panel"><div class="panel-head"><h2>Pengguna</h2></div>
      <div class="notice info">Daftar disusun dari data pemesanan (hanya pengguna yang pernah memesan) karena layanan belum menyediakan data seluruh pengguna.${truncated && ' Menampilkan sebagian data terbaru.'}</div>
      ${list.length ? html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Pesanan</th><th>Total Dibayar</th></tr></thead><tbody>
        ${list.map((u) => html`<tr><td><b>${u.name}</b></td><td>${u.email}</td><td>${u.role === 'admin' ? 'Admin' : 'Pelanggan'}</td><td>${u.orders}</td><td>${rupiah(u.spent)}</td></tr>`)}</tbody></table></div>`
        : html`<div class="empty" style="padding:40px"><h3>Belum ada data pengguna</h3></div>`}</div>`);
  } catch (e) { render(c, errBox(e, true)); $('[data-retry]', c)?.addEventListener('click', () => users({ view })); }
}
