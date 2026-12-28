{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = v => v * v * (3 - 2 * v);

/* ---------- opening lines, word by word ---------- */
$$('[data-split]').forEach(el => {
  const words = el.textContent.split(' '), base = +el.dataset.split;
  el.setAttribute('aria-label', el.textContent); el.setAttribute('role', el.tagName === 'H1' ? 'heading' : 'text');
  el.replaceChildren(...words.flatMap((w, i) => { const s = document.createElement('span'); s.className = 'w'; s.ariaHidden = 'true'; s.textContent = w; s.style.animationDelay = base + i * .07 + 's'; return [s, ' ']; }));
});
// the headline must show even if the browser never plays its animation
setTimeout(() => document.documentElement.classList.add('told'), 3200);

/* ---------- the stage ---------- */
const F = window.FIELD, N = F.n, stage = $('.stage'), pin = $('.pin'), scene = $('#scene'), field = $('#field');
const beats = $$('.beat'), K = beats.length, veil = $('.veil'), dawn = $('.dawn'), marks = Object.fromEntries($$('.marks>div').map(d => [d.dataset.k, d]));
let W, H, phone, step, box, wide, states = [], S = {};
const rnd = new Float32Array(N); { let s = 7; for (let i = 0; i < N; i++) rnd[i] = (s = (s * 16807) % 2147483647) / 2147483647; }

const gl = field.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false});
let U = {}, bufs = [], pair = -1;
function initGL(){
  U = {}; bufs = []; pair = -1;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, `attribute vec4 a,b;attribute vec4 ca,cb;attribute float r;uniform float t,time,dpr,tw;uniform vec2 res;varying vec4 c;varying float soft;
  void main(){float k=clamp(t*1.5-r*.5,0.,1.);k=k*k*(3.-2.*k);vec2 p=mix(a.xy,b.xy,k);float g=r*40.;p+=vec2(sin(g),cos(g*1.7))*sin(3.14159*k)*(18.+46.*r);
  gl_Position=vec4(p/res*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);c=mix(ca,cb,k);c.a*=1.-tw*.55*pow(.5+.5*sin(time*(.4+r*1.6)+r*99.),6.);soft=mix(a.w,b.w,k);gl_PointSize=max(mix(a.z,b.z,k),1.)*dpr;}`));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision mediump float;varying vec4 c;varying float soft;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);float m=mix(1.-smoothstep(.72,1.,d),1.,soft);float al=c.a*m;gl_FragColor=vec4(c.rgb*al,al);}`));
  gl.linkProgram(pr); gl.useProgram(pr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  for (const u of ['t', 'time', 'dpr', 'tw', 'res']) U[u] = gl.getUniformLocation(pr, u);
  U.a = ['a', 'b', 'ca', 'cb', 'r'].map(n => gl.getAttribLocation(pr, n));
  const rb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferData(gl.ARRAY_BUFFER, rnd, gl.STATIC_DRAW); gl.enableVertexAttribArray(U.a[4]); gl.vertexAttribPointer(U.a[4], 1, gl.FLOAT, false, 0, 0);
}
if (gl) initGL();

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const C = {sun: hex('#FF8A5B'), peach: hex('#FFC59E'), sky: hex('#8FA6D8'), text: hex('#F3EEE6'), dim: hex('#46507F'), ink: hex('#10152A')};
const RAMP = ['#39436E', '#74476C', '#B4586A', '#F07A5C', '#FFC59E'].map(hex);
const ramp = v => { v = clamp(v) * 4; const i = Math.min(3, v | 0), k = v - i; return RAMP[i].map((c, j) => c + (RAMP[i + 1][j] - c) * k); };

function layout(){
  if (!pin.clientWidth || !pin.clientHeight) return;
  W = pin.clientWidth; H = pin.clientHeight; phone = W < 861; step = (stage.offsetHeight - H) / (K - 1);
  const dpr = Math.min(devicePixelRatio || 1, 2);
  for (const c of [scene, field]){ c.width = W * dpr; c.height = H * dpr; }
  // skyline: the whole width on a desktop, bridge to World Trade Center on a phone
  S.k = Math.max(W / (2 * F.half), Math.min(H * .62, 560)); S.x = W / 2 - (S.k * 2 * F.half > W * 1.05 ? -.13 : 0) * S.k; S.y = H - Math.max(46, H * .085);
  const X = u => S.x + u * S.k, Y = v => S.y - v * S.k;
  // map box and wide box
  const side = phone ? Math.min(W - 32, H * .44) : Math.min(W * .5, H - 190);
  box = {s: side, x: phone ? (W - side) / 2 : Math.min(W * .71, W / 2 + 330) - side / 2, y: phone ? 68 : (H - side) / 2 + 4};
  const ww = phone ? W - 8 : Math.min(W * .53, 980); wide = {w: ww, x: phone ? 4 : W - ww - Math.max(56, W * .03), y: phone ? H * .19 : (H - ww * F.worldH) / 2};

  const make = f => { const p = new Float32Array(N * 4), c = new Float32Array(N * 4);
    for (let i = 0; i < N; i++){ const [x, y, s, soft, col, al] = f(i); p.set([x, y, s, soft], i * 4); c.set([...col, al], i * 4); } return {p, c}; };
  const bx = v => box.x + v / 1000 * box.s, by = v => box.y + v / 1000 * box.s, u = box.s / 640;
  // windows behind the bridge's towers stay dark
  const tw = F.bridge.towers.map(t => { const us = t.body.map(p => p[0]), vs = t.body.map(p => p[1]); return [Math.min(...us), Math.max(...us), Math.max(...vs)]; });
  const hid = (a, b) => tw.some(([l, r, h]) => a > l - .002 && a < r + .002 && b < h);
  const sky = morning => i => { const a = F.sky[i * 3] / 1000, b = F.sky[i * 3 + 1] / 1000, l = F.sky[i * 3 + 2];
    return [X(a), Y(b), l ? 2.6 : clamp(S.k / 560, 1.3, 2.2), l ? 0 : 1, l ? C.text : rnd[i] > .8 ? C.sun : C.peach, !l && hid(a, b) ? 0 : morning ? (rnd[i] > .7 ? .75 : .12) : l ? 1 : .42 + rnd[i] * .5]; };
  const city = kind => i => { const x = bx(F.city[i * 3]), y = by(F.city[i * 3 + 1]), s = F.city[i * 3 + 2];
    if (s < 0) return [x, y, 2.4, 0, C.dim, kind ? .55 : .95];
    if (kind === 0) return [x, y, 2.4, 0, C.dim, .95];
    if (kind === 1) return [x, y, 3.6, 0, C.peach, .95];
    if (kind === 2) return [x, y, F.walk * box.s * 2, 0, C.sun, .3];
    return [x, y, Math.max(1.6, Math.sqrt(s) * .78 * u), 0, s > 100 ? C.peach : C.sun, .85]; };
  const tulsa = i => [bx(F.tulsa[i * 3]), by(F.tulsa[i * 3 + 1]), 6.4 * u + 1, 0, ramp((F.tulsa[i * 3 + 2] - 6) / 42), .95];
  const world = i => { const l = F.world[i * 3 + 2]; return [wide.x + F.world[i * 3] / 1000 * wide.w, wide.y + F.world[i * 3 + 1] / 1000 * wide.w, l ? (phone ? 2.4 : 3.4) : (phone ? 1.8 : 2.8), 0, l ? C.sun : C.dim, l ? 1 : .9]; };
  // one mark each: 500 transactions, 150 requisitions, 50 events
  const cell = box.s / 34, lx = box.x + (box.s - cell * 25) / 2, rows = [[500, 1.6, C.sky], [150, 23.7, C.sun], [50, 32, C.text]];
  const order = [...rnd.keys()].sort((a, b) => rnd[a] - rnd[b]), slot = new Int32Array(N); order.forEach((id, j) => slot[id] = j);
  const ledger = i => { let j = slot[i]; for (const [n, top, col] of rows){ if (j < n) return [lx + (j % 25 + .5) * cell, box.y + (top + (j / 25 | 0) + .5) * cell, cell * .74, 1, col, 1]; j -= n; }
    const q = slot[i] % 700, z = q < 500 ? [0, q] : q < 650 ? [1, q - 500] : [2, q - 650]; return [lx + (z[1] % 25 + .5) * cell, box.y + (rows[z[0]][1] + (z[1] / 25 | 0) + .5) * cell, 1, 1, C.dim, 0]; };
  states = [sky(0), city(0), city(1), city(2), city(3), tulsa, world, ledger, sky(1)].map(make);

  // words that belong to the pictures
  const put = (el, x, y, w) => { el.style.left = x + 'px'; el.style.top = y + 'px'; if (w) el.style.width = w + 'px'; };
  for (const k of ['sites', 'walk', 'seats', 'tulsa']) $$('span', marks[k]).filter(s => !s.className).forEach(s => put(s, phone ? 20 : box.x, box.y + box.s + (phone ? 2 : 14), phone ? W - 40 : box.s));
  $$('.place', marks.world).forEach(s => { const p = F.places[s.textContent]; put(s, clamp(wide.x + p[0] * wide.w, 40, W - 36), wide.y + p[1] * wide.w); });
  $$('span', marks.ledger).forEach((s, i) => put(s, lx, box.y + (rows[i][1] - 1.5) * cell - (phone ? 5 : 2)));

  // silhouettes, bridge and river
  const g = scene.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const glow = g.createRadialGradient(X(.22), S.y, 0, X(.22), S.y, S.k * .75); glow.addColorStop(0, 'rgba(255,214,160,.75)'); glow.addColorStop(1, 'rgba(255,170,110,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, S.y);
  [[2, '#4E3858'], [1, '#2E2B4C'], [0, '#1B2040']].forEach(([l, col]) => { const o = F.layers[l]; g.fillStyle = col; g.beginPath(); g.moveTo(-9, S.y);
    o.forEach(([a, v], i) => { const e = o[i + 1] ? o[i + 1][0] : F.half + .4; g.lineTo(i ? X(a) : -9, Y(v)); g.lineTo(X(e), Y(v)); }); g.lineTo(W + 9, S.y); g.fill(); });
  const sp = F.bridge.spire; g.fillStyle = '#4E3858'; g.beginPath(); g.moveTo(X(sp[0]) - 2.5, Y(sp[1]) + 2); g.lineTo(X(sp[0]), Y(sp[2])); g.lineTo(X(sp[0]) + 2.5, Y(sp[1]) + 2); g.fill();
  const river = g.createLinearGradient(0, S.y, 0, H); river.addColorStop(0, '#8A4A50'); river.addColorStop(.35, '#3A2B4B'); river.addColorStop(1, '#10152A'); g.fillStyle = river; g.fillRect(0, S.y, W, H - S.y);
  for (let i = 0; i < N; i += 5){ g.fillStyle = `rgba(255,197,158,${.05 + rnd[i] * .2})`; const y = S.y + 2 + rnd[(i * 7) % N] * (H - S.y) * .85; g.fillRect(X(F.sky[i * 3] / 1000) - 5, y, 6 + rnd[i] * 16, 1.2); }
  const B = F.bridge, path = l => { g.beginPath(); l.forEach(([a, v], i) => i ? g.lineTo(X(a), Y(v)) : g.moveTo(X(a), Y(v))); };
  g.strokeStyle = g.fillStyle = '#0A0D1C'; g.lineWidth = 1; g.globalAlpha = .75; B.hang.forEach(([a, l, h]) => { g.beginPath(); g.moveTo(X(a), Y(l)); g.lineTo(X(a), Y(h)); g.stroke(); }); g.globalAlpha = 1;
  g.lineWidth = Math.max(2, S.k * .003); path(B.cable); g.stroke(); g.lineWidth = Math.max(3.5, S.k * .009); path(B.deck); g.stroke();
  B.towers.forEach(t => { path(t.body); t.arches.forEach(a => { a.forEach(([u_, v], i) => i ? g.lineTo(X(u_), Y(v)) : g.moveTo(X(u_), Y(v))); g.closePath(); }); g.fill('evenodd'); });
  $$('.anchor').forEach(a => a.style.top = a.dataset.i * step + 2 + 'px');
  pair = -1; shown = -1;
}

function upload(i){
  bufs.forEach(b => gl.deleteBuffer(b)); const A = states[i], B = states[Math.min(i + 1, K - 1)];
  bufs = [A.p, B.p, A.c, B.c].map((d, j) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(U.a[j]); gl.vertexAttribPointer(U.a[j], 4, gl.FLOAT, false, 0, 0); return b; });
  pair = i;
}
let idle = true, last = 0, pos = null, shown = -1, raf = 0, near = true;
const rail = $$('.rail a'), keys = [, , 'sites', 'walk', 'seats', 'tulsa', 'world', 'ledger'];
function frame(now){
  raf = 0;
  if (!(step > 0) || !states.length) return;
  const target = clamp((scrollY - stage.offsetTop) / step, 0, K - 1);
  pos = !Number.isFinite(pos) || still || Math.abs(target - pos) > 2.5 ? target : pos + (target - pos) * (1 - Math.exp(-Math.max(now - last, 1) / 96)); last = now; if (Math.abs(target - pos) < .0005) pos = target;
  const p = still ? Math.round(pos) : pos, i = Math.min(K - 2, p | 0), t = clamp((p - i - .16) / .68);
  if (p !== shown){ shown = p;
    beats.forEach((b, j) => { const d = p - j, o = smooth(clamp(1 - (Math.abs(d) - .2) / .2)); b.style.opacity = o; b.style.transform = `translateY(${(-d * 70).toFixed(1)}px)`; b.style.pointerEvents = j === 0 && o > .5 ? 'auto' : ''; b.classList.toggle('off', o === 0); });
    const away = smooth(clamp((p - .12) / .55)), back = smooth(clamp((p - K + 1.8) / .7));
    veil.style.opacity = away * (1 - back); dawn.style.opacity = back; scene.style.opacity = Math.max(1 - away, back); scene.style.transform = `translateY(${(away * (1 - back) * 60).toFixed(1)}px)`;
    keys.forEach((k, j) => marks[k].style.opacity = smooth(clamp(1 - (Math.abs(p - j) - .16) / .16)));
    const cur = Math.round(p); rail.forEach((a, j) => j === cur ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')); pin.dataset.beat = cur;
  }
  if (gl && !gl.isContextLost()){ if (pair !== i) upload(i); const dpr = field.width / W;
    gl.viewport(0, 0, field.width, field.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(U.t, t); gl.uniform1f(U.time, still ? 0 : now / 1000); gl.uniform1f(U.dpr, dpr); gl.uniform2f(U.res, W, H); gl.uniform1f(U.tw, still ? 0 : clamp(1 - p)); gl.drawArrays(gl.POINTS, 0, N); }
  if (near && !document.hidden && !still && (pos !== target || p < 1)) wake(); else idle = true;
}
const wake = () => { if (raf) return; if (idle) last = performance.now() - 16; idle = false; raf = requestAnimationFrame(frame); };
new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); }).observe(stage);
addEventListener('scroll', () => { if (near) wake(); $('.nav').classList.toggle('solid', scrollY > (stage.offsetHeight - H - 40)); }, {passive: true});
document.addEventListener('visibilitychange', wake);
let lw = 0, lh = 0;
new ResizeObserver(() => { if (pin.clientWidth === lw && pin.clientHeight === lh) return; lw = pin.clientWidth; lh = pin.clientHeight; layout(); wake(); }).observe(pin);
layout(); lw = pin.clientWidth; lh = pin.clientHeight; frame(performance.now());
field.addEventListener('webglcontextlost', e => e.preventDefault());
field.addEventListener('webglcontextrestored', () => { initGL(); wake(); });
let tabbed = 0; addEventListener('keydown', e => { if (e.key === 'Tab') tabbed = performance.now(); });
$('.beat a').closest('.beat').addEventListener('focusin', () => { if (performance.now() - tabbed < 200 && scrollY > step * .4) scrollTo({top: 0}); });

/* ---------- writing: list and stack stay in step ---------- */
const posters = $$('.poster'), lis = $$('.pubs li'), n = posters.length; let at = 0;
function show(k){ at = (k + n) % n;
  posters.forEach((c, i) => { const d = (i - at + n) % n; c.style.zIndex = n - d; c.style.transform = `translateY(${-d * 24}px) scale(${1 - d * .065})`; c.style.filter = d ? `brightness(${1 - d * .16})` : ''; c.style.opacity = 1; });
  lis.forEach((l, i) => { l.classList.toggle('on', i === at); $('button', l).setAttribute('aria-expanded', i === at); }); $('.flip span').textContent = `${at + 1} of ${n}`; }
function toss(dir, dx = 0){ const c = posters[at]; if (still) return show(at + dir);
  c.style.transform = `translate(${(dx < 0 ? -1 : 1) * 115}%,8%) rotate(${dx < 0 ? -12 : 12}deg)`; c.style.opacity = 0; setTimeout(() => show(at + dir), 260); }
lis.forEach((l, i) => $('button', l).onclick = () => show(i));
$('#pv').onclick = () => show(at - 1); $('#nx').onclick = () => toss(1);
posters.forEach(c => { let x0 = null, dx = 0;
  c.addEventListener('pointerdown', e => { if (posters[at] !== c) return; x0 = e.clientX; dx = 0; c.setPointerCapture(e.pointerId); c.style.transition = 'none'; });
  c.addEventListener('pointermove', e => { if (x0 === null) return; dx = e.clientX - x0; c.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; });
  const end = () => { if (x0 === null) return; x0 = null; c.style.transition = ''; Math.abs(dx) > 70 ? toss(1, dx) : Math.abs(dx) < 5 ? toss(1) : show(at); };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', () => { x0 = null; c.style.transition = ''; show(at); }); });
show(0);

/* ---------- case studies: every one has its own link ---------- */
const ds = $$('dialog'); let mine = false;
const morph = (from, to, fn) => { if (!document.startViewTransition || still || !from) return fn();
  from.style.viewTransitionName = 'shot'; const v = document.startViewTransition(() => { from.style.viewTransitionName = ''; fn(); if (to) to.style.viewTransitionName = 'shot'; }); v.finished.finally(() => { if (to) to.style.viewTransitionName = ''; }); };
const onScreen = el => { if (!el) return null; const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? el : null; };
function route(){ const id = decodeURIComponent(location.hash.slice(1)), d = ds.find(d => d.id === id), o = ds.find(d => d.open), img = x => $(`.card[href="#${x.id}"] img`);
  if (d === o) return;
  const go = () => { o?.close(); if (d){ d.showModal(); d.scrollTop = 0; } document.documentElement.style.overflow = d ? 'hidden' : ''; };
  if (d && !o) morph(onScreen(img(d)), $('.cover', d), go); else go(); }
const shut = () => { const o = ds.find(d => d.open); if (!o) return; const y = scrollY; if (mine){ mine = false; history.back(); } else { history.replaceState(null, '', location.pathname + location.search); route(); scrollTo({top: y, behavior: 'instant'}); } };
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'), id = a?.hash.slice(1); if (a && ds.some(d => d.id === id)){ e.preventDefault(); const open = ds.some(d => d.open);
  open ? history.replaceState(null, '', '#' + id) : (history.pushState(null, '', '#' + id), mine = true); route(); } });
ds.forEach(d => { d.addEventListener('click', e => { if (e.target === d || e.target.closest('.bar button')) shut(); }); d.addEventListener('cancel', e => { e.preventDefault(); shut(); });
  d.addEventListener('keydown', e => { const k = {ArrowLeft: 0, ArrowRight: 1}[e.key]; if (k !== undefined) $$('.next a', d)[k].click(); }); });
addEventListener('popstate', () => { mine = false; route(); }); route();

/* ---------- small things ---------- */
$('.copy').onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText('cak10000@nyu.edu'); b.textContent = 'Copied'; } catch { b.textContent = 'Select the address to copy'; } setTimeout(() => b.textContent = 'Copy address', 1800); };
const rv = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ e.target.classList.add('seen'); rv.unobserve(e.target); } }), {threshold: .08}); $$('.rv').forEach(el => rv.observe(el));
const sec = new IntersectionObserver(es => es.forEach(e => { const l = $(`.links a[href="#${e.target.id}"]`); if (l) e.isIntersecting ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current'); }), {rootMargin: '-45% 0px -50% 0px'}); $$('section[id],footer[id]').forEach(s => sec.observe(s));
window.READY = true;
}
