// Hasil pencarian (desain "PERJALANAN") + pemilih kursi (desain "Pilih kursi").
import { html, render, $, $$, on, rupiah, dateLong, dateMid, icon, qs, esc } from '../util.js';
import { Trips, errorText, ApiError } from '../api.js';
import { navigate } from '../router.js';
import { openModal, toast, withLoading } from '../ui.js';
import { getLookups, searchFormHtml, bindSearchForm } from './searchform.js';
import { STORAGE } from '../config.js';

const TIME_RANGES = [['00:00 - 06:00', '00:00', '06:00'], ['06:00 - 12:00', '06:00', '12:00'], ['12:00 - 18:00', '12:00', '18:00'], ['18:00 - 00:00', '18:00', '24:00']];

export default async function search({ view, query }) {
  const q = { asal: query.asal || '', tujuan: query.tujuan || '', tanggal: query.tanggal || '', jumlah_kursi: query.jumlah_kursi || '1', tipe_bus: query.tipe_bus || '' };
  const n = Math.min(10, Math.max(1, parseInt(q.jumlah_kursi, 10) || 1));
  const hasQuery = q.asal && q.tujuan && q.tanggal;

  render(view, html`
    <section class="page-banner" style="background-image:url('img/fleet.jpg');overflow:visible"><div class="wrap" style="align-items:flex-end;padding-top:70px">
      <div class="summary-bar" style="margin-bottom:-60px;position:relative;z-index:5">
        <div><div class="rt">${hasQuery ? html`Pilih · ${q.asal} → ${q.tujuan}` : 'Cari Tiket Bus'}</div>
          ${hasQuery && html`<div class="meta"><span>${dateLong(q.tanggal)}</span><span>${n} Kursi</span>${q.tipe_bus && html`<span>${q.tipe_bus}</span>`}</div>`}</div>
        <button class="btn btn-primary" id="toggleForm">${hasQuery ? 'Ubah Pencarian' : 'Mulai Mencari'}</button>
      </div></div></section>
    <div class="wrap" style="padding-top:90px">
      <div class="card card-pad ${hasQuery ? 'hidden' : ''}" id="formBox" style="margin-bottom:22px"><div class="skeleton" style="height:140px"></div></div>
      <div id="resultsBox"></div>
    </div>`);

  const formBox = $('#formBox', view);
  $('#toggleForm', view).addEventListener('click', () => { formBox.classList.toggle('hidden'); formBox.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  getLookups().then((lk) => { render(formBox, searchFormHtml(lk, q)); bindSearchForm(formBox); })
    .catch((e) => render(formBox, html`<div class="notice err">${e.message}</div>`));

  const box = $('#resultsBox', view);
  if (!hasQuery) { render(box, html`<div class="empty"><h3>Belum ada pencarian</h3><p>Pilih kota asal, tujuan, dan tanggal keberangkatan untuk melihat jadwal yang tersedia.</p></div>`); return; }

  render(box, html`<div class="results"><div class="skeleton" style="height:300px"></div><div><div class="skeleton" style="height:130px;margin-bottom:14px"></div><div class="skeleton" style="height:130px"></div></div></div>`);
  let trips;
  try {
    const r = await Trips.search({ asal: q.asal, tujuan: q.tujuan, tanggal: q.tanggal, tipe_bus: q.tipe_bus, jumlah_kursi: n, per_page: 50 });
    trips = r.data;
  } catch (e) {
    const detail = e.errors ? Object.values(e.errors).flat().join(' ') : '';
    render(box, html`<div class="empty"><h3>Pencarian gagal</h3><p>${errorText(e)} ${detail}</p><button class="btn btn-primary" onclick="location.reload()">Coba Lagi</button></div>`);
    return;
  }

  const state = { times: new Set(), classes: new Set(), sort: 'jam' };
  const classes = [...new Set(trips.map((t) => t.bus.tipe_bus))].sort();

  function paint() {
    let list = trips.filter((t) => (!state.times.size || [...state.times].some((i) => t.jam_berangkat >= TIME_RANGES[i][1] && t.jam_berangkat < TIME_RANGES[i][2]))
      && (!state.classes.size || state.classes.has(t.bus.tipe_bus)));
    list = [...list].sort((a, b) => state.sort === 'harga' ? a.harga - b.harga : state.sort === 'kursi' ? b.kursi_tersedia - a.kursi_tersedia : a.jam_berangkat.localeCompare(b.jam_berangkat));
    render($('#tripList', box), list.length ? list.map((t) => tripCard(t, n)) :
      html`<div class="card empty"><h3>Tidak ada perjalanan yang cocok</h3><p>${trips.length ? 'Coba ubah filter waktu atau kelas armada.' : `Belum ada jadwal ${q.asal} → ${q.tujuan} pada ${dateLong(q.tanggal)} untuk ${n} kursi. Coba tanggal lain.`}</p></div>`);
    $('#count', box).textContent = `${list.length} dari ${trips.length} jadwal`;
  }

  render(box, html`<div class="results">
    <aside class="filter">
      <div class="filter-head"><h3>Filter</h3><button id="reset">RESET</button></div>
      <div class="filter-group"><h4>Waktu Keberangkatan</h4>${TIME_RANGES.map((r, i) => html`<label>${r[0]}<input type="checkbox" data-time="${i}"></label>`)}</div>
      <div class="filter-group"><h4>Kelas Armada</h4>${classes.length ? classes.map((c) => html`<label>${c}<input type="checkbox" data-class="${c}"></label>`) : html`<div style="padding:12px 16px;color:#999;font-size:14px">Tidak ada data</div>`}</div>
    </aside>
    <section>
      <div class="results-top"><span>Menampilkan hasil pencarian ke tujuanmu. <b id="count"></b></span>
        <label style="font-size:14px">Urutkan <select class="select" id="sort" style="width:auto;display:inline-block;padding:6px 10px"><option value="jam">Jam berangkat</option><option value="harga">Harga termurah</option><option value="kursi">Kursi terbanyak</option></select></label></div>
      <div class="points"><div class="point"><span class="sq">${icon('pin')}</span><div><small>Titik Keberangkatan</small><b>${q.asal}</b></div></div><div class="point"><span class="sq">${icon('flag')}</span><div><small>Titik Tiba</small><b>${q.tujuan}</b></div></div></div>
      <div id="tripList"></div>
    </section></div>`);
  paint();

  on(box, 'change', '[data-time]', (e, t) => { t.checked ? state.times.add(+t.dataset.time) : state.times.delete(+t.dataset.time); paint(); });
  on(box, 'change', '[data-class]', (e, t) => { t.checked ? state.classes.add(t.dataset.class) : state.classes.delete(t.dataset.class); paint(); });
  $('#sort', box).addEventListener('change', (e) => { state.sort = e.target.value; paint(); });
  $('#reset', box).addEventListener('click', () => { state.times.clear(); state.classes.clear(); $$('[data-time],[data-class]', box).forEach((c) => (c.checked = false)); paint(); });
  on(box, 'click', '[data-detail]', (e, t) => { $(`#d-${t.dataset.detail}`, box).classList.toggle('hidden'); });
  on(box, 'click', '[data-pick]', (e, t) => {
    const trip = trips.find((x) => x.id === +t.dataset.pick);
    openSeatPicker(trip, n, q);
  });
}

function tripCard(t, n) {
  const low = t.kursi_tersedia <= 5;
  return html`<article class="trip">
    <div class="trip-top"><div><h3>${t.bus.tipe_bus}</h3><div class="code">TRIP-${String(t.id).padStart(4, '0')}</div></div>
      <button class="detail-btn" data-detail="${t.id}">Detail ▾</button></div>
    <div class="trip-body">
      <div><div class="time">${t.jam_berangkat}</div><div class="city">${t.route.asal}</div></div>
      <div><div class="time" style="font-size:16px;color:var(--muted)">${dateMid(t.tanggal_berangkat)}</div><div class="city">${t.route.tujuan}</div></div>
      <div class="buy-col"><div class="price">${rupiah(t.harga)}</div><div class="buy"><button class="btn btn-primary" data-pick="${t.id}" ${t.kursi_tersedia < n ? 'disabled' : ''}>Pilih ▸</button></div>
        <div class="seats-left ${low ? 'low' : ''}">${t.kursi_tersedia} Kursi tersedia</div></div>
    </div>
    <div class="trip-detail hidden" id="d-${t.id}">
      <div><small>Rute</small>${t.route.asal} → ${t.route.tujuan}</div>
      <div><small>Armada</small>${t.bus.tipe_bus} · ${t.bus.kapasitas} kursi</div>
      <div><small>Harga per kursi</small>${rupiah(t.harga)}</div>
    </div></article>`;
}

// ---- Pemilih kursi ----
function seatGrid(seats, selected) {
  const rows = new Map();
  seats.forEach((s) => {
    const row = parseInt(s.seat_number, 10), col = s.seat_number.slice(-1).toUpperCase();
    if (!rows.has(row)) rows.set(row, {});
    rows.get(row)[col] = s;
  });
  const cell = (s) => !s ? html`<span></span>` :
    html`<button type="button" class="seat ${s.status === 'taken' ? 'taken' : ''} ${selected.has(s.id) ? 'sel' : ''}" data-seat="${s.id}" ${s.status === 'taken' ? 'disabled' : ''} aria-label="Kursi ${s.seat_number} ${s.status === 'taken' ? 'terisi' : 'tersedia'}">${s.seat_number}</button>`;
  return [...rows.keys()].sort((a, b) => a - b).map((r) => { const o = rows.get(r); return html`<div class="seat-row">${cell(o.A)}${cell(o.B)}<span></span>${cell(o.C)}${cell(o.D)}</div>`; });
}

export async function openSeatPicker(tripSummary, n, q, { preselect = [] } = {}) {
  const m = openModal(html`<div class="page-loader" style="min-height:240px"><span class="spinner dark"></span></div>`, { title: `${tripSummary.bus.tipe_bus}`, size: 'lg' });
  let trip;
  try { trip = (await Trips.show(tripSummary.id)).data; }
  catch (e) { m.close(); toast(errorText(e), 'err'); return; }
  const selected = new Map(); // id -> seat
  preselect.forEach((id) => { const s = trip.seats.find((x) => x.id === id && x.status === 'available'); if (s) selected.set(s.id, s); });
  const avail = trip.seats.filter((s) => s.status === 'available').length;

  const draw = () => render(m.body, html`
    <div style="margin-bottom:14px"><b>TRIP-${String(trip.id).padStart(4, '0')}</b> · ${trip.route.asal} → ${trip.route.tujuan} · ${dateMid(trip.tanggal_berangkat)} ${trip.jam_berangkat}<div style="color:var(--cyan);font-size:14px">${avail} Kursi Tersedia · pilih ${n} kursi</div></div>
    <div class="seat-layout">
      <div class="seat-map">
        <div class="legend"><div><span class="lg-sq" style="background:var(--cyan);border-color:var(--cyan)"></span>Dipilih</div><div><span class="lg-sq" style="background:#fff"></span>Kosong</div><div><span class="lg-sq" style="background:#c8c8c8"></span>Terisi</div></div>
        <div class="seat-bus"><div class="seat-front"><span>Pintu</span><span>Sopir</span></div>${seatGrid(trip.seats, selected)}</div>
      </div>
      <div class="seat-side"><div class="head"><span>Kursi dipilih</span><span class="tag">${selected.size}/${n}</span></div>
        ${selected.size ? [...selected.values()].map((s, i) => html`<div class="pax-line" style="border-bottom:1px solid var(--line)"><span class="n">Penumpang ${i + 1}</span><span style="margin-left:auto" class="badge neutral">Kursi ${s.seat_number}</span></div>`)
          : html`<div class="empty-row">Pilih kursi pada denah di samping.</div>`}
        <div style="padding:14px;border-top:1px solid var(--line)">Total: <b>${rupiah(trip.harga * selected.size)}</b></div></div>
    </div>
    <div style="margin-top:16px"><button class="btn btn-primary btn-block" id="saveSeats" ${selected.size === n ? '' : 'disabled'}>Simpan Kursi${selected.size === n ? '' : ` (pilih ${n - selected.size} lagi)`}</button></div>`);
  draw();

  on(m.body, 'click', '[data-seat]', (e, t) => {
    const id = +t.dataset.seat, s = trip.seats.find((x) => x.id === id);
    if (selected.has(id)) selected.delete(id);
    else if (selected.size >= n) { toast(`Maksimal ${n} kursi sesuai pencarian. Ubah jumlah kursi di pencarian jika perlu.`); return; }
    else selected.set(id, s);
    draw();
  });
  on(m.body, 'click', '#saveSeats', () => {
    sessionStorage.setItem(STORAGE.booking, JSON.stringify({ tripId: trip.id, seats: [...selected.values()].map((s) => ({ id: s.id, seat_number: s.seat_number })), n, query: q }));
    m.close();
    navigate('/booking/' + trip.id);
  });
}
