(() => {
  const APP_URL = 'https://apps.apple.com/app/id6849043633';
  document.querySelectorAll('[data-app]').forEach((a) => (a.href = APP_URL));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------- 3D tags (stacked layers give the tag a real thickness) ----------
  const SHAPE = 'M110 22 L198 96 L198 278 L22 278 L22 96 Z';
  const svg = (fill, inner = '') =>
    `<svg viewBox="0 0 220 300"><path d="${SHAPE}" fill="${fill}" stroke="${fill}" stroke-width="28" stroke-linejoin="round"/>${inner}</svg>`;
  const hole = (c) => `<circle cx="110" cy="92" r="15" fill="${c}"/>`;
  const face = (ink, y = 170) =>
    `<g class="eyes"><circle cx="78" cy="${y}" r="12" fill="${ink}"/><circle cx="142" cy="${y}" r="12" fill="${ink}"/></g>` +
    `<path d="M76 ${y + 34} Q110 ${y + 70} 144 ${y + 34}" stroke="${ink}" stroke-width="12" fill="none" stroke-linecap="round"/>`;

  function makeTag(el, { front, back, edge = '#C6D4EE', depth = 14 }) {
    let h = '';
    for (let i = 1; i < depth; i++) h += `<div class="ly edge" style="transform:translateZ(${i - depth / 2}px)">${svg(edge)}</div>`;
    h += `<div class="ly" style="transform:translateZ(${depth / 2}px)">${front}</div>`;
    h += `<div class="ly" style="transform:rotateY(180deg) translateZ(${depth / 2}px)">${back}</div>`;
    el.innerHTML = h;
  }

  // ---------- Christmas look (visitor's date): Dec 1 to Jan 6 ----------
  const now = new Date();
  const xmas = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
  const hat = xmas
    ? `<path d="M30 104 C40 50 78 14 126 10 C160 7 190 24 206 58 L188 74 C178 52 160 44 144 48 C156 66 162 86 166 104 Z" fill="#E11D2E"/>` +
      `<rect x="16" y="90" width="188" height="36" rx="18" fill="#fff" stroke="#E3EAF5" stroke-width="3"/>` +
      `<circle cx="200" cy="66" r="21" fill="#fff" stroke="#E3EAF5" stroke-width="3"/>`
    : '';
  if (xmas) {
    document.documentElement.classList.add('xmas');
    document.querySelectorAll('.brand img, link[rel="icon"], link[rel="apple-touch-icon"]').forEach((el) => {
      if (el.tagName === 'IMG') el.src = '/icon-christmas.png';
      else el.href = '/icon-christmas.png';
    });
    if (!reduce) {
      const snow = document.createElement('div');
      snow.className = 'snow';
      snow.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 28; i++) {
        const f = document.createElement('i');
        const s = 5 + ((i * 7) % 8);
        f.style.cssText = `left:${(i * 37) % 100}%;width:${s}px;height:${s}px;animation-duration:${9 + ((i * 3) % 8)}s;animation-delay:-${(i * 1.7) % 12}s`;
        snow.appendChild(f);
      }
      document.body.appendChild(snow);
    }
  }

  const heroTag = document.getElementById('heroTag');
  makeTag(heroTag, {
    front: svg('#fff', (xmas ? '' : hole('#1F6FEB')) + face('#0E1A33') + hat),
    back: svg('#fff', (xmas ? '' : hole('#1F6FEB')) + hat),
  });

  const flipTag = document.getElementById('flipTag');
  makeTag(flipTag, {
    front: svg('#fff', hole('#E8F1FF') +
      `<text x="110" y="200" text-anchor="middle" font-family="Lilita One" font-size="60" fill="#0E1A33">$2–4</text>` +
      `<text x="110" y="244" text-anchor="middle" font-family="Nunito" font-weight="800" font-size="22" fill="#55607A">Coffee mug</text>`),
    back: svg('#16A34A', hole('#E8F1FF') + face('#fff', 146) +
      `<text x="110" y="256" text-anchor="middle" font-family="Lilita One" font-size="32" fill="#fff">Give it away</text>`),
    edge: '#BFD0EA',
  });

  // ---------- story: the phone shows the app step by step ----------
  const story = document.querySelector('.story');
  const caps = [...document.querySelectorAll('.cap')];
  const scrs = [...document.querySelectorAll('.scr')];
  const bars = [...document.querySelectorAll('.bars b')];
  const phoneBox = document.querySelector('.phone-box');
  const pin = document.querySelector('.story-pin');
  const GLOW = ['rgba(31,111,235,.55)', 'rgba(22,163,74,.5)', 'rgba(31,111,235,.55)', 'rgba(22,163,74,.5)'];
  let step = -1;

  function fitPhone() {
    const desk = innerWidth >= 900;
    const h = desk ? innerHeight * 0.84 : innerHeight - 128 - 18 - 64;
    const w = desk ? 480 : innerWidth * 0.86;
    document.documentElement.style.setProperty('--k', Math.min(h / 872, w / 413).toFixed(4));
  }
  fitPhone();
  addEventListener('resize', fitPhone);

  function countUp(el) {
    const to = +el.dataset.count, t0 = performance.now();
    const tick = (t) => {
      const p = clamp((t - t0) / 900, 0, 1);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  let typeTimer;
  function typeOut(el) {
    const txt = el.dataset.text;
    let i = 0;
    clearInterval(typeTimer);
    el.textContent = '';
    el.classList.add('typing');
    typeTimer = setInterval(() => {
      el.textContent = txt.slice(0, ++i);
      if (i >= txt.length) { clearInterval(typeTimer); setTimeout(() => el.classList.remove('typing'), 600); }
    }, 38);
  }

  function setStep(s) {
    if (s === step) return;
    step = s;
    caps.forEach((c, i) => c.classList.toggle('on', i === s));
    scrs.forEach((c, i) => c.classList.toggle('on', i === s));
    pin.querySelector('.glow').style.setProperty('--gc', GLOW[s]);
    if (reduce) return;
    if (s === 0) { const f = scrs[0].querySelector('.flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
    if (s === 1) scrs[1].querySelectorAll('[data-count]').forEach(countUp);
    if (s === 2) typeOut(document.getElementById('typed'));
    const toast = scrs[3].querySelector('.toast');
    toast.classList.remove('go');
    if (s === 3) setTimeout(() => toast.classList.add('go'), 350);
  }
  setStep(0);

  // ---------- pricing tags swing when touched ----------
  document.querySelectorAll('.ptag-hang').forEach((t) =>
    t.addEventListener('pointerdown', () => { t.classList.remove('kick'); void t.offsetWidth; t.classList.add('kick'); }));
  document.querySelectorAll('.ptag-hang').forEach((t) => t.addEventListener('animationend', (e) => e.animationName === 'kick' && t.classList.remove('kick')));

  // ---------- reveal on scroll ----------
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('shown'), io.unobserve(e.target))), { threshold: 0.2 });
  document.querySelectorAll('.rv').forEach((el) => io.observe(el));

  // ---------- pointer + custom cursor ----------
  let px = 0, py = 0, mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
  const cursor = document.querySelector('.cursor');
  const dot = cursor.querySelector('.dot'), ring = cursor.querySelector('.ring');
  addEventListener('pointermove', (e) => {
    px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; mx = e.clientX; my = e.clientY;
    dot.style.transform = `translate(${mx}px,${my}px)`;
    cursor.classList.toggle('big', !!e.target.closest('a,.ptag-hang'));
  }, { passive: true });

  // ---------- one animation loop for everything ----------
  const pend = document.getElementById('pend');
  const flipPend = document.getElementById('flipPend');
  const honest = document.querySelector('.honest');
  const minis = [...document.querySelectorAll('.mini')];
  const grows = [...document.querySelectorAll('.grow')];

  function frame(now) {
    const t = now / 1000, sy = scrollY, vh = innerHeight;
    const m = reduce ? 0 : 1;

    // hero tag: hangs, sways, turns to show its thickness, follows the pointer
    if (sy < vh * 1.2) {
      pend.style.transform = `rotate(${m * (Math.sin(t * 1.25) * 4 + px * 6)}deg)`;
      heroTag.style.transform = `rotateY(${m * (Math.sin(t * 0.7) * 28 + px * 34 + sy * 0.25)}deg) rotateX(${m * (-py * 12)}deg)`;
      minis.forEach((el) => (el.style.transform = `translateY(${sy * el.dataset.d * m}px)`));
    }

    // story progress
    const r = story.getBoundingClientRect();
    const total = r.height - vh;
    if (r.top < vh && r.bottom > 0) {
      const p = clamp(-r.top / total, 0, 1);
      const s = Math.min(3, Math.floor(p * 4));
      setStep(s);
      bars.forEach((b, i) => (b.style.width = `${i < s ? 100 : i === s ? clamp(p * 4 - s, 0, 1) * 100 : 0}%`));
      phoneBox.style.transform = `rotateY(${m * ((0.5 - p) * 30 + px * 8)}deg) rotateX(${m * (6 - py * 6)}deg)`;
    }

    // honest: the tag flips from the price to "Give it away"
    const h = honest.getBoundingClientRect();
    if (h.top < vh && h.bottom > 0) {
      const p = clamp((vh * 0.5 - h.top - 220) / 300, 0, 1);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      flipPend.style.transform = `rotate(${m * Math.sin(t * 1.1) * 3}deg)`;
      flipTag.style.transform = `rotateY(${e * 180 + m * Math.sin(t * 0.8) * 10}deg)`;
    }

    // easy: each line grows as it reaches the middle of the screen
    grows.forEach((el) => {
      const b = el.getBoundingClientRect();
      if (b.bottom < -50 || b.top > vh + 50) return;
      const d = Math.abs((b.top + b.height / 2) / vh - 0.5);
      const k = reduce ? 1 : clamp(1.08 - d * 1.1, 0.5, 1);
      el.style.transform = `scale(${k.toFixed(3)})`;
      el.style.opacity = reduce ? 1 : clamp(1.15 - d * 1.6, 0.15, 1).toFixed(3);
    });

    // cursor ring follows with a little lag
    rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
    ring.style.transform = `translate(${rx}px,${ry}px)`;

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
