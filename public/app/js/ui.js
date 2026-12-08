// Komponen UI bersama: toast, modal, konfirmasi, tombol loading, error form.
import { html, render, $, $$, esc } from './util.js';

export function toast(msg, type = '') {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

export function openModal(content, { title = '', size = '', onClose } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true">
    <div class="modal-head"><h3>${esc(title)}</h3><button class="modal-x" aria-label="Tutup" data-close>&times;</button></div>
    <div class="modal-body"></div></div>`;
  render($('.modal-body', back), content);
  document.body.appendChild(back);
  document.body.style.overflow = 'hidden';
  const close = () => {
    back.remove();
    if (!$('.modal-back')) document.body.style.overflow = '';
    document.removeEventListener('keydown', onKey);
    onClose && onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  back.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  return { el: back, body: $('.modal-body', back), close };
}

export function confirmBox({ title = 'Konfirmasi', message, okText = 'Ya', cancelText = 'Batal', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal(html`<p>${message}</p>
      <div class="modal-foot" style="padding:18px 0 0">
        <button class="btn btn-ghost" data-close>${cancelText}</button>
        <button class="btn ${danger ? 'btn-solid-danger' : 'btn-primary'}" data-ok>${okText}</button>
      </div>`, { title, onClose: () => { if (!done) resolve(false); } });
    $('[data-ok]', m.el).addEventListener('click', () => { done = true; m.close(); resolve(true); });
  });
}

// Jalankan aksi async pada tombol dengan status loading + cegah klik ganda.
export async function withLoading(btn, fn) {
  if (!btn || btn.classList.contains('is-loading')) return;
  const old = btn.innerHTML;
  btn.classList.add('is-loading');
  btn.innerHTML = `<span class="spinner"></span> ${btn.dataset.loading || 'Memproses…'}`;
  try { return await fn(); }
  finally { btn.classList.remove('is-loading'); btn.innerHTML = old; }
}

export function clearFormErrors(form) {
  $$('.field-error', form).forEach((e) => (e.textContent = ''));
  $$('.invalid', form).forEach((e) => e.classList.remove('invalid'));
  const g = $('.form-error', form); if (g) g.innerHTML = '';
}
// Tampilkan error validasi 422 ({field: [pesan]}) di bawah input ber-`name` yang sama.
export function showFormErrors(form, err) {
  const errors = err?.errors || {};
  let unmatched = [];
  Object.entries(errors).forEach(([field, msgs]) => {
    const input = form.querySelector(`[name="${CSS.escape(field)}"]`);
    const slot = form.querySelector(`.field-error[data-for="${CSS.escape(field)}"]`);
    if (input && slot) { input.classList.add('invalid'); slot.textContent = msgs[0]; }
    else unmatched = unmatched.concat(msgs);
  });
  const g = $('.form-error', form);
  const text = unmatched.length ? unmatched.join(' ') : (!Object.keys(errors).length ? err.message : '');
  if (g && text) g.innerHTML = `<div class="notice err">${esc(text)}</div>`;
  else if (text) toast(text, 'err');
}
