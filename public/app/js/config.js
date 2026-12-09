// Alamat API. Urutan prioritas:
//   1) localStorage 'ltrans_api'  (untuk dev: localStorage.setItem('ltrans_api','http://localhost:8000/api/v1'))
//   2) window.LTRANS_API_BASE     (bisa diset sebelum main.js dimuat)
//   3) '/api/v1'                  (frontend disajikan Laravel dari domain yang sama: /app/)
export const API_BASE = (
  (typeof localStorage !== 'undefined' && localStorage.getItem('ltrans_api')) ||
  window.LTRANS_API_BASE ||
  '/api/v1'
).replace(/\/+$/, '');

export const STORAGE = { token: 'ltrans_token', user: 'ltrans_user', booking: 'ltrans_booking' };
