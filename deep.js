// Deep future view: both Voyagers coasting in straight lines among the nearest stars.
// Units are light-years in the ecliptic J2000 frame, time is years from now.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const root = document.getElementById('deep');
const AU_LY = 1 / 63241.077;
const TMAX = 300000;
const COL = {V1: 0xffb347, V2: 0x5fd3ff};
const NAME = {V1: 'Voyager 1', V2: 'Voyager 2'};
const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); kids.forEach(k => e.append(k)); return e; };
const fmtYr = t => Math.round(t).toLocaleString('en-US');

export async function openDeep() {
  root.classList.add('open');
  if (root._ready) { root._resume(); return; }
  root.textContent = 'Loading…';
  let stars, data;
  try {
    [stars, data] = await Promise.all([fetch('stars.json').then(r => r.json()), fetch('data.json').then(r => r.json())]);
  } catch (e) {
    root.textContent = 'Could not load star data. Open the page over http(s), not from disk.';
    return;
  }
  root.textContent = '';
  init(stars, data);
}

function init(stars, data) {
  // ---- state of the probes now, and star positions at the same moment
  const nowMs = Date.parse(data.V1.now.date + 'T00:00:00Z');
  const yrs2016 = (nowMs - Date.UTC(2016, 0, 1)) / 3.15576e10;      // Gaia epoch to today
  const startYear = 2000 + (nowMs - Date.UTC(2000, 0, 1)) / 3.15576e10;
  const probe = {};
  for (const k of ['V1', 'V2']) {
    const n = data[k].now;
    probe[k] = {p: new THREE.Vector3(n.x, n.y, n.z).multiplyScalar(AU_LY),
                v: new THREE.Vector3(n.vx, n.vy, n.vz).multiplyScalar(365.25 * AU_LY)};
    probe[k].kms = Math.hypot(n.vx, n.vy, n.vz) * 149597870.7 / 86400;
  }
  const S = stars.map(s => ({...s, p0: new THREE.Vector3(...s.p).addScaledVector(new THREE.Vector3(...s.v), yrs2016), vv: new THREE.Vector3(...s.v)}));
  const starAt = (s, t, out = new THREE.Vector3()) => out.copy(s.p0).addScaledVector(s.vv, t);
  const probeAt = (k, t, out = new THREE.Vector3()) => out.copy(probe[k].p).addScaledVector(probe[k].v, t);

  // closest approach (straight-line motion, analytic), forward in time up to TMAX
  const approach = {V1: [], V2: []};
  for (const k of ['V1', 'V2']) {
    for (const s of S) {
      const r0 = s.p0.clone().sub(probe[k].p), w = s.vv.clone().sub(probe[k].v);
      const t = -r0.dot(w) / w.lengthSq();
      if (t < 0 || t > TMAX) continue;
      approach[k].push({s, t, d: r0.addScaledVector(w, t).length()});
    }
    approach[k].sort((a, b) => a.d - b.d);
  }
  const target = {V1: S.find(s => s.name === 'Gliese 445'), V2: S.find(s => s.name === 'Ross 248')};
  const targetCA = k => approach[k].find(a => a.s === target[k]);

  // ---- DOM
  const canvas = el('canvas'), labels = el('div', {className: 'dlabels'});
  const slider = el('input', {type: 'range', min: 0, max: TMAX, step: 100, value: 0});
  const when = el('div', {className: 'dwhen'});
  const playBtn = el('button', {textContent: '▶ Play'});
  const speedSel = el('select');
  for (const [txt, v] of [['500 years/s', 500], ['2,000 years/s', 2000], ['10,000 years/s', 10000]]) speedSel.append(el('option', {textContent: txt, value: v}));
  speedSel.value = 2000;
  const info = el('div', {className: 'panel', id: 'dinfo'});
  const head = el('div', {className: 'panel', id: 'dtop'}, [
    el('h1', {textContent: 'Voyager 1 and 2 among the nearest stars'}),
    el('div', {className: 'sub', textContent: 'Both probes coast in straight lines. Stars drift on their own paths (Gaia DR3 and Hipparcos). Units: light-years from the Sun. Drag to rotate, scroll to zoom, click a star or probe.'}),
  ]);
  const btns = el('div', {className: 'btns'});
  const mk = (txt, f) => { const b = el('button', {textContent: txt}); b.onclick = f; btns.append(b); return b; };
  mk('Back to solar system', () => { pause(); root.classList.remove('open'); });
  const feat = el('div', {className: 'btns'});
  head.append(btns, feat);
  const bar = el('div', {className: 'panel', id: 'dbar'}, [playBtn, speedSel, when, slider, el('button', {textContent: 'Today', onclick: () => setT(0)})]);
  root.append(canvas, labels, head, info, bar);

  // ---- three.js scene
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 5000);
  camera.up.set(0, 0, 1);                                        // ecliptic north is up
  camera.position.set(-14, -22, 14);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxDistance = 600;

  const glow = (c1, c2) => { const cv = el('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, c1); g.addColorStop(.25, c1); g.addColorStop(.5, c2); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); };
  const sprite = (tex, px) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, depthWrite: false, transparent: true, sizeAttenuation: false})); s.userData.px = px; return s; };
  const setPx = (s) => { s.scale.setScalar(s.userData.px / renderer.domElement.clientHeight); };

  const sun = sprite(glow('#fff6d0', 'rgba(255,180,0,.5)'), 30); scene.add(sun);
  const starTex = glow('#ffffff', 'rgba(170,190,255,.45)');
  const sprites = [], items = [];                                  // items: {key,label,getPos}
  const addLabel = (text, getPos, color, key, cls) => {
    const d = el('div', {className: 'dl ' + (cls || ''), textContent: text}); d.style.color = color; d.onclick = () => show(key); labels.append(d);
    items.push({d, getPos}); return d;
  };
  addLabel('Sun', () => new THREE.Vector3(), '#ffe08a', 'sun');
  for (const s of S) {
    const sp = sprite(starTex, s === target.V1 || s === target.V2 ? 13 : 9); scene.add(sp); sprites.push([sp, s]);
    s.sprite = sp; s.pos = new THREE.Vector3();
    const col = s === target.V1 ? '#ffd9a0' : s === target.V2 ? '#b7ecff' : '#c9d3ee';
    addLabel(s.name, () => s.pos, col, s);
  }
  // distance rings in the ecliptic plane
  for (const r of [2, 4, 6, 8, 10, 12, 16]) {
    const pts = []; for (let i = 0; i <= 128; i++) { const a = i / 128 * Math.PI * 2; pts.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), 0)); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color: 0x6c7799, transparent: true, opacity: .22})));
    const ang = 2.6; addLabel(r + ' ly', () => new THREE.Vector3(r * Math.cos(ang), r * Math.sin(ang), 0), '#6c7799', {title: r + ' light-years', body: 'A ring ' + r + ' light-years from the Sun in the ecliptic plane. 1 light-year is 63,241 AU, the distance light travels in a year. Voyager 1 covers about 3.6 AU per year, so it needs roughly 17,700 years for one light-year.'}, 'small');
  }
  // direction of the galactic centre (ecliptic lon 266.85, lat -5.54), drawn at the edge of the view
  const gc = new THREE.Vector3(-0.05470, -0.99383, -0.09647).multiplyScalar(15);
  addLabel('→ Galactic Centre', () => gc, '#ff9ecb', {title: 'Galactic Centre: Sagittarius A*', body: "Sagittarius A* (Sgr A*) is the supermassive black hole at the centre of the Milky Way, in the constellation Sagittarius. Its mass is about 4.3 million Suns and it lies about 26,000 light-years from us. Stars orbiting it have been tracked since 1992, and the Event Horizon Telescope imaged the glowing gas around it in 2022. The arrow shows only its direction: it is far too distant to draw to scale. Voyager 1 is heading about 41 degrees away from it and Voyager 2 about 48 degrees away, so neither is going toward the core. The probes travel with the Sun, which circles the galactic centre once in roughly 230 million years."}, 'small');
  // probe paths, markers and links to their target stars
  const P = {};
  for (const k of ['V1', 'V2']) {
    const full = new THREE.Line(new THREE.BufferGeometry().setFromPoints([probe[k].p, probeAt(k, TMAX)]), new THREE.LineDashedMaterial({color: COL[k], transparent: true, opacity: .35, dashSize: .4, gapSize: .3}));
    full.computeLineDistances(); scene.add(full);
    const done = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({color: COL[k]})); scene.add(done);
    const dot = sprite(glow('#ffffff', 'rgba(' + (k === 'V1' ? '255,179,71' : '95,211,255') + ',.6)'), 16); scene.add(dot);
    const link = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({color: COL[k], transparent: true, opacity: .8, dashSize: .15, gapSize: .1})); scene.add(link);
    P[k] = {done, dot, link, pos: new THREE.Vector3()};
    addLabel(NAME[k], () => P[k].pos, '#' + COL[k].toString(16), k);
    P[k].dist = addLabel('', () => P[k].pos.clone().lerp(target[k].pos, .5), '#' + COL[k].toString(16), k, 'small');
  }

  // ---- time
  let T = 0, playing = false, last = 0, running = true;
  const gt = () => T;
  function setT(t) { T = Math.min(Math.max(t, 0), TMAX); slider.value = T; update(); }
  function update() {
    when.textContent = (T === 0 ? 'Today' : '+' + fmtYr(T) + ' years') + ' · year ' + fmtYr(startYear + T);
    for (const s of S) { starAt(s, T, s.pos); s.sprite.position.copy(s.pos); }
    for (const k of ['V1', 'V2']) {
      probeAt(k, T, P[k].pos); P[k].dot.position.copy(P[k].pos);
      P[k].done.geometry.setFromPoints([probe[k].p, P[k].pos]);
      P[k].link.geometry.setFromPoints([P[k].pos, target[k].pos]); P[k].link.computeLineDistances();
      const d = P[k].pos.distanceTo(target[k].pos);
      P[k].dist.textContent = d.toFixed(2) + ' ly to ' + target[k].name;
    }
    if (current) show(current, true);
  }
  slider.oninput = () => setT(+slider.value);
  function pause() { playing = false; playBtn.textContent = '▶ Play'; }
  playBtn.onclick = () => { playing = !playing; playBtn.textContent = playing ? '❚❚ Pause' : '▶ Play'; if (playing && T >= TMAX) T = 0; last = performance.now(); };

  // ---- info panel
  let current = null;
  function row(a, b) { return el('div', {className: 'drow'}, [el('span', {textContent: a}), el('span', {textContent: b})]); }
  function show(key, refresh) {
    current = key; info.textContent = ''; info.style.display = 'block';
    const h = el('h3'); const p = el('p');
    if (key === 'sun') { h.textContent = 'Sun'; p.textContent = 'The origin of this view. Voyager 1 is now about 172 AU away, which is only 0.003 light-years, so on this scale both probes begin right at the Sun.'; info.append(h, p); return; }
    if (key === 'V1' || key === 'V2') {
      h.textContent = NAME[key]; info.append(h);
      const d = P[key].pos.length();
      info.append(row('Distance from Sun', d.toFixed(d < 1 ? 4 : 2) + ' ly (' + Math.round(d / AU_LY).toLocaleString('en-US') + ' AU)'), row('Speed', probe[key].kms.toFixed(1) + ' km/s (constant)'));
      info.append(el('p', {textContent: 'Closest approaches to the stars on this map, assuming a straight coast at constant speed:'}));
      for (const a of approach[key].slice(0, 5)) {
        const b = el('button', {textContent: a.s.name + ': ' + a.d.toFixed(2) + ' ly, +' + fmtYr(Math.round(a.t / 100) * 100) + ' yr'});
        b.style.cssText = 'display:block;margin:3px 0;width:100%;text-align:left'; b.onclick = () => goApproach(key, a); info.append(b);
      }
      info.append(el('p', {className: 'dnote', textContent: 'Neither probe is aimed at a star. These are simply the closest passes, still thousands of times farther than the Sun to Earth distance. Long before then the instruments will have switched off, and the probes will be silent.'}));
      return;
    }
    if (key && key.title) { h.textContent = key.title; p.textContent = key.body; info.append(h, p); return; }
    const s = key; h.textContent = s.name; info.append(h, el('p', {textContent: s.kind[0].toUpperCase() + s.kind.slice(1) + '.'}));
    info.append(row('Distance from Sun now', s.dist_ly.toFixed(2) + ' ly'), row('Distance at this time', s.pos.length().toFixed(2) + ' ly'), row('Speed vs Sun', s.speed_kms + ' km/s'));
    for (const k of ['V1', 'V2']) { const a = approach[k].find(x => x.s === s); info.append(row(NAME[k] + ' closest pass', a ? a.d.toFixed(2) + ' ly, +' + fmtYr(Math.round(a.t / 100) * 100) + ' yr' : 'never (moving apart)')); }
    info.append(el('p', {className: 'dnote', textContent: 'Position and motion: ' + s.src + '. Radial velocity: ' + s.rv_src + '.'}));
    if (s === target.V1 || s === target.V2) info.append(el('p', {textContent: 'NASA lists this as the star ' + (s === target.V1 ? 'Voyager 1' : 'Voyager 2') + ' will pass nearest, in about 40,000 years.'}));
  }
  info.style.display = 'none';
  function goApproach(k, a) {
    pause(); setT(Math.round(a.t / 100) * 100);
    const mid = P[k].pos.clone().lerp(a.s.pos, .5);
    const dir = camera.position.clone().sub(controls.target).normalize();
    controls.target.copy(mid); camera.position.copy(mid).addScaledVector(dir, Math.max(a.d * 3, 3));
    show(a.s);
  }
  for (const k of ['V1', 'V2']) {
    const b = el('button', {textContent: NAME[k] + ' → ' + target[k].name + ' (+' + fmtYr(Math.round(targetCA(k).t / 1000) * 1000) + ' yr)'});
    b.onclick = () => goApproach(k, targetCA(k)); feat.append(b);
  }

  // ---- picking, resize, loop
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; down = null;
    const r = canvas.getBoundingClientRect(); let best = null, bd = 18;
    const cands = [['sun', new THREE.Vector3()], ['V1', P.V1.pos], ['V2', P.V2.pos], ...S.map(s => [s, s.pos])];
    for (const [key, pos] of cands) { const v = pos.clone().project(camera); if (v.z > 1) continue;
      const d = Math.hypot((v.x + 1) / 2 * r.width + r.left - e.clientX, (1 - v.y) / 2 * r.height + r.top - e.clientY); if (d < bd) { bd = d; best = key; } }
    if (best) show(best); else { current = null; info.style.display = 'none'; }
  });
  function resize() { const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize);
  const v3 = new THREE.Vector3();
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame);
    if (playing) { const dt = (now - last) / 1000; last = now; setT(T + dt * +speedSel.value); if (T >= TMAX) pause(); }
    resize(); controls.update();
    setPx(sun); for (const [sp] of sprites) setPx(sp); for (const k of ['V1', 'V2']) setPx(P[k].dot);
    const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
    for (const it of items) { v3.copy(it.getPos()).project(camera); const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
      it.d.style.display = vis ? '' : 'none'; if (vis) it.d.style.transform = `translate(${(v3.x + 1) / 2 * w + 8}px,${(1 - v3.y) / 2 * h}px) translateY(-50%)`; }
    renderer.render(scene, camera);
  }
  root._resume = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
  root._pause = () => { running = false; };
  root._ready = true;
  update(); requestAnimationFrame(frame);
  // stop rendering while hidden
  new MutationObserver(() => { if (!root.classList.contains('open')) { running = false; pause(); } }).observe(root, {attributes: true, attributeFilter: ['class']});
  window.__deepReady = {approach: Object.fromEntries(['V1', 'V2'].map(k => [k, approach[k].slice(0, 3).map(a => [a.s.name, +a.d.toFixed(2), Math.round(a.t)])]))};
}
