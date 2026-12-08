import { html, render, $, on, rupiah } from '../util.js';
import { Auth, session, errorText } from '../api.js';
import { navigate, safeNext } from '../router.js';
import { withLoading, clearFormErrors, showFormErrors, toast } from '../ui.js';

const shell = (img, body) => html`<section class="auth">
  <div class="auth-img" style="background-image:url('img/${img}')"><div class="logo-chip"><img src="img/logo.png" alt="LTrans"></div></div>
  <div class="auth-form"><div class="inner">${body}<p class="copy">© 2026 PT. LTrans Transport. All Rights Reserved</p></div></div></section>`;

async function afterAuth(res, next) {
  session.set({ token: res.data.token, user: res.data.user });
  toast(`Selamat datang, ${res.data.user.name}!`, 'ok');
  navigate(res.data.user.role === 'admin' && next === '/' ? '/admin' : safeNext(next), true);
}

export function login({ view, query }) {
  const next = query.next || '/';
  render(view, shell('login-crew.jpg', html`
    <h1>Masuk</h1>
    <p class="lead">Mau kemana kamu pergi? LTrans mitra setia perjalanan kamu.</p>
    ${query.next && html`<div class="notice info">Silakan masuk untuk melanjutkan.</div>`}
    <form id="f" novalidate>
      <div class="form-row"><label class="l" for="email">Email</label><input class="input" id="email" name="email" type="email" autocomplete="email" placeholder="nama@email.com" required><div class="field-error" data-for="email"></div></div>
      <div class="form-row"><label class="l" for="password">Kata Sandi</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" placeholder="Masukkan kata sandi" required><div class="field-error" data-for="password"></div></div>
      <div class="form-error"></div>
      <button class="btn btn-primary btn-block btn-lg" type="submit" data-loading="Masuk…">Masuk</button>
    </form>
    <p class="foot">Belum punya akun LTrans? <a class="link" href="#/register${query.next ? '?next=' + encodeURIComponent(query.next) : ''}">Daftar sekarang</a></p>
    <div class="demo-box"><b>Akun demo</b> (kata sandi: <code>password</code>)<br>
      <button type="button" data-demo="customer@example.com">Isi sebagai customer</button><button type="button" data-demo="admin@example.com">Isi sebagai admin</button></div>`));
  const form = $('#f', view);
  on(view, 'click', '[data-demo]', (e, t) => { form.email.value = t.dataset.demo; form.password.value = 'password'; });
  form.addEventListener('submit', (e) => {
    e.preventDefault(); clearFormErrors(form);
    const email = form.email.value.trim(), password = form.password.value;
    if (!email || !password) { $('.form-error', form).innerHTML = '<div class="notice err">Email dan kata sandi wajib diisi.</div>'; return; }
    withLoading($('button[type=submit]', form), async () => {
      try { await afterAuth(await Auth.login(email, password), next); }
      catch (err) { showFormErrors(form, err); }
    });
  });
}

export function register({ view, query }) {
  const next = query.next || '/';
  render(view, shell('register-seat.jpg', html`
    <h1>Daftar</h1>
    <p class="lead">Menikmati pelayanan dan kenyamanan perjalanan dengan LTrans.</p>
    <form id="f" novalidate>
      <div class="form-row"><label class="l" for="name">Nama Lengkap</label><input class="input" id="name" name="name" maxlength="100" autocomplete="name" placeholder="Nama lengkap" required><div class="field-error" data-for="name"></div></div>
      <div class="form-row"><label class="l" for="email">Email</label><input class="input" id="email" name="email" type="email" maxlength="150" autocomplete="email" placeholder="nama@email.com" required><div class="field-error" data-for="email"></div></div>
      <div class="grid-2">
        <div class="form-row"><label class="l" for="password">Kata Sandi</label><input class="input" id="password" name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" placeholder="8–72 karakter" required><div class="field-error" data-for="password"></div></div>
        <div class="form-row"><label class="l" for="pc">Ulangi Kata Sandi</label><input class="input" id="pc" name="password_confirmation" type="password" autocomplete="new-password" placeholder="Ulangi kata sandi" required><div class="field-error" data-for="password_confirmation"></div></div>
      </div>
      <label class="check" style="margin-bottom:16px"><input type="checkbox" name="agree" required> <span>Dengan mendaftar, saya menyetujui Syarat &amp; Ketentuan dan Kebijakan Privasi LTrans</span></label>
      <div class="form-error"></div>
      <button class="btn btn-primary btn-block btn-lg" type="submit" data-loading="Mendaftar…">Daftar</button>
    </form>
    <p class="foot">Sudah punya akun? <a class="link" href="#/login${query.next ? '?next=' + encodeURIComponent(query.next) : ''}">Masuk</a></p>`));
  const form = $('#f', view);
  form.addEventListener('submit', (e) => {
    e.preventDefault(); clearFormErrors(form);
    const d = { name: form.name.value.trim(), email: form.email.value.trim(), password: form.password.value, password_confirmation: form.password_confirmation.value };
    const errs = {};
    if (!d.name) errs.name = ['Nama wajib diisi.'];
    if (!d.email) errs.email = ['Email wajib diisi.'];
    if (d.password.length < 8) errs.password = ['Kata sandi minimal 8 karakter.'];
    else if (d.password !== d.password_confirmation) errs.password_confirmation = ['Konfirmasi kata sandi tidak sama.'];
    if (!form.agree.checked) { $('.form-error', form).innerHTML = '<div class="notice err">Anda harus menyetujui syarat &amp; ketentuan.</div>'; }
    if (Object.keys(errs).length) return showFormErrors(form, { errors: errs });
    if (!form.agree.checked) return;
    withLoading($('button[type=submit]', form), async () => {
      try { await afterAuth(await Auth.register(d), next); }
      catch (err) { showFormErrors(form, err); }
    });
  });
}
