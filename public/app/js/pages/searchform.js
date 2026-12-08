// Form pencarian tiket (dipakai di beranda & halaman hasil).
import { html, icon, todayYmd, addDays, $ } from '../util.js';
import { Lookup } from '../api.js';
import { navigate } from '../router.js';

let cache = null;
export function getLookups(force = false) {
  if (!cache || force) {
    cache = Promise.all([Lookup.locations(), Lookup.busTypes(), Lookup.routes()])
      .then(([l, b, r]) => ({ locations: l.data, busTypes: b.data, routes: r.data }))
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
}

export function searchFormHtml(lk, v = {}) {
  const opt = (list, sel, ph) => html`<option value="">${ph}</option>${list.map((x) => html`<option value="${x}" ${x === sel ? 'selected' : ''}>${x}</option>`)}`;
  const tomorrow = addDays(todayYmd(), 1);
  return html`<form class="search-grid" id="sf" novalidate>
    <div class="sg-a"><div class="field-box"><span class="ic">${icon('pin')}</span><div class="in"><label for="sf-asal">Asal</label>
      <select id="sf-asal" name="asal" required>${opt(lk.locations.asal, v.asal, 'Pilih Asal')}</select></div></div></div>
    <div class="sg-a"><div class="field-box"><span class="ic">${icon('flag')}</span><div class="in"><label for="sf-tujuan">Tujuan</label>
      <select id="sf-tujuan" name="tujuan" required>${opt(lk.locations.tujuan, v.tujuan, 'Pilih Tujuan')}</select></div></div></div>
    <div class="sg-b"><div class="field-box"><span class="ic">${icon('cal')}</span><div class="in"><label for="sf-tgl">Pergi</label>
      <input id="sf-tgl" type="date" name="tanggal" min="${todayYmd()}" value="${v.tanggal || tomorrow}" required></div></div></div>
    <div class="sg-b"><div class="field-box"><span class="ic">${icon('seat')}</span><div class="in"><label for="sf-n">Jumlah Kursi</label>
      <select id="sf-n" name="jumlah_kursi">${Array.from({ length: 10 }, (_, i) => html`<option value="${i + 1}" ${String(v.jumlah_kursi || 1) === String(i + 1) ? 'selected' : ''}>${i + 1} Kursi</option>`)}</select></div></div></div>
    <div class="sg-b"><div class="field-box"><span class="ic">${icon('bus')}</span><div class="in"><label for="sf-tipe">Kelas</label>
      <select id="sf-tipe" name="tipe_bus"><option value="">Semua Kelas Armada</option>${lk.busTypes.map((b) => html`<option value="${b.tipe_bus}" ${b.tipe_bus === v.tipe_bus ? 'selected' : ''}>${b.tipe_bus}</option>`)}</select></div></div></div>
    <div class="search-submit"><button class="btn btn-primary" type="submit">${icon('search')} Cari Tiket</button></div>
    <div class="form-error" style="grid-column:1/-1"></div>
  </form>`;
}

export function bindSearchForm(root) {
  const form = $('#sf', root);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const box = $('.form-error', form);
    const fail = (m) => { box.innerHTML = `<div class="notice err">${m}</div>`; };
    if (!d.asal || !d.tujuan) return fail('Pilih kota asal dan tujuan terlebih dahulu.');
    if (d.asal === d.tujuan) return fail('Kota asal dan tujuan tidak boleh sama.');
    if (!d.tanggal || d.tanggal < todayYmd()) return fail('Tanggal keberangkatan tidak boleh sebelum hari ini.');
    const q = new URLSearchParams();
    Object.entries(d).forEach(([k, v]) => v && q.set(k, v));
    navigate('/trips?' + q.toString());
  });
  return form;
}

export const fillRoute = (root, asal, tujuan) => {
  const a = $('#sf-asal', root), t = $('#sf-tujuan', root);
  if (a) a.value = asal; if (t) t.value = tujuan;
};
