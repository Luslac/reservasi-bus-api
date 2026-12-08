import { html, render, $, $$, on, rupiah, num, icon, raw } from '../util.js';
import { getLookups, searchFormHtml, bindSearchForm, fillRoute } from './searchform.js';

const SLIDES = ['banner-1.jpg', 'banner-2.jpg', 'banner-3.jpg'];
const AREAS = [
  ['Area Timur', 95, 'area-timur.jpg'], ['Area Tengah', 244, 'area-tengah.jpg'],
  ['Area Barat', 142, 'area-barat.jpg'], ['Area Sumatera', 47, 'area-sumatera.jpg'],
];
const FEATURES = [
  ['Layanan', 'Kepuasan penumpang adalah prioritas kami. Nikmati kemudahan dan kenyamanan layanan LTrans.', 'heart'],
  ['Armada Handal', 'Kami menggunakan armada dengan keluaran terbaru, dilengkapi fitur yang menambah kenyamanan penumpang.', 'bus'],
  ['Harga Terbaik', 'Dapatkan penawaran harga terbaik dari kami, dengan layanan yang tetap nyaman.', 'tag'],
  ['Reservasi Online', 'Semakin mudah mendapatkan layanan LTrans, pembelian tiket dapat dilakukan secara online.', 'ticket'],
];

export default async function home({ view }) {
  render(view, html`
    <section class="hero">
      <div class="hero-slides">${SLIDES.map((s, i) => html`<div class="hero-slide ${i === 0 ? 'on' : ''}" style="background-image:url('img/${s}')"></div>`)}</div>
      <div class="wrap">
        <h1>Armada Terbaik</h1>
        <p class="sub">Pengalaman perjalanan terbaik dengan beragam fasilitas</p>
        <div class="search-tab">${icon('ticket')} Cari Tiket Bus</div>
        <div class="search-card" id="sc"><div class="skeleton" style="height:146px"></div></div>
        <div id="routeChips"></div>
      </div>
      <div class="hero-dots">${SLIDES.map((_, i) => html`<button class="${i === 0 ? 'on' : ''}" data-slide="${i}" aria-label="Slide ${i + 1}"></button>`)}</div>
    </section>

    <section class="partner"><div class="partner-bg"></div><div class="wrap">
      <div class="partner-box">
        <h2>Mitra Setia Perjalanan Anda</h2>
        <p>LTrans menjadi moda transportasi unggul dalam kualitas melalui pelayanan dan kenyamanan para pengguna jasa.</p>
        <div class="stats">
          <div class="s"><div class="lbl">Armada Reguler</div><div class="num" data-count id="st-armada">+0</div></div>
          <div class="s"><div class="lbl">Double Decker</div><div class="num" data-count id="st-dd">0</div></div>
          <div class="s"><div class="lbl">Agen</div><div class="num" data-count data-to="528" data-plus>+0</div></div>
          <div class="s"><div class="lbl">Rute Perjalanan</div><div class="num" data-count id="st-rute">+0</div></div>
        </div>
      </div>
    </div></section>

    <section class="section"><div class="wrap">
      <div class="section-head"><h2>Jaringan Agen LTrans</h2><p>LTrans memiliki jaringan agen perwakilan yang tersebar di Pulau Jawa dan Sumatera.</p></div>
      <div class="areas">${AREAS.map(([n, c, img]) => html`<article class="area-card"><div class="top"><small>LOKASI</small><h3>${n}</h3><div class="cnt">${c} Agen</div></div><img src="img/${img}" alt="${n}" loading="lazy"></article>`)}</div>
      <div class="features">${FEATURES.map(([t, d, ic]) => html`<div class="feature"><div class="ico">${icon(ic)}</div><div><h4>${t}</h4><p>${d}</p></div></div>`)}</div>
      <div class="app-promo"><h2>Pesan tiket semakin mudah dimana saja!</h2><img src="img/app-phone.png" alt="Aplikasi LTrans" loading="lazy"></div>
    </div></section>`);

  // Slider banner
  let cur = 0;
  const slides = $$('.hero-slide', view), dots = $$('.hero-dots button', view);
  const go = (i) => { cur = (i + slides.length) % slides.length; slides.forEach((s, k) => s.classList.toggle('on', k === cur)); dots.forEach((d, k) => d.classList.toggle('on', k === cur)); };
  const timer = setInterval(() => go(cur + 1), 5500);
  on(view, 'click', '[data-slide]', (e, t) => go(+t.dataset.slide));

  // Form pencarian + data publik
  const sc = $('#sc', view);
  let lk;
  try {
    lk = await getLookups();
  } catch (e) {
    render(sc, html`<div class="notice err">Tidak dapat memuat data kota & armada: ${e.message}</div><button class="btn btn-primary" id="retry">Coba Lagi</button>`);
    $('#retry', sc).addEventListener('click', () => location.reload());
    return () => clearInterval(timer);
  }
  render(sc, searchFormHtml(lk));
  bindSearchForm(sc);

  // Rute populer (endpoint publik /routes)
  if (lk.routes.length) {
    render($('#routeChips', view), html`<div class="chips" style="color:#fff"><span>Rute populer:</span>${lk.routes.slice(0, 8).map((r) =>
      html`<button class="chip" data-route="${r.asal}|${r.tujuan}" type="button">${r.asal} → ${r.tujuan}${r.harga_mulai && html`<b>mulai ${rupiah(r.harga_mulai)}</b>`}</button>`)}</div>`);
    on(view, 'click', '[data-route]', (e, t) => { const [a, b] = t.dataset.route.split('|'); fillRoute(sc, a, b); });
  }

  // Angka statistik dari data nyata
  const totalBus = lk.busTypes.reduce((s, b) => s + b.jumlah_bus, 0);
  const dd = lk.busTypes.filter((b) => /double/i.test(b.tipe_bus)).reduce((s, b) => s + b.jumlah_bus, 0);
  $('#st-armada', view).dataset.to = totalBus; $('#st-armada', view).dataset.plus = '1';
  $('#st-dd', view).dataset.to = dd;
  $('#st-rute', view).dataset.to = lk.routes.length; $('#st-rute', view).dataset.plus = '1';
  $$('[data-count]', view).forEach((el) => {
    const to = +el.dataset.to || 0, plus = 'plus' in el.dataset, t0 = performance.now();
    const step = (t) => { const p = Math.min(1, (t - t0) / 1200); el.textContent = (plus ? '+' : '') + num(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  return () => clearInterval(timer);
}
