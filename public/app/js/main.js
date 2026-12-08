import { route, start } from './router.js';
import { session, Auth } from './api.js';

route('/', () => import('./pages/home.js'));
route('/login', () => import('./pages/auth.js').then((m) => ({ default: m.login })), 'guest');
route('/register', () => import('./pages/auth.js').then((m) => ({ default: m.register })), 'guest');
route('/trips', () => import('./pages/search.js'), 'auth');
route('/booking/:tripId', () => import('./pages/booking.js').then((m) => ({ default: m.fillData })), 'auth');
route('/reservation/:id', () => import('./pages/booking.js').then((m) => ({ default: m.review })), 'auth');
route('/payment/:id', () => import('./pages/booking.js').then((m) => ({ default: m.payment })), 'auth');
route('/ticket/:id', () => import('./pages/booking.js').then((m) => ({ default: m.ticket })), 'auth');
route('/account/orders', () => import('./pages/account.js').then((m) => ({ default: m.orders })), 'auth');
route('/account/history', () => import('./pages/account.js').then((m) => ({ default: m.history })), 'auth');
route('/account/profile', () => import('./pages/account.js').then((m) => ({ default: m.profile })), 'auth');
route('/admin', () => import('./pages/admin.js').then((m) => ({ default: m.dashboard })), 'admin');
route('/admin/reservations', () => import('./pages/admin.js').then((m) => ({ default: m.reservations })), 'admin');
route('/admin/trips', () => import('./pages/admin.js').then((m) => ({ default: m.trips })), 'admin');
route('/admin/users', () => import('./pages/admin.js').then((m) => ({ default: m.users })), 'admin');
route('/admin/buses', () => import('./pages/admin.js').then((m) => ({ default: m.buses })), 'admin');
route('/admin/routes', () => import('./pages/admin.js').then((m) => ({ default: m.routes })), 'admin');

// Sinkronkan data user dari server (peran bisa berubah) sebelum render pertama.
(async () => {
  if (session.token) {
    try { const me = await Auth.me(); session.setUser(me.data); } catch { /* 401 ditangani api.js */ }
  }
  start();
})();
