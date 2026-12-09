// Klien API: base URL, header Authorization, penanganan error seragam {message, code, errors}.
import { API_BASE, STORAGE } from './config.js';
import { qs } from './util.js';

export class ApiError extends Error {
  constructor(status, body) {
    super((body && body.message) || 'Terjadi kesalahan.');
    this.status = status;
    this.code = (body && body.code) || 'ERROR';
    this.errors = (body && body.errors) || null;
    this.body = body || {};
  }
}

const safeGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* ignore */ } };

export const session = {
  get token() { return safeGet(STORAGE.token); },
  get user() { try { return JSON.parse(safeGet(STORAGE.user)); } catch { return null; } },
  get isAdmin() { return this.user?.role === 'admin'; },
  set({ token, user }) { safeSet(STORAGE.token, token); safeSet(STORAGE.user, JSON.stringify(user)); },
  setUser(user) { safeSet(STORAGE.user, JSON.stringify(user)); },
  clear() { safeSet(STORAGE.token, null); safeSet(STORAGE.user, null); },
};

const listeners = new Set();
export const onSessionExpired = (fn) => listeners.add(fn);

async function request(method, path, { query, body, auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && session.token) headers.Authorization = 'Bearer ' + session.token;

  let res;
  try {
    res = await fetch(API_BASE + path + qs(query), { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0, { message: 'Tidak dapat terhubung ke server. Periksa koneksi atau alamat API.', code: 'NETWORK' });
  }
  if (res.status === 204) return null;

  let data = null;
  try { data = await res.json(); } catch { /* bukan JSON */ }
  if (!res.ok) {
    if (res.status === 429) data = { message: 'Terlalu banyak percobaan. Coba lagi sebentar lagi.', code: 'THROTTLED' };
    if (!data) data = { message: `Server mengembalikan error ${res.status}.`, code: 'SERVER_ERROR' };
    const err = new ApiError(res.status, data);
    // Token tidak valid/kedaluwarsa -> paksa login ulang. (INVALID_CREDENTIALS bukan token kedaluwarsa.)
    if (res.status === 401 && err.code === 'UNAUTHENTICATED' && auth) {
      session.clear();
      listeners.forEach((fn) => fn());
    }
    throw err;
  }
  return data;
}

export const api = {
  get: (p, query, opt) => request('GET', p, { query, ...opt }),
  post: (p, body, opt) => request('POST', p, { body: body ?? {}, ...opt }),
  put: (p, body) => request('PUT', p, { body }),
  del: (p) => request('DELETE', p),
};

// Ambil semua halaman (dibatasi) untuk daftar berpaginasi.
export async function fetchAll(path, query = {}, maxPages = 6) {
  let page = 1, last = 1, items = [], total = 0;
  do {
    const r = await api.get(path, { ...query, per_page: 50, page });
    items = items.concat(r.data);
    last = r.meta.last_page; total = r.meta.total; page++;
  } while (page <= last && page <= maxPages);
  return { items, total, truncated: last > maxPages };
}

// ---- Endpoint terbungkus ----
export const Auth = {
  login: (email, password) => api.post('/auth/login', { email, password }, { auth: false }),
  register: (d) => api.post('/auth/register', d, { auth: false }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
};
export const Lookup = {
  locations: () => api.get('/locations', null, { auth: false }),
  busTypes: () => api.get('/bus-types', null, { auth: false }),
  routes: () => api.get('/routes', null, { auth: false }),
};
export const Trips = {
  search: (q) => api.get('/trips', q),
  show: (id) => api.get('/trips/' + id),
};
export const Reservations = {
  list: (q) => api.get('/reservations', q),
  show: (id) => api.get('/reservations/' + id),
  create: (body) => api.post('/reservations', body),
  pay: (id) => api.post(`/reservations/${id}/pay`),
  cancel: (id) => api.post(`/reservations/${id}/cancel`),
};
export const Admin = {
  dashboard: () => api.get('/admin/dashboard'),
  reservations: (q) => api.get('/admin/reservations', q),
  reservation: (id) => api.get('/admin/reservations/' + id),
  cancelReservation: (id) => api.post(`/admin/reservations/${id}/cancel`),
  buses: (q) => api.get('/admin/buses', q),
  bus: (id) => api.get('/admin/buses/' + id),
  createBus: (b) => api.post('/admin/buses', b),
  updateBus: (id, b) => api.put('/admin/buses/' + id, b),
  deleteBus: (id) => api.del('/admin/buses/' + id),
  routes: (q) => api.get('/admin/routes', q),
  createRoute: (b) => api.post('/admin/routes', b),
  updateRoute: (id, b) => api.put('/admin/routes/' + id, b),
  deleteRoute: (id) => api.del('/admin/routes/' + id),
  trips: (q) => api.get('/admin/trips', q),
  createTrip: (b) => api.post('/admin/trips', b),
  updateTrip: (id, b) => api.put('/admin/trips/' + id, b),
  deleteTrip: (id) => api.del('/admin/trips/' + id),
};

// Pesan error ramah-pengguna berdasarkan `code` (frontend menentukan perilaku dari code, bukan message).
export function errorText(e) {
  if (!(e instanceof ApiError)) return 'Terjadi kesalahan tak terduga.';
  if (e.code === 'SEAT_TAKEN' && e.body.seat_numbers?.length) return `Kursi ${e.body.seat_numbers.join(', ')} baru saja dipesan orang lain.`;
  return e.message;
}
