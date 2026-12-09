// Server tiruan (tanpa PHP/MySQL) yang meniru docs/api-contract.md, untuk mencoba frontend.
// Jalankan:  node dev/mock-api.mjs   lalu buka http://localhost:8000/app/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PORT = process.env.PORT || 8000;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
let seq = { user: 3, res: 1, trip: 1, bus: 1, route: 1, seat: 1, tok: 1 };

const users = [{ id: 1, name: 'Admin', email: 'admin@example.com', password: 'password', role: 'admin' }, { id: 2, name: 'Customer', email: 'customer@example.com', password: 'password', role: 'customer' }];
const tokens = new Map();
const buses = [], seats = [], routes = [], trips = [], reservations = [];
const mkBus = (plat, tipe, baris, status = 'Active') => { const b = { id: seq.bus++, plat_nomor: plat, tipe_bus: tipe, kapasitas: baris * 4, status, created_at: new Date().toISOString() }; buses.push(b); for (let r = 1; r <= baris; r++) for (const l of 'ABCD') seats.push({ id: seq.seat++, bus_id: b.id, seat_number: r + l }); return b; };
const mkRoute = (a, t) => { const r = { id: seq.route++, asal: a, tujuan: t, status: 'Active', created_at: new Date().toISOString() }; routes.push(r); return r; };
const b1 = mkBus('B 1111 AA', 'Ekonomi', 8), b2 = mkBus('B 2222 BB', 'Bisnis', 8), b3 = mkBus('B 3333 CC', 'Executive', 8), b4 = mkBus('B 4444 DD', 'VIP', 6);
const r1 = mkRoute('Jakarta', 'Bandung'), r2 = mkRoute('Jakarta', 'Yogyakarta'), r3 = mkRoute('Bandung', 'Surabaya'), r4 = mkRoute('Jakarta', 'Surabaya');
for (let d = 0; d <= 14; d++) [[b1, r1, 120000, '08:00'], [b2, r2, 250000, '10:30'], [b3, r3, 300000, '13:00'], [b4, r4, 350000, '20:00']].forEach(([b, r, h, j]) => trips.push({ id: seq.trip++, bus_id: b.id, route_id: r.id, tanggal_berangkat: plus(d), jam_berangkat: j, harga: h }));

const HOLD = 15 * 60;
const money = (v) => Number(v).toFixed(2);
const err = (res, status, code, message, extra = {}) => json(res, status, { message, code, ...extra });
function json(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }); res.end(body === null ? '' : JSON.stringify(body)); }
const expire = () => reservations.forEach((r) => { if (r.status === 'pending' && Date.now() > r.expires) { r.status = 'cancelled'; r.seatIds = []; } });
const busOf = (id) => buses.find((b) => b.id === id), routeOf = (id) => routes.find((r) => r.id === id);
const taken = (tripId) => new Set(reservations.filter((r) => r.trip_id === tripId && r.status !== 'cancelled').flatMap((r) => r.seatIds));
const tripRes = (t, admin) => { const b = busOf(t.bus_id), r = routeOf(t.route_id), terisi = taken(t.id).size; return { id: t.id, tanggal_berangkat: t.tanggal_berangkat, jam_berangkat: t.jam_berangkat, harga: money(t.harga), kursi_tersedia: b.kapasitas - terisi, ...(admin ? { kursi_terisi: terisi } : {}), route: { id: r.id, asal: r.asal, tujuan: r.tujuan }, bus: { id: b.id, tipe_bus: b.tipe_bus, kapasitas: b.kapasitas, ...(admin ? { plat_nomor: b.plat_nomor } : {}) } }; };
const resRes = (x, admin) => { const t = trips.find((q) => q.id === x.trip_id), tr = tripRes(t); const left = x.status === 'pending' ? Math.max(0, Math.round((x.expires - Date.now()) / 1000)) : null;
  const u = users.find((q) => q.id === x.user_id);
  return { id: x.id, status: x.status, payment_status: x.payment_status, total_harga: money(x.total), jumlah_kursi: x.seatIds.length, created_at: x.created_at, expires_at: left !== null ? new Date(x.expires).toISOString() : null, hold_seconds_left: left,
    ...(admin ? { user: { id: u.id, name: u.name, email: u.email, role: u.role } } : {}),
    trip: { id: t.id, tanggal_berangkat: t.tanggal_berangkat, jam_berangkat: t.jam_berangkat, harga: money(t.harga), route: tr.route, bus: tr.bus },
    passengers: x.seatIds.map((sid, i) => ({ seat_id: sid, seat_number: seats.find((s) => s.id === sid).seat_number, nama_penumpang: x.names[i] })) }; };
const page = (list, q, map) => { const per = Math.min(50, Math.max(1, +q.get('per_page') || 10)), p = Math.max(1, +q.get('page') || 1), last = Math.max(1, Math.ceil(list.length / per)); return { data: list.slice((p - 1) * per, p * per).map(map), meta: { current_page: p, last_page: last, per_page: per, total: list.length } }; };
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'); const q = url.searchParams;
  if (req.method === 'OPTIONS') return json(res, 204, null);
  if (!url.pathname.startsWith('/api/v1')) {
    if (url.pathname === '/') { res.writeHead(302, { Location: '/app/' }); return res.end(); }
    let f = path.join(ROOT, decodeURIComponent(url.pathname)); if (f.endsWith('/')) f += 'index.html';
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); return fs.createReadStream(f).pipe(res);
  }
  const p = url.pathname.replace('/api/v1', '') || '/';
  let body = {}; if (['POST', 'PUT'].includes(req.method)) { let s = ''; for await (const c of req) s += c; try { body = s ? JSON.parse(s) : {}; } catch { return err(res, 422, 'VALIDATION_ERROR', 'Data tidak valid.', { errors: { _: ['JSON tidak valid'] } }); } }
  const tok = (req.headers.authorization || '').replace('Bearer ', ''); const me = tokens.get(tok) ? users.find((u) => u.id === tokens.get(tok)) : null;
  const m = (method, re) => { if (req.method !== method) return null; return p.match(new RegExp('^' + re + '/?$')); };
  const need = (admin) => { if (!me) { err(res, 401, 'UNAUTHENTICATED', 'Silakan login terlebih dahulu.'); return false; } if (admin && me.role !== 'admin') { err(res, 403, 'FORBIDDEN', 'Akses ditolak.'); return false; } return true; };
  const invalid = (errors) => err(res, 422, 'VALIDATION_ERROR', 'Data tidak valid.', { errors });
  const notFound = () => err(res, 404, 'NOT_FOUND', 'Data tidak ditemukan.');
  let x;
  expire();
  const issue = (u) => { const t = `${seq.tok++}|tok${Math.random().toString(36).slice(2)}`; tokens.set(t, u.id); return { token: t, user: { id: u.id, name: u.name, email: u.email, role: u.role } }; };

  if (m('POST', '/auth/register')) { const e = {}; if (!body.name) e.name = ['Nama wajib diisi.']; if (!body.email) e.email = ['Email wajib diisi.']; else if (users.some((u) => u.email === body.email)) e.email = ['Email sudah terdaftar.']; if (!body.password || body.password.length < 8) e.password = ['Password minimal 8 karakter.']; else if (body.password !== body.password_confirmation) e.password = ['Konfirmasi password tidak sama.']; if (Object.keys(e).length) return invalid(e); const u = { id: seq.user++, name: body.name, email: body.email, password: body.password, role: 'customer' }; users.push(u); return json(res, 201, { data: issue(u) }); }
  if (m('POST', '/auth/login')) { const u = users.find((q) => q.email === body.email && q.password === body.password); if (!u) return err(res, 401, 'INVALID_CREDENTIALS', 'Email atau password salah.'); return json(res, 200, { data: issue(u) }); }
  if (m('POST', '/auth/logout')) { if (!need()) return; tokens.delete(tok); return json(res, 204, null); }
  if (m('GET', '/auth/me')) { if (!need()) return; return json(res, 200, { data: { id: me.id, name: me.name, email: me.email, role: me.role } }); }
  if (m('GET', '/locations')) { const a = routes.filter((r) => r.status === 'Active'); return json(res, 200, { data: { asal: [...new Set(a.map((r) => r.asal))].sort(), tujuan: [...new Set(a.map((r) => r.tujuan))].sort() } }); }
  if (m('GET', '/bus-types')) { const g = {}; buses.filter((b) => b.status === 'Active').forEach((b) => { g[b.tipe_bus] = g[b.tipe_bus] || { tipe_bus: b.tipe_bus, jumlah_bus: 0, kapasitas: 0 }; g[b.tipe_bus].jumlah_bus++; g[b.tipe_bus].kapasitas = Math.max(g[b.tipe_bus].kapasitas, b.kapasitas); }); return json(res, 200, { data: Object.values(g) }); }
  if (m('GET', '/routes')) return json(res, 200, { data: routes.filter((r) => r.status === 'Active').map((r) => { const hs = trips.filter((t) => t.route_id === r.id).map((t) => t.harga); return { id: r.id, asal: r.asal, tujuan: r.tujuan, harga_mulai: hs.length ? money(Math.min(...hs)) : null }; }) });

  if (m('GET', '/trips')) { if (!need()) return; const e = {}; ['asal', 'tujuan', 'tanggal'].forEach((k) => { if (!q.get(k)) e[k] = [`${k} wajib diisi.`]; }); if (q.get('tanggal') && q.get('tanggal') < ymd(new Date())) e.tanggal = ['Tanggal tidak boleh sebelum hari ini.']; if (Object.keys(e).length) return invalid(e);
    const n = +q.get('jumlah_kursi') || 0; const now = new Date(); const list = trips.filter((t) => { const r = routeOf(t.route_id), b = busOf(t.bus_id); return r.status === 'Active' && b.status === 'Active' && r.asal === q.get('asal') && r.tujuan === q.get('tujuan') && t.tanggal_berangkat === q.get('tanggal') && (!q.get('tipe_bus') || b.tipe_bus === q.get('tipe_bus')) && new Date(`${t.tanggal_berangkat}T${t.jam_berangkat}`) > now && (!n || b.kapasitas - taken(t.id).size >= n); }).sort((a, b) => a.jam_berangkat.localeCompare(b.jam_berangkat)); return json(res, 200, page(list, q, (t) => tripRes(t))); }
  if ((x = m('GET', '/trips/(\\d+)'))) { if (!need()) return; const t = trips.find((q2) => q2.id === +x[1]); if (!t) return notFound(); const tk = taken(t.id); return json(res, 200, { data: { ...tripRes(t), seats: seats.filter((s) => s.bus_id === t.bus_id).map((s) => ({ id: s.id, seat_number: s.seat_number, status: tk.has(s.id) ? 'taken' : 'available' })) } }); }

  if (m('GET', '/reservations')) { if (!need()) return; const list = reservations.filter((r) => r.user_id === me.id && (!q.get('status') || r.status === q.get('status'))).sort((a, b) => b.id - a.id); return json(res, 200, page(list, q, (r) => resRes(r))); }
  if (m('POST', '/reservations')) { if (!need()) return; const t = trips.find((q2) => q2.id === +body.trip_id); const ps = body.passengers; if (!t || !Array.isArray(ps) || !ps.length) return invalid({ passengers: ['Penumpang wajib diisi.'] });
    for (let i = 0; i < ps.length; i++) if (!ps[i].nama_penumpang) return invalid({ [`passengers.${i}.nama_penumpang`]: ['Nama penumpang wajib diisi.'] });
    if (reservations.filter((r) => r.user_id === me.id && r.status === 'pending').length >= 3) return err(res, 422, 'TOO_MANY_PENDING', 'Terlalu banyak reservasi yang belum dibayar.');
    if (new Date(`${t.tanggal_berangkat}T${t.jam_berangkat}`) < new Date()) return err(res, 422, 'TRIP_DEPARTED', 'Trip sudah berangkat.');
    const ids = ps.map((s) => +s.seat_id); if (ids.some((id) => !seats.find((s) => s.id === id && s.bus_id === t.bus_id))) return err(res, 422, 'SEAT_NOT_IN_BUS', 'Kursi bukan milik bus trip ini.');
    const tk = taken(t.id); const bad = ids.filter((id) => tk.has(id)); if (bad.length) return err(res, 409, 'SEAT_TAKEN', 'Kursi sudah dipesan orang lain.', { seat_numbers: bad.map((id) => seats.find((s) => s.id === id).seat_number) });
    const r = { id: seq.res++, user_id: me.id, trip_id: t.id, status: 'pending', payment_status: 'unpaid', total: t.harga * ids.length, seatIds: ids, names: ps.map((s) => s.nama_penumpang), created_at: new Date().toISOString(), expires: Date.now() + HOLD * 1000 }; reservations.push(r); return json(res, 201, { data: resRes(r) }); }
  if ((x = m('GET', '/reservations/(\\d+)'))) { if (!need()) return; const r = reservations.find((q2) => q2.id === +x[1] && q2.user_id === me.id); return r ? json(res, 200, { data: resRes(r) }) : notFound(); }
  if ((x = m('POST', '/reservations/(\\d+)/pay'))) { if (!need()) return; const r = reservations.find((q2) => q2.id === +x[1] && q2.user_id === me.id); if (!r) return notFound(); if (r.status !== 'pending') return err(res, 409, r.status === 'cancelled' && r.payment_status === 'unpaid' ? 'RESERVATION_EXPIRED' : 'INVALID_STATE', 'Reservasi tidak dalam status pending.'); r.status = 'confirmed'; r.payment_status = 'paid'; return json(res, 200, { data: resRes(r) }); }
  if ((x = m('POST', '/reservations/(\\d+)/cancel'))) { if (!need()) return; const r = reservations.find((q2) => q2.id === +x[1] && (q2.user_id === me.id || me.role === 'admin')); if (!r) return notFound(); if (r.status === 'cancelled') return err(res, 409, 'INVALID_STATE', 'Reservasi sudah dibatalkan.'); r.payment_status = r.payment_status === 'paid' ? 'refunded' : 'unpaid'; r.status = 'cancelled'; const out = resRes(r, me.role === 'admin' && p.includes('/admin/')); r.seatIds = []; r.names = []; return json(res, 200, { data: { ...out, jumlah_kursi: 0, passengers: [] } }); }

  // ---- Admin ----
  if (p.startsWith('/admin')) {
    if (!need(true)) return;
    if (m('GET', '/admin/dashboard')) { const paid = reservations.filter((r) => r.payment_status === 'paid'); const per = {}; paid.forEach((r) => { per[trips.find((t) => t.id === r.trip_id).route_id] = (per[trips.find((t) => t.id === r.trip_id).route_id] || 0) + r.total; });
      return json(res, 200, { data: { total_reservasi: reservations.length, reservasi_pending: reservations.filter((r) => r.status === 'pending').length, pendapatan: money(paid.reduce((s, r) => s + r.total, 0)), trip_mendatang: trips.filter((t) => t.tanggal_berangkat >= ymd(new Date())).length, per_status: { pending: reservations.filter((r) => r.status === 'pending').length, confirmed: reservations.filter((r) => r.status === 'confirmed').length, cancelled: reservations.filter((r) => r.status === 'cancelled').length }, pendapatan_per_rute: routes.map((r) => ({ route_id: r.id, asal: r.asal, tujuan: r.tujuan, pendapatan: money(per[r.id] || 0) })) } }); }
    if (m('GET', '/admin/reservations')) { const list = reservations.filter((r) => (!q.get('status') || r.status === q.get('status')) && (!q.get('payment_status') || r.payment_status === q.get('payment_status')) && (!q.get('tanggal') || trips.find((t) => t.id === r.trip_id).tanggal_berangkat === q.get('tanggal')) && (!q.get('q') || (() => { const u = users.find((z) => z.id === r.user_id); return (u.name + u.email).toLowerCase().includes(q.get('q').toLowerCase()); })())).sort((a, b) => b.id - a.id); return json(res, 200, page(list, q, (r) => resRes(r, true))); }
    if ((x = m('GET', '/admin/reservations/(\\d+)'))) { const r = reservations.find((q2) => q2.id === +x[1]); return r ? json(res, 200, { data: resRes(r, true) }) : notFound(); }
    if ((x = m('POST', '/admin/reservations/(\\d+)/cancel'))) { const r = reservations.find((q2) => q2.id === +x[1]); if (!r) return notFound(); if (r.status === 'cancelled') return err(res, 409, 'INVALID_STATE', 'Reservasi sudah dibatalkan.'); r.payment_status = r.payment_status === 'paid' ? 'refunded' : 'unpaid'; r.status = 'cancelled'; r.seatIds = []; r.names = []; return json(res, 200, { data: resRes(r, true) }); }
    if (m('GET', '/admin/buses')) return json(res, 200, page([...buses].reverse(), q, (b) => b));
    if ((x = m('GET', '/admin/buses/(\\d+)'))) { const b = busOf(+x[1]); return b ? json(res, 200, { data: { ...b, seats: seats.filter((s) => s.bus_id === b.id).map((s) => ({ id: s.id, seat_number: s.seat_number })) } }) : notFound(); }
    if (m('POST', '/admin/buses')) { const e = {}; if (!body.plat_nomor) e.plat_nomor = ['Plat nomor wajib diisi.']; else if (buses.some((b) => b.plat_nomor === body.plat_nomor)) e.plat_nomor = ['Plat nomor sudah terdaftar.']; if (!body.tipe_bus) e.tipe_bus = ['Tipe bus wajib diisi.']; if (!(body.jumlah_baris >= 1 && body.jumlah_baris <= 20)) e.jumlah_baris = ['Jumlah baris 1-20.']; if (Object.keys(e).length) return invalid(e); return json(res, 201, { data: mkBus(body.plat_nomor, body.tipe_bus, body.jumlah_baris, body.status || 'Active') }); }
    if ((x = m('PUT', '/admin/buses/(\\d+)'))) { const b = busOf(+x[1]); if (!b) return notFound(); if (buses.some((o) => o.id !== b.id && o.plat_nomor === body.plat_nomor)) return invalid({ plat_nomor: ['Plat nomor sudah terdaftar.'] }); Object.assign(b, { plat_nomor: body.plat_nomor, tipe_bus: body.tipe_bus, status: body.status }); return json(res, 200, { data: b }); }
    if ((x = m('DELETE', '/admin/buses/(\\d+)'))) { const b = busOf(+x[1]); if (!b) return notFound(); if (trips.some((t) => t.bus_id === b.id)) return err(res, 409, 'HAS_DEPENDENCIES', 'Bus masih dipakai oleh trip.'); buses.splice(buses.indexOf(b), 1); return json(res, 204, null); }
    if (m('GET', '/admin/routes')) return json(res, 200, page([...routes].reverse(), q, (r) => r));
    if (m('POST', '/admin/routes')) { if (!body.asal || !body.tujuan) return invalid({ asal: ['Asal & tujuan wajib diisi.'] }); if (body.asal === body.tujuan) return invalid({ tujuan: ['Tujuan tidak boleh sama dengan asal.'] }); if (routes.some((r) => r.asal === body.asal && r.tujuan === body.tujuan)) return invalid({ tujuan: ['Rute ini sudah ada.'] }); const r = mkRoute(body.asal, body.tujuan); r.status = body.status || 'Active'; return json(res, 201, { data: r }); }
    if ((x = m('PUT', '/admin/routes/(\\d+)'))) { const r = routeOf(+x[1]); if (!r) return notFound(); Object.assign(r, { asal: body.asal, tujuan: body.tujuan, status: body.status }); return json(res, 200, { data: r }); }
    if ((x = m('DELETE', '/admin/routes/(\\d+)'))) { const r = routeOf(+x[1]); if (!r) return notFound(); if (trips.some((t) => t.route_id === r.id)) return err(res, 409, 'HAS_DEPENDENCIES', 'Rute masih dipakai oleh trip.'); routes.splice(routes.indexOf(r), 1); return json(res, 204, null); }
    if (m('GET', '/admin/trips')) { const list = trips.filter((t) => (!q.get('route_id') || t.route_id === +q.get('route_id')) && (!q.get('bus_id') || t.bus_id === +q.get('bus_id')) && (!q.get('tanggal_dari') || t.tanggal_berangkat >= q.get('tanggal_dari')) && (!q.get('tanggal_sampai') || t.tanggal_berangkat <= q.get('tanggal_sampai'))).sort((a, b) => b.tanggal_berangkat.localeCompare(a.tanggal_berangkat)); return json(res, 200, page(list, q, (t) => tripRes(t, true))); }
    if (m('POST', '/admin/trips')) { const e = {}; if (!body.bus_id) e.bus_id = ['Bus wajib dipilih.']; if (!body.route_id) e.route_id = ['Rute wajib dipilih.']; if (!body.tanggal_berangkat) e.tanggal_berangkat = ['Tanggal wajib diisi.']; if (!body.jam_berangkat) e.jam_berangkat = ['Jam wajib diisi.']; if (!(+body.harga > 0)) e.harga = ['Harga harus lebih dari 0.']; if (Object.keys(e).length) return invalid(e); if (trips.some((t) => t.bus_id === +body.bus_id && t.tanggal_berangkat === body.tanggal_berangkat)) return err(res, 422, 'SCHEDULE_CONFLICT', 'Bus sudah memiliki trip pada tanggal tersebut.'); const t = { id: seq.trip++, bus_id: +body.bus_id, route_id: +body.route_id, tanggal_berangkat: body.tanggal_berangkat, jam_berangkat: body.jam_berangkat, harga: +body.harga }; trips.push(t); return json(res, 201, { data: tripRes(t, true) }); }
    if ((x = m('PUT', '/admin/trips/(\\d+)'))) { const t = trips.find((q2) => q2.id === +x[1]); if (!t) return notFound(); const changed = t.bus_id !== +body.bus_id || t.route_id !== +body.route_id || t.tanggal_berangkat !== body.tanggal_berangkat || t.jam_berangkat !== body.jam_berangkat; if (changed && reservations.some((r) => r.trip_id === t.id && r.status !== 'cancelled')) return err(res, 409, 'TRIP_HAS_RESERVATIONS', 'Trip sudah memiliki reservasi.'); Object.assign(t, { bus_id: +body.bus_id, route_id: +body.route_id, tanggal_berangkat: body.tanggal_berangkat, jam_berangkat: body.jam_berangkat, harga: +body.harga }); return json(res, 200, { data: tripRes(t, true) }); }
    if ((x = m('DELETE', '/admin/trips/(\\d+)'))) { const t = trips.find((q2) => q2.id === +x[1]); if (!t) return notFound(); if (reservations.some((r) => r.trip_id === t.id)) return err(res, 409, 'TRIP_HAS_RESERVATIONS', 'Trip sudah memiliki reservasi.'); trips.splice(trips.indexOf(t), 1); return json(res, 204, null); }
  }
  return notFound();
}).listen(PORT, () => console.log(`Mock API + frontend: http://localhost:${PORT}/app/  (admin@example.com / customer@example.com, password: password)`));
