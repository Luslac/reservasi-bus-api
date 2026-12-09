// Alur pemesanan: Isi Data -> Cek Pesanan -> Bayar -> Tiket
import { html, render, $, $$, on, rupiah, dateLong, dateMid, dateTime, bookingCode, clock, icon, statusBadge, STATUS_LABEL, PAY_LABEL } from '../util.js';
import { Trips, Reservations, ApiError, errorText, session } from '../api.js';
import { navigate } from '../router.js';
import { openModal, confirmBox, toast, withLoading, clearFormErrors } from '../ui.js';
import { STORAGE } from '../config.js';
import { openSeatPicker } from './search.js';

const banner = (title, step) => html`<section class="page-banner" style="background-image:url('img/ticket-banner.jpg')"><div class="wrap">
  <h1>${title}</h1>
  <div class="stepper">${['1. Pesan', '2. Bayar', '3. Selesai'].map((s, i) => html`<span class="${i + 1 <= step ? 'on' : ''}">${s}</span>`)}</div></div></section>`;

const loadingBlock = html`<div class="page-loader"><span class="spinner dark"></span></div>`;
const failBlock = (e) => html`<div class="wrap"><div class="empty"><h3>${e.status === 404 ? 'Data tidak ditemukan' : 'Gagal memuat'}</h3><p>${errorText(e)}</p><a class="btn btn-primary" href="#/account/orders">Pesanan Saya</a></div></div>`;

function tripSummary(r) {
  const t = r.trip || r;
  return html`<div class="trip-card"><div class="hd"><div><h3>${t.bus.tipe_bus}</h3><span class="tag">TRIP-${String(t.id).padStart(4, '0')}</span></div><span class="dt">${t.route.asal} → ${t.route.tujuan}</span></div>
    <div class="timeline">
      <div class="tl"><span class="dot"></span><div><b>${t.jam_berangkat} · ${t.route.asal}</b><div class="sm">${dateLong(t.tanggal_berangkat)}</div></div></div>
      <div class="tl end"><span class="dot"></span><div><b>${t.route.tujuan}</b><div class="sm">Tujuan akhir · ${dateLong(t.tanggal_berangkat)}</div></div></div>
    </div></div>`;
}

// ---------- 1. Isi Data ----------
export async function fillData({ view, params }) {
  const raw = sessionStorage.getItem(STORAGE.booking);
  let b = null;
  try { b = raw ? JSON.parse(raw) : null; } catch { /* abaikan */ }
  if (!b || String(b.tripId) !== params.tripId || !b.seats?.length) { toast('Pilih jadwal dan kursi terlebih dahulu.'); return navigate('/trips', true); }

  render(view, html`${banner('Isi Data', 1)}<div class="page-bg"><div class="wrap page-body">${loadingBlock}</div></div>`);
  const body = $('.page-body', view);
  let trip;
  try { trip = (await Trips.show(b.tripId)).data; }
  catch (e) { render(body, failBlock(e)); return; }

  // Pastikan kursi pilihan masih kosong
  const taken = b.seats.filter((s) => trip.seats.find((x) => x.id === s.id)?.status !== 'available');
  if (taken.length) {
    toast(`Kursi ${taken.map((s) => s.seat_number).join(', ')} sudah tidak tersedia. Silakan pilih ulang.`, 'err');
    navigate('/trips?' + new URLSearchParams(b.query || {}).toString(), true);
    return;
  }
  const u = session.user;
  const total = trip.harga * b.seats.length;

  render(body, html`
    <form id="f" novalidate>
    <div class="booking-grid">
      <div>
        ${tripSummary(trip)}
        <div class="sec-title">Data Pemesan</div>
        <div class="pax-card"><div class="bd">
          <div class="grid-2"><div><small class="muted">Nama</small><div><b>${u.name}</b></div></div><div><small class="muted">Email</small><div><b>${u.email}</b></div></div></div>
          <div class="hint" style="margin-top:10px">E-tiket dan status pesanan tersimpan pada akun ini.</div></div></div>
        <div class="sec-title">Data Penumpang</div>
        ${b.seats.map((s, i) => html`<div class="pax-card"><div class="hd"><span>PENUMPANG ${i + 1}</span><span class="muted">Nomor Kursi <b>${s.seat_number}</b></span></div><div class="bd">
          ${i === 0 && html`<label class="check" style="margin-bottom:14px"><input type="checkbox" id="same"> Sama dengan data pemesan</label>`}
          <div class="form-row"><label class="l" for="p${i}">Nama Lengkap (sesuai KTP/kartu identitas) *</label>
            <input class="input" id="p${i}" name="passengers.${i}.nama_penumpang" maxlength="100" placeholder="Masukkan nama lengkap" required>
            <div class="field-error" data-for="passengers.${i}.nama_penumpang"></div></div></div></div>`)}
        <div class="form-error"></div>
      </div>
      <aside class="price-card"><div class="body"><h4>Rincian Harga</h4>
        <div class="price-lines"><div class="r"><span>${trip.bus.tipe_bus}</span></div><div class="r"><span>${b.seats.length} Penumpang × ${rupiah(trip.harga)}</span><span>${rupiah(total)}</span></div>
          <div class="r muted"><span>Kursi</span><span>${b.seats.map((s) => s.seat_number).join(', ')}</span></div></div>
        <div class="price-total"><span>Total</span><span class="v">${rupiah(total)}</span></div>
        <button class="btn btn-primary btn-block" type="submit" data-loading="Memproses…">Lanjutkan</button>
        <button class="btn btn-ghost btn-block mt-8" type="button" id="changeSeat">Ubah Kursi</button>
        <p class="hint mt-8">Kursi ditahan selama 15 menit setelah Anda melanjutkan.</p></div></aside>
    </div></form>`);

  const form = $('#f', view);
  on(view, 'change', '#same', (e, t) => { if (t.checked) form['passengers.0.nama_penumpang'].value = u.name; });
  $('#changeSeat', view).addEventListener('click', () => openSeatPicker({ id: trip.id, bus: trip.bus }, b.n || b.seats.length, b.query || {}, { preselect: b.seats.map((s) => s.id) }));

  form.addEventListener('submit', (e) => {
    e.preventDefault(); clearFormErrors(form);
    const passengers = b.seats.map((s, i) => ({ seat_id: s.id, nama_penumpang: form[`passengers.${i}.nama_penumpang`].value.trim() }));
    const bad = passengers.findIndex((p) => !p.nama_penumpang);
    if (bad >= 0) {
      const inp = form[`passengers.${bad}.nama_penumpang`]; inp.classList.add('invalid');
      $(`.field-error[data-for="passengers.${bad}.nama_penumpang"]`, form).textContent = 'Nama penumpang wajib diisi.'; inp.focus(); return;
    }
    withLoading($('button[type=submit]', form), async () => {
      try {
        const r = await Reservations.create({ trip_id: trip.id, passengers });
        sessionStorage.removeItem(STORAGE.booking);
        toast('Kursi berhasil ditahan. Selesaikan pembayaran sebelum waktu habis.', 'ok');
        navigate('/reservation/' + r.data.id);
      } catch (err) {
        const box = $('.form-error', form);
        if (err.code === 'SEAT_TAKEN' || err.code === 'SEAT_NOT_IN_BUS') {
          toast(errorText(err), 'err');
          navigate('/trips?' + new URLSearchParams(b.query || {}).toString());
        } else if (err.code === 'TOO_MANY_PENDING') {
          box.innerHTML = `<div class="notice warn">${err.message} <a class="link" href="#/account/orders">Lihat pesanan Anda</a> untuk membayar atau membatalkannya.</div>`;
        } else if (err.code === 'VALIDATION_ERROR' && err.errors) {
          Object.entries(err.errors).forEach(([k, msgs]) => { const s = $(`.field-error[data-for="${k}"]`, form); if (s) s.textContent = msgs[0]; });
          box.innerHTML = `<div class="notice err">${Object.values(err.errors).flat()[0]}</div>`;
        } else box.innerHTML = `<div class="notice err">${errorText(err)}</div>`;
      }
    });
  });
}

// ---------- 2. Cek Pesanan ----------
export async function review({ view, params }) {
  render(view, html`${banner('Cek Pesanan', 1)}<div class="page-bg"><div class="wrap page-body">${loadingBlock}</div></div>`);
  const body = $('.page-body', view);
  let r;
  try { r = (await Reservations.show(params.id)).data; } catch (e) { render(body, failBlock(e)); return; }
  if (r.status === 'confirmed') return navigate('/ticket/' + r.id, true);

  let left = r.hold_seconds_left, t0 = performance.now(), tick;
  const total = r.total_harga;
  const draw = () => {
    const secs = r.status === 'pending' ? Math.max(0, left - (performance.now() - t0) / 1000) : 0;
    const [h, m, s] = clock(secs);
    render(body, html`
      <a class="back-link" href="#/account/orders">‹ Kembali</a>
      <div class="booking-grid"><div>
        ${tripSummary(r)}
        <div class="sec-title">Data Penumpang</div>
        ${r.status === 'cancelled' ? html`<div class="notice err">Pesanan ini sudah dibatalkan.</div>` :
          r.passengers.map((p, i) => html`<div class="pax-card"><div class="pax-line"><span class="n">${i + 1}</span><div><b>${p.nama_penumpang}</b><div class="muted" style="font-size:13px">Nomor Kursi - ${p.seat_number}</div></div></div></div>`)}
      </div>
      <aside class="price-card"><div class="code"><span>Kode Pemesanan</span><span>${bookingCode(r.id)}</span></div><div class="body">
        <h4>Rincian</h4>
        <div class="price-lines"><div class="r"><span>${r.trip.bus.tipe_bus}</span></div><div class="r"><span>${r.jumlah_kursi || r.passengers.length} Penumpang</span><span>${rupiah(total)}</span></div></div>
        <div class="price-total"><span>Total</span><span class="v">${rupiah(total)}</span></div>
        <div style="margin-bottom:12px">${statusBadge(r.status)} <span class="badge neutral">${PAY_LABEL[r.payment_status] || r.payment_status}</span></div>
        ${r.status === 'pending' ? html`
          <div class="notice warn" style="margin-bottom:12px">Selesaikan pembayaran dalam <b id="cd">${String(m + h * 60).padStart(2, '0')}:${String(s).padStart(2, '0')}</b>, atau kursi dilepas otomatis.</div>
          <a class="btn btn-primary btn-block ${secs <= 0 ? 'hidden' : ''}" href="#/payment/${r.id}">Lanjutkan Ke Pembayaran</a>
          <button class="btn btn-danger btn-block mt-8" id="cancel">Batalkan Pesanan</button>` :
          html`<a class="btn btn-primary btn-block" href="#/trips">Pesan Tiket Lagi</a>`}
      </div></aside></div>`);
  };
  draw();
  if (r.status === 'pending') {
    tick = setInterval(() => {
      const secs = left - (performance.now() - t0) / 1000;
      if (secs <= 0) { clearInterval(tick); toast('Waktu pembayaran habis. Kursi dilepas.', 'err'); r = { ...r, status: 'cancelled', passengers: [] }; draw(); return; }
      const cd = $('#cd', body); if (cd) { const [h, m, s] = clock(secs); cd.textContent = `${String(m + h * 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }
    }, 1000);
  }
  on(body, 'click', '#cancel', async (e, btn) => {
    if (!(await confirmBox({ title: 'Batalkan pesanan?', message: 'Kursi akan dilepas dan pesanan ini tidak bisa dipulihkan.', okText: 'Ya, Batalkan', cancelText: 'Tidak', danger: true }))) return;
    try { r = (await Reservations.cancel(r.id)).data; toast('Pesanan dibatalkan.', 'ok'); clearInterval(tick); draw(); }
    catch (err) { toast(errorText(err), 'err'); }
  });
  return () => clearInterval(tick);
}

// ---------- 3. Pembayaran ----------
const METHODS = [
  ['Bank Transfer', 'Bank', [['Bank Mandiri', 'MANDIRI'], ['Bank BRI', 'BRI'], ['Bank Permata', 'PERMATA'], ['Bank CIMB', 'CIMB']]],
  ['Retail Payments', 'Retail', [['Alfamart', 'ALFAMART'], ['Indomaret', 'INDOMARET']]],
  ['E-Wallet', 'E-Wallet', [['OVO', 'OVO'], ['ShopeePay', 'SHOPEE']]],
  ['Kartu Kredit', 'Kartu', [['Visa / Mastercard', 'CARD']]],
];

export async function payment({ view, params }) {
  render(view, html`${banner('Metode Pembayaran', 2)}<div class="page-bg"><div class="wrap page-body">${loadingBlock}</div></div>`);
  const body = $('.page-body', view);
  let r;
  try { r = (await Reservations.show(params.id)).data; } catch (e) { render(body, failBlock(e)); return; }
  if (r.status === 'confirmed') return navigate('/ticket/' + r.id, true);
  if (r.status === 'cancelled') { render(body, html`<div class="empty"><h3>Pesanan tidak dapat dibayar</h3><p>Pesanan ini sudah dibatalkan atau waktu pembayarannya habis.</p><a class="btn btn-primary" href="#/trips">Pesan Tiket Lagi</a></div>`); return; }

  const t0 = performance.now(), left0 = r.hold_seconds_left;
  let method = null, open = 0, expired = false, tick;
  const remaining = () => Math.max(0, left0 - (performance.now() - t0) / 1000);

  const draw = () => {
    const [h, m, s] = clock(remaining());
    render(body, html`
      <div class="timer-bar" style="margin:0 0 20px;padding:14px 22px 18px;border-radius:6px"><div class="wrap" style="padding:0"><b>Selesaikan Pemesanan dalam</b>
        <div class="timer ${remaining() < 120 ? 'low' : ''}" id="timer"><span>${h}</span>:<span>${m}</span>:<span>${String(s).padStart(2, '0')}</span></div></div></div>
      <div class="booking-grid"><div>
        ${METHODS.map(([title, , opts], gi) => html`<div class="pay-group ${open === gi ? 'open' : ''}"><button type="button" data-group="${gi}">${title}<span class="chev">${icon('chev')}</span></button>
          <div class="opts">${opts.map(([name, code]) => html`<label class="pay-opt ${method === name ? 'sel' : ''}"><span class="lg">${code}</span><span><b>${name}</b><small>${title === 'Bank Transfer' ? 'Bayar melalui transfer bank' : title === 'E-Wallet' ? 'Bayar dengan dompet digital' : title === 'Retail Payments' ? 'Bayar di gerai retail' : 'Bayar dengan kartu'}</small></span>
            <input type="radio" name="pm" value="${name}" ${method === name ? 'checked' : ''} data-method="${name}"></label>`)}</div></div>`)}
        <div class="notice info">Pembayaran pada aplikasi ini berupa simulasi — tidak ada dana yang ditarik.</div>
      </div>
      <aside class="price-card"><div class="code"><span>Kode Pemesanan</span><span>${bookingCode(r.id)}</span></div><div class="body">
        <h4>Rincian</h4>
        <div class="price-lines"><div class="r"><span>${r.trip.bus.tipe_bus}</span></div><div class="r"><span>${r.passengers.length} Penumpang</span><span>${rupiah(r.total_harga)}</span></div>
          <div class="r"><span>Admin</span><span>Rp 0</span></div><div class="r"><span>Voucher/Diskon</span><span style="color:var(--cyan)">Rp 0</span></div></div>
        <div class="price-total"><span>Total</span><span class="v">${rupiah(r.total_harga)}</span></div>
        <div class="muted" style="font-size:13px;margin-bottom:12px">${r.trip.route.asal} → ${r.trip.route.tujuan} · ${dateMid(r.trip.tanggal_berangkat)} ${r.trip.jam_berangkat}</div>
        <button class="btn btn-primary btn-block" id="pay" data-loading="Memproses pembayaran…" ${method && !expired ? '' : 'disabled'}>${method ? `Bayar dengan ${method}` : 'Pilih metode pembayaran'}</button>
        <a class="btn btn-ghost btn-block mt-8" href="#/reservation/${r.id}">Kembali ke Pesanan</a></div></aside></div>`);
  };
  draw();

  // Timer: hanya perbarui teks agar pilihan metode tidak ter-reset
  tick = setInterval(() => {
    const secs = remaining();
    const el = $('#timer', body);
    if (el) { const [h, m, s] = clock(secs); el.innerHTML = `<span>${h}</span>:<span>${m}</span>:<span>${String(s).padStart(2, '0')}</span>`; el.classList.toggle('low', secs < 120); }
    if (secs <= 0 && !expired) {
      expired = true; clearInterval(tick);
      render(body, html`<div class="empty"><h3>Waktu pembayaran habis</h3><p>Kursi Anda telah dilepas. Silakan lakukan pemesanan ulang.</p><a class="btn btn-primary" href="#/trips">Pesan Tiket Lagi</a></div>`);
    }
  }, 1000);

  on(body, 'click', '[data-group]', (e, t) => { open = +t.dataset.group; draw(); });
  on(body, 'change', '[data-method]', (e, t) => { method = t.dataset.method; draw(); });
  on(body, 'click', '#pay', (e, btn) => withLoading(btn, async () => {
    try {
      const res = await Reservations.pay(r.id);
      clearInterval(tick);
      toast('Pembayaran berhasil!', 'ok');
      navigate('/ticket/' + res.data.id);
    } catch (err) {
      if (err.code === 'RESERVATION_EXPIRED') { clearInterval(tick); render(body, html`<div class="empty"><h3>Waktu pembayaran habis</h3><p>${err.message} Kursi Anda telah dilepas.</p><a class="btn btn-primary" href="#/trips">Pesan Tiket Lagi</a></div>`); }
      else if (err.code === 'INVALID_STATE') { toast(err.message, 'err'); navigate('/reservation/' + r.id); }
      else toast(errorText(err), 'err');
    }
  }));
  return () => clearInterval(tick);
}

// ---------- 4. Tiket ----------
export async function ticket({ view, params }) {
  render(view, html`${banner('Tiket Anda', 3)}<div class="page-bg"><div class="wrap page-body">${loadingBlock}</div></div>`);
  const body = $('.page-body', view);
  let r;
  try { r = (await Reservations.show(params.id)).data; } catch (e) { render(body, failBlock(e)); return; }
  if (r.status === 'pending') return navigate('/reservation/' + r.id, true);
  if (r.status === 'cancelled') { render(body, html`<div class="empty"><h3>Tiket tidak tersedia</h3><p>Pesanan ini telah dibatalkan${r.payment_status === 'refunded' ? ' dan dana dikembalikan (simulasi)' : ''}.</p><a class="btn btn-primary" href="#/trips">Pesan Tiket Lagi</a></div>`); return; }
  const t = r.trip, code = bookingCode(r.id);
  const bars = Array.from({ length: 46 }, (_, i) => html`<i style="width:${(i * 7 + r.id) % 4 + 1}px"></i>`);
  render(body, html`
    <div class="ticket">
      <div class="top"><img src="img/logo.png" alt="LTrans"><div class="kode">No. Booking<b>${code}</b></div></div>
      <div class="ticket-body">
        <div><small>Nama Pemesan</small><div class="v">${session.user?.name}</div></div>
        <div><small>Tanggal Pemesanan</small><div class="v">${dateMid(r.created_at)}</div></div>
        <div><small>Status</small><div class="v">${statusBadge(r.status)} <span class="badge confirmed">Lunas</span></div></div>
        <div><small>Kelas</small><div class="v big">${t.bus.tipe_bus}</div></div>
        <div><small>Kode Rute</small><div class="v">TRIP-${String(t.id).padStart(4, '0')} / R${t.route.id}</div></div>
        <div><small>Total Bayar</small><div class="v">${rupiah(r.total_harga)}</div></div>
        <div><small>Berangkat Dari</small><div class="v big">${t.route.asal}</div><div class="v">${dateLong(t.tanggal_berangkat)}</div><div class="v">${t.jam_berangkat}</div></div>
        <div><small>Tiba di</small><div class="v big">${t.route.tujuan}</div><div class="v">${dateLong(t.tanggal_berangkat)}</div></div>
      </div>
      <div class="ticket-pax"><table><thead><tr><th>No</th><th>Nama Penumpang</th><th>Nomor Kursi</th></tr></thead>
        <tbody>${r.passengers.map((p, i) => html`<tr><td>${i + 1}</td><td>${p.nama_penumpang}</td><td><b>${p.seat_number}</b></td></tr>`)}</tbody></table></div>
      <div class="ticket-code"><div>Tunjukkan nomor booking <b>${code}</b> kepada petugas saat naik bus.<br><span class="muted">Mohon hadir 30 menit sebelum keberangkatan.</span></div><div class="barcode" aria-hidden="true">${bars}</div></div>
    </div>
    <div class="center mt-24 no-print flex gap-12" style="justify-content:center"><button class="btn btn-primary" onclick="window.print()">Cetak Tiket</button><a class="btn btn-ghost" href="#/account/orders">Pesanan Saya</a></div>`);
}
