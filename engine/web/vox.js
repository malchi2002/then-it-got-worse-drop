// "What if" voxel style: blocky characters, Day-N countdown overlay, phone pop-ups
import * as L from './lib.js';
const { THREE, V, mat, mesh, clamp, ease, easeOut, lerp, rng, canvasTex, ctx, W, H, strokeText } = L;
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
// ---------- style switch: {round, toon} ----------
export let STY = {};
export function setStyle(s) { STY = s || {}; }
// box() that turns into a soft rounded block when STY.round is on (radius = share of the smallest side)
function box(w, h, d, c, o, rk = 0.42) {
  const m = (c && c.isMaterial) ? c : mat(c, o);
  if (!STY.round) return L.box(w, h, d, m);
  const r = Math.min(w, h, d) * rk; return mesh(new RoundedBoxGeometry(w, h, d, 4, r), m);
}
// cel shading: 3-step toon ramp + ink outlines (per-axis scaled back-face hull)
let RAMP;
function ramp() { if (RAMP) return RAMP; const d = new Uint8Array([105, 105, 105, 255, 200, 200, 200, 255, 255, 255, 255, 255]); RAMP = new THREE.DataTexture(d, 3, 1); RAMP.minFilter = RAMP.magFilter = THREE.NearestFilter; RAMP.needsUpdate = true; return RAMP; }
const TOON = new Map(); const INK = new THREE.MeshBasicMaterial({ color: 0x1a1020, side: THREE.BackSide });
function toonMat(m) {
  if (!m || m.isMeshToonMaterial || m.isMeshBasicMaterial || !(m.isMeshStandardMaterial)) return m;
  let t = TOON.get(m); if (t) return t;
  t = new THREE.MeshToonMaterial({ color: m.color, map: m.map, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, emissiveMap: m.emissiveMap, transparent: m.transparent, opacity: m.opacity, side: m.side, gradientMap: ramp(), toneMapped: false }); t.color = m.color.clone().multiplyScalar(0.82);
  TOON.set(m, t); return t;
}
export function toonify(root) {
  if (!STY.toon) return;
  const add = [];
  root.traverse(o => {
    if (!o.isMesh || o.userData.ink) return;
    o.material = Array.isArray(o.material) ? o.material.map(toonMat) : toonMat(o.material);
    if (o.userData.inked || !o.castShadow || o.geometry.type.startsWith('Plane')) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material]; if (mats.some(m => m.transparent)) return;
    o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, sz = bb.getSize(new THREE.Vector3());
    if (Math.max(sz.x, sz.y, sz.z) > 3) return; o.userData.inked = 1;
    add.push([o, sz]);
  });
  const w = STY.ink ?? 0.022;
  for (const [o, sz] of add) { const h = new THREE.Mesh(o.geometry, INK); h.userData.ink = 1; h.scale.set((sz.x + 2 * w) / Math.max(sz.x, 1e-3), (sz.y + 2 * w) / Math.max(sz.y, 1e-3), (sz.z + 2 * w) / Math.max(sz.z, 1e-3)); h.castShadow = false; h.receiveShadow = false; o.add(h); }
}

// ---------- pixel face ----------
const FACES = {
  neutral: { brow: 0, mouth: 'line', eye: 'open' },
  smile: { brow: 0, mouth: 'smile', eye: 'open' },
  grin: { brow: -1, mouth: 'grin', eye: 'open' },
  shock: { brow: -2, mouth: 'o', eye: 'wide' },
  sad: { brow: 2, mouth: 'frown', eye: 'open' },
  mad: { brow: 3, mouth: 'frown', eye: 'squint' },
  smug: { brow: 1, mouth: 'smirk', eye: 'half' },
  sleep: { brow: 0, mouth: 'line', eye: 'closed' },
  cry: { brow: 2, mouth: 'frown', eye: 'closed', tears: 1 },
  sob: { brow: 2, mouth: 'o', eye: 'closed', tears: 1 },
  joy: { brow: -1, mouth: 'grin', eye: 'happy' },
  love: { brow: -1, mouth: 'smile', eye: 'heart' },
  mask: { brow: 0, mouth: 'smile', eye: 'closed', mask: 1 },
  wet: { brow: 2, mouth: 'smile', eye: 'open', tears: 1 },
  sneeze: { brow: 3, mouth: 'o', eye: 'squint' },
};
function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x * 16, y * 16, w * 16, h * 16); }
function drawFace(g, o, f, blink, talk) {
  const S = o.skin, D = shade(S, -0.18), E = '#ffffff', P = '#1b1b22', B = o.hairC || '#1d1410';
  px(g, 0, 0, 8, 8, S); // base
  for (let i = 0; i < 6; i++) { const r = o._r; px(g, (r() * 8) | 0, (r() * 8) | 0, 1, 1, r() < 0.5 ? shade(S, -0.06) : shade(S, 0.05)); }
  // eyes (row 3-4)
  const eye = blink ? 'closed' : f.eye;
  for (const ex of [1, 5]) {
    if (eye === 'closed') px(g, ex, 4, 2, 0.4, P);
    else if (eye === 'half') { px(g, ex, 3.6, 2, 0.9, E); px(g, ex + (ex === 1 ? 1 : 0), 3.6, 1, 0.9, P); px(g, ex, 3.3, 2, 0.4, D); }
    else if (eye === 'squint') { px(g, ex, 3.7, 2, 0.7, E); px(g, ex + (ex === 1 ? 1 : 0), 3.7, 1, 0.7, P); }
    else if (eye === 'wide') { px(g, ex, 2.8, 2, 1.8, E); px(g, ex + 0.5, 3.3, 1, 1, P); }
    else { px(g, ex, 3, 2, 1.3, E); px(g, ex + (ex === 1 ? 1 : 0), 3, 1, 1.3, P); }
  }
  // brows
  const bb = f.brow; px(g, 1, 2.2 - (bb < 0 ? 0.5 : 0), 2, 0.5, B); px(g, 5, 2.2 - (bb < 0 ? 0.5 : 0), 2, 0.5, B);
  if (bb >= 2) { px(g, bb === 3 ? 2.5 : 1, 2.5, 0.6, 0.4, B); px(g, bb === 3 ? 5 : 6.4, 2.5, 0.6, 0.4, B); }
  // nose
  px(g, 3.5, 4.6, 1, 0.8, D);
  // mouth (row 6)
  const M = '#5a2a22', T = '#f2f2f2'; let m = f.mouth; if (talk) m = talk > 0.25 ? 'o' : 'grin';
  if (m === 'line') px(g, 2.5, 6.2, 3, 0.4, M);
  if (m === 'smile') { px(g, 2.5, 6.3, 3, 0.4, M); px(g, 2, 5.9, 0.5, 0.5, M); px(g, 5.5, 5.9, 0.5, 0.5, M); }
  if (m === 'grin') { px(g, 2, 5.9, 4, 0.9, M); px(g, 2.3, 5.9, 3.4, 0.35, T); }
  if (m === 'o') { px(g, 3, 5.7, 2, 1.3, M); }
  if (m === 'frown') { px(g, 2.5, 6.1, 3, 0.4, M); px(g, 2, 6.5, 0.5, 0.5, M); px(g, 5.5, 6.5, 0.5, 0.5, M); }
  if (m === 'smirk') { px(g, 3, 6.2, 2.5, 0.4, M); px(g, 5.5, 5.9, 0.5, 0.4, M); }
}
function drawFaceSmooth(g, o, f, blink, talk) {
  const S = o.skin, D = shade(S, -0.16), P = '#1b1b22', B = o.hairC || '#1d1410', M = '#4a1e1a', U = 16;
  g.fillStyle = S; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,120,120,0.28)'; for (const cx of [26, 102]) { g.beginPath(); g.ellipse(cx, 86, 12, 7, 0, 0, 7); g.fill(); }
  if (f.mask) { g.fillStyle = '#9fe08a'; g.beginPath(); g.ellipse(64, 74, 58, 50, 0, 0, 7); g.fill(); g.fillStyle = '#b8f0a4'; for (const [x, y] of [[30, 95], [98, 92], [64, 108], [50, 44], [82, 40]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } }
  g.save(); g.translate(64, 72); g.scale(1.22, 1.22); g.translate(-64, -72);
  const eye = blink ? 'closed' : f.eye; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [ex, dir] of [[38, 1], [90, -1]]) {
    const ey = 62;
    if (eye === 'closed') { g.strokeStyle = P; g.lineWidth = 5; g.beginPath(); g.arc(ex, ey - 2, 10, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); continue; }
    if (eye === 'happy') { g.strokeStyle = P; g.lineWidth = 5; g.beginPath(); g.arc(ex, ey + 6, 11, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); continue; }
    if (eye === 'heart') { g.fillStyle = '#ff2f7a'; g.strokeStyle = P; g.lineWidth = 2.5; g.beginPath(); g.moveTo(ex, ey + 10); g.bezierCurveTo(ex - 18, ey - 2, ex - 9, ey - 16, ex, ey - 6); g.bezierCurveTo(ex + 9, ey - 16, ex + 18, ey - 2, ex, ey + 10); g.fill(); g.stroke(); continue; }
    const ry = eye === 'wide' ? 17 : eye === 'half' ? 9 : eye === 'squint' ? 7 : 14, rx = eye === 'wide' ? 14 : 12;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, 0, 7); g.fill(); g.strokeStyle = P; g.lineWidth = 3; g.stroke();
    const pr = eye === 'wide' ? 6 : 8; g.fillStyle = P; g.beginPath(); g.ellipse(ex + dir * 2, ey + (eye === 'half' ? 2 : 1), pr, Math.min(pr + 1, ry - 1), 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + dir * 2 - 3, ey - 3, 2.6, 0, 7); g.fill();
    if (eye === 'half') { g.fillStyle = S; g.fillRect(ex - rx - 2, ey - ry - 4, rx * 2 + 4, ry + 2); g.strokeStyle = P; g.lineWidth = 4; g.beginPath(); g.moveTo(ex - rx, ey - 1); g.lineTo(ex + rx, ey - 1); g.stroke(); }
  }
  // brows (curved, tilt with mood)
  const bb = f.brow; g.strokeStyle = B; g.lineWidth = 6;
  for (const [bx, sd] of [[38, -1], [90, 1]]) { const tilt = bb >= 3 ? 6 : bb >= 2 ? -6 : bb === 1 ? 2 * sd : 0; const by = 40 - (bb < 0 ? 6 : 0); g.beginPath(); g.moveTo(bx - 12, by + (sd < 0 ? -tilt : tilt) * 0.5 * -sd); g.quadraticCurveTo(bx, by - 5, bx + 12, by + (sd < 0 ? tilt : -tilt) * 0.5 * -sd); g.stroke(); }
  // nose
  g.strokeStyle = D; g.lineWidth = 3.5; g.beginPath(); g.arc(64, 78, 5, 0.1 * Math.PI, 0.9 * Math.PI); g.stroke();
  // mouth
  let m = f.mouth; if (talk) m = talk > 0.25 ? 'o' : 'grin';
  g.strokeStyle = M; g.fillStyle = M; g.lineWidth = 4.5;
  if (m === 'line') { g.beginPath(); g.moveTo(54, 100); g.lineTo(74, 100); g.stroke(); }
  if (m === 'smile') { g.beginPath(); g.arc(64, 90, 14, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); }
  if (m === 'grin') { g.beginPath(); g.moveTo(48, 94); g.quadraticCurveTo(64, 120, 80, 94); g.closePath(); g.fill(); g.fillStyle = '#f4f4f4'; g.fillRect(52, 94, 24, 5); }
  if (m === 'o') { g.beginPath(); g.ellipse(64, 101, 8, 10, 0, 0, 7); g.fill(); }
  if (m === 'frown') { g.beginPath(); g.arc(64, 112, 13, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke(); }
  if (m === 'smirk') { g.beginPath(); g.moveTo(54, 101); g.quadraticCurveTo(68, 103, 78, 94); g.stroke(); }
  if (f.tears) { g.fillStyle = 'rgba(90,180,255,0.95)'; for (const ex of [36, 92]) { g.fillRect(ex - 4, 66, 8, 34); g.beginPath(); g.arc(ex, 102, 6, 0, 7); g.fill(); } }
  g.restore();
}
export function shade(hex, k) { const c = new THREE.Color(hex); const h = {}; c.getHSL(h); c.setHSL(h.h, h.s, clamp(h.l + k)); return '#' + c.getHexString(); }

// ---------- voxel guy ----------
// o: { skin, hoodie, pants, shoes, hair:'afro'|'short'|'cap'|'bun', hairC, seed }
export function makeVox(o) {
  o = { skin: '#8d5a3b', hoodie: '#d8342c', pants: '#2b2f3a', shoes: '#f2f2f2', hair: 'afro', hairC: '#1d1410', seed: 3, ...o };
  const root = new THREE.Group(); const G = { root, o };
  o._r = rng(o.seed);
  // face texture
  const fc = document.createElement('canvas'); fc.width = fc.height = 128; const ft = new THREE.CanvasTexture(fc); ft.magFilter = STY.round ? THREE.LinearFilter : THREE.NearestFilter; ft.colorSpace = THREE.SRGBColorSpace;
  let lastKey = '';
  G.face = (name = 'neutral', blink = false, talk = 0) => { const k = name + blink + (talk > 0.25 ? 2 : talk > 0 ? 1 : 0); if (k === lastKey) return; lastKey = k; o._r = rng(o.seed); (STY.round ? drawFaceSmooth : drawFace)(fc.getContext('2d'), o, FACES[name] || FACES.neutral, blink, talk); ft.needsUpdate = true; };
  G.face('neutral');
  const skinM = mat(o.skin, { r: 0.9 }), hoodM = mat(o.hoodie, { r: 0.95 }), pantM = mat(o.pants, { r: 0.95 }), shoeM = mat(o.shoes, { r: 0.8 }), hairM = mat(o.hairC, { r: 1 });
  const faceM = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.9 });
  // proportions (Minecraft-ish, 1 unit ~ 1 m; total ~1.8)
  G.hips = new THREE.Group(); G.hips.position.y = 0.78; root.add(G.hips);
  G.torso = new THREE.Group(); G.hips.add(G.torso);
  const body = box(0.52, 0.62, 0.3, hoodM, 0, 0.45); body.position.y = 0.31; G.torso.add(body); G.body = body;
  const pocket = box(0.3, 0.12, 0.02, mat(shade(o.hoodie, -0.08))); pocket.position.set(0, 0.12, 0.16); G.torso.add(pocket);
  const hood = box(0.5, 0.12, 0.12, mat(shade(o.hoodie, -0.06))); hood.position.set(0, 0.6, -0.15); G.torso.add(hood);
  const str1 = box(0.02, 0.16, 0.02, mat('#ffffff')); str1.position.set(-0.07, 0.48, 0.16); G.torso.add(str1); const str2 = str1.clone(); str2.position.x = 0.07; G.torso.add(str2);
  G.neck = new THREE.Group(); G.neck.position.y = 0.62; G.torso.add(G.neck);
  G.head = new THREE.Group(); G.neck.add(G.head);
  const hs = 0.5; const headMs = [skinM, skinM, skinM, skinM, faceM, skinM];
  const head = mesh(STY.round ? new RoundedBoxGeometry(hs, hs * 0.96, hs, 8, hs * 0.4) : new THREE.BoxGeometry(hs, hs, hs), headMs); head.position.y = hs / 2 + 0.02; G.head.add(head);
  // hair
  const hr = rng(o.seed + 11);
  const hb = (w, h, d, x, y, z, m = hairM) => { const b = box(w, h, d, m); b.position.set(x, y, z); G.head.add(b); return b; };
  const rb = (w, h, d, r, x, y, z, m = hairM) => { const b = mesh(new RoundedBoxGeometry(w, h, d, 5, r), m); b.position.set(x, y, z); G.head.add(b); return b; };
  const ball = (r, x, y, z, m = hairM) => { const b = mesh(new THREE.SphereGeometry(r, 16, 12), m); b.position.set(x, y, z); G.head.add(b); return b; };
  if (STY.round) {
    // head spans y 0.03..0.51, z -0.25..0.25; hair hugs it as one soft shell
    if (o.hair === 'afro') { rb(0.64, 0.34, 0.62, 0.16, 0, 0.56, -0.03); for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; ball(0.1 + hr() * 0.03, Math.cos(a) * 0.27, 0.62 + hr() * 0.08, Math.sin(a) * 0.25 - 0.03); } ball(0.15, 0, 0.72, -0.02); rb(0.6, 0.34, 0.18, 0.08, 0, 0.36, -0.21); }
    else if (o.hair === 'short') { rb(0.56, 0.2, 0.56, 0.09, 0, 0.5, -0.005); rb(0.56, 0.3, 0.14, 0.06, 0, 0.36, -0.22); rb(0.5, 0.07, 0.1, 0.03, 0.02, 0.43, 0.24).rotation.z = -0.08; }
    else if (o.hair === 'cap') { const cm = mat(o.capC || '#1f4fb4'); rb(0.56, 0.22, 0.56, 0.1, 0, 0.5, -0.01, cm); const br = rb(0.46, 0.035, 0.26, 0.015, 0, 0.42, 0.34, cm); br.rotation.x = 0.12; ball(0.035, 0, 0.615, -0.01, cm); rb(0.54, 0.22, 0.12, 0.05, 0, 0.34, -0.22); }
    else if (o.hair === 'bun') { rb(0.56, 0.2, 0.56, 0.09, 0, 0.5, -0.005); rb(0.56, 0.42, 0.14, 0.06, 0, 0.3, -0.22); ball(0.12, 0, 0.66, -0.14); rb(0.07, 0.34, 0.44, 0.03, -0.265, 0.33, -0.03); rb(0.07, 0.34, 0.44, 0.03, 0.265, 0.33, -0.03); }
  } else if (o.hair === 'afro') { hb(0.56, 0.16, 0.56, 0, 0.56, -0.01); for (let i = 0; i < 14; i++) hb(0.12 + hr() * 0.08, 0.1 + hr() * 0.08, 0.12 + hr() * 0.08, (hr() - 0.5) * 0.5, 0.6 + hr() * 0.08, (hr() - 0.5) * 0.5); hb(0.56, 0.22, 0.08, 0, 0.4, -0.25); hb(0.06, 0.16, 0.5, -0.27, 0.44, -0.01); hb(0.06, 0.16, 0.5, 0.27, 0.44, -0.01); }
  else if (o.hair === 'short') { hb(0.53, 0.08, 0.53, 0, 0.55, 0); hb(0.53, 0.1, 0.06, 0, 0.47, 0.24); hb(0.53, 0.3, 0.06, 0, 0.38, -0.25); hb(0.04, 0.12, 0.5, -0.26, 0.46, 0); hb(0.04, 0.12, 0.5, 0.26, 0.46, 0); }
  else if (o.hair === 'cap') { const cm = mat(o.capC || '#1f4fb4'); hb(0.54, 0.12, 0.54, 0, 0.56, 0, cm); hb(0.5, 0.03, 0.22, 0, 0.5, 0.34, cm); hb(0.53, 0.1, 0.05, 0, 0.44, -0.25); }
  else if (o.hair === 'bun') { hb(0.54, 0.1, 0.54, 0, 0.55, 0); hb(0.54, 0.4, 0.06, 0, 0.32, -0.25); hb(0.18, 0.16, 0.18, 0, 0.66, -0.12); hb(0.05, 0.36, 0.5, -0.265, 0.34, -0.01); hb(0.05, 0.36, 0.5, 0.265, 0.34, -0.01); }
  // arms
  const arm = (side) => { const sh = new THREE.Group(); sh.position.set(side * 0.34, 0.56, 0); G.torso.add(sh); const up = box(0.16, 0.36, 0.16, hoodM, 0, 0.49); up.position.y = -0.18; sh.add(up); (G.sleeves = G.sleeves || []).push(up); const el = new THREE.Group(); el.position.y = -0.36; sh.add(el); const lo = box(0.15, 0.24, 0.15, hoodM, 0, 0.49); lo.position.y = -0.1; el.add(lo); G.sleeves.push(lo); const hand = box(0.13, 0.11, 0.13, skinM, 0, 0.49); hand.position.y = -0.27; el.add(hand); const tip = new THREE.Group(); tip.position.y = -0.3; el.add(tip); return { sh, el, tip }; };
  G.armL = arm(1); G.armR = arm(-1);
  const leg = (side) => { const hp = new THREE.Group(); hp.position.set(side * 0.13, 0, 0); G.hips.add(hp); const up = box(0.22, 0.4, 0.24, pantM, 0, 0.45); up.position.y = -0.2; hp.add(up); const kn = new THREE.Group(); kn.position.y = -0.4; hp.add(kn); const lo = box(0.21, 0.3, 0.23, pantM, 0, 0.45); lo.position.y = -0.15; kn.add(lo); const sh = box(0.23, 0.09, 0.3, shoeM); sh.position.set(0, -0.33, 0.03); kn.add(sh); return { hp, kn }; };
  G.bulk = (k) => { G.body.scale.set(k, 1 + (k - 1) * 0.25, k); G.body.position.y = 0.31 - (k - 1) * 0.06; for (const m of G.sleeves) m.scale.set(1 + (k - 1) * 0.7, 1 + (k - 1) * 0.3, 1 + (k - 1) * 0.7); G.armL.sh.position.x = 0.34 + (k - 1) * 0.26; G.armR.sh.position.x = -0.34 - (k - 1) * 0.26; };
  G.legL = leg(1); G.legR = leg(-1);
  root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  G.reset = () => { for (const a of [G.armL, G.armR]) { a.sh.rotation.set(0, 0, 0); a.el.rotation.set(0, 0, 0); } for (const l of [G.legL, G.legR]) { l.hp.rotation.set(0, 0, 0); l.kn.rotation.set(0, 0, 0); } G.hips.position.y = 0.78; G.hips.rotation.set(0, 0, 0); G.torso.rotation.set(0, 0, 0); G.head.rotation.set(0, 0, 0); root.rotation.set(0, root.rotation.y, 0); };
  G.sit = () => { G.reset(); G.hips.position.y = 0.5; for (const l of [G.legL, G.legR]) { l.hp.rotation.x = -1.5; l.kn.rotation.x = 1.5; } };
  G.phonePose = (side = -1) => { const a = side < 0 ? G.armR : G.armL; a.sh.rotation.x = -0.9; a.sh.rotation.z = side * -0.15; a.el.rotation.x = -1.2; };
  G.idle = (t) => { G.torso.rotation.z = Math.sin(t * 1.3 + o.seed) * 0.015; G.head.rotation.y += Math.sin(t * 0.7 + o.seed) * 0.04; };
  G.walk = (t, sp = 7) => { const s = Math.sin(t * sp); G.legL.hp.rotation.x = s * 0.6; G.legR.hp.rotation.x = -s * 0.6; G.legL.kn.rotation.x = Math.max(0, -s) * 0.6; G.legR.kn.rotation.x = Math.max(0, s) * 0.6; G.armL.sh.rotation.x = -s * 0.5; G.armR.sh.rotation.x = s * 0.5; G.hips.position.y = 0.78 + Math.abs(Math.cos(t * sp)) * 0.03; };
  G.blinkAt = (t) => (t * 1000 % 3700) < 110;
  return G;
}
export const YOU = { skin: '#8d5a3b', hoodie: '#d8342c', hair: 'afro', seed: 4 };
export const BRO = { skin: '#c99063', hoodie: '#2f64d8', hair: 'short', hairC: '#2a1b12', pants: '#1f2330', seed: 9 };

// a phone you can hold
export function makePhone(screenColor = '#3b6bff') {
  const g = new THREE.Group(); const b = box(0.1, 0.19, 0.015, mat('#141418', { r: 0.4 })); g.add(b);
  const scr = new THREE.MeshStandardMaterial({ color: screenColor, emissive: screenColor, emissiveIntensity: 1.4 }); const s = mesh(new THREE.PlaneGeometry(0.088, 0.172), scr, false, false); s.position.z = 0.009; g.add(s); g.userData.scr = scr; return g;
}

// ---------- voxel rooms ----------
export function voxRoom(o = {}) {
  const s = new THREE.Scene(); s.background = new THREE.Color(o.bg ?? 0x0d1120); const Rm = { scene: s };
  Rm.hemi = new THREE.HemisphereLight(o.night ? 0x6a7cff : 0xfff4e0, 0x2a1e18, o.night ? 0.55 : 1.1); s.add(Rm.hemi);
  Rm.key = new THREE.DirectionalLight(o.night ? 0x8fa2ff : 0xfff0d0, o.night ? 0.9 : 2.6); Rm.key.position.set(-2.5, 4, 3); Rm.key.castShadow = true; Rm.key.shadow.mapSize.set(2048, 2048); Object.assign(Rm.key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); s.add(Rm.key);
  Rm.lamp = new THREE.PointLight(0xffb070, o.night ? 9 : 3, 7, 2); Rm.lamp.position.set(1.8, 1.9, 0.5); s.add(Rm.lamp);
  const floorT = canvasTex(256, 256, (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const r = Math.random(); g.fillStyle = `hsl(28,${35 + r * 10}%,${o.night ? 22 + r * 6 : 38 + r * 8}%)`; g.fillRect(x * 64 + (y % 2) * 32, y * 32, 62, 30); } });
  floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(3, 3); floorT.magFilter = THREE.NearestFilter;
  const fl = mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; s.add(fl);
  const wallC = o.wall ?? (o.night ? 0x2a3350 : 0xd9cbb0); const wm = mat(wallC, { r: 1 });
  const back = box(10, 4, 0.2, wm); back.position.set(0, 2, -2.6); s.add(back); const side = box(0.2, 4, 10, wm); side.position.set(-3.6, 2, 2); s.add(side);
  // window
  const win = mesh(new THREE.PlaneGeometry(1.4, 1.1), new THREE.MeshBasicMaterial({ color: o.night ? 0x0b1430 : 0xbfe4ff })); win.position.set(-1.2, 2.1, -2.48); s.add(win);
  if (o.night) for (let i = 0; i < 12; i++) { const st = box(0.03, 0.03, 0.01, new THREE.MeshBasicMaterial({ color: 0xffffff })); st.position.set(-1.8 + Math.random() * 1.2, 1.7 + Math.random() * 0.8, -2.46); s.add(st); }
  const wf = mat(0xf2f2f2); [[1.5, 0.08, -1.2, 2.66], [1.5, 0.08, -1.2, 1.54], [0.08, 1.2, -1.94, 2.1], [0.08, 1.2, -0.46, 2.1], [0.05, 1.1, -1.2, 2.1]].forEach(([w, h, x, y]) => { const b = box(w, h, 0.08, wf); b.position.set(x, y, -2.45); s.add(b); });
  // couch
  Rm.couch = new THREE.Group(); const cm = mat(o.couch ?? 0x2d3f8f, { r: 1 }); const cb = box(2.2, 0.42, 0.85, cm); cb.position.y = 0.21; Rm.couch.add(cb); const cbk = box(2.2, 0.6, 0.22, cm); cbk.position.set(0, 0.6, -0.33); Rm.couch.add(cbk); for (const x of [-1.15, 1.15]) { const a = box(0.2, 0.62, 0.85, cm); a.position.set(x, 0.31, 0); Rm.couch.add(a); }
  for (const x of [-0.53, 0.53]) { const c = box(1.0, 0.12, 0.7, mat(shade('#' + new THREE.Color(o.couch ?? 0x2d3f8f).getHexString(), 0.06))); c.position.set(x, 0.48, 0.05); Rm.couch.add(c); }
  Rm.couch.position.set(0.3, 0, -1.6); s.add(Rm.couch);
  // coffee table + lamp
  const tb = box(1.1, 0.35, 0.55, mat(0x6b4426)); tb.position.set(0.3, 0.175, -0.2); s.add(tb); Rm.table = tb;
  const lb = box(0.12, 1.3, 0.12, mat(0x222222)); lb.position.set(1.9, 0.65, -2.1); s.add(lb); const ls = box(0.4, 0.3, 0.4, new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb060, emissiveIntensity: o.night ? 1.2 : 0.3 })); ls.position.set(1.9, 1.4, -2.1); s.add(ls);
  // poster + shelf
  const pt = canvasTex(64, 96, (g) => { g.fillStyle = '#ff4fa3'; g.fillRect(0, 0, 64, 96); g.fillStyle = '#ffe14a'; g.fillRect(8, 10, 48, 48); g.fillStyle = '#111'; g.fillRect(8, 66, 48, 8); g.fillRect(8, 80, 30, 6); }); pt.magFilter = THREE.NearestFilter;
  const pm = mesh(new THREE.PlaneGeometry(0.6, 0.9), new THREE.MeshStandardMaterial({ map: pt })); pm.position.set(1.2, 2.2, -2.48); s.add(pm);
  s.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return Rm;
}
export function voxBedroom(o = {}) {
  const Rm = voxRoom({ ...o, couch: 0x3a3a46 }); Rm.couch.visible = false; Rm.table.visible = false;
  const bed = new THREE.Group(); const fr = box(1.2, 0.35, 2.1, mat(0x5a3a22)); fr.position.y = 0.175; bed.add(fr); const mt = box(1.12, 0.18, 2.0, mat(0xf0f0f0)); mt.position.y = 0.44; bed.add(mt); const bl = box(1.18, 0.1, 1.3, mat(o.blanket ?? 0x2f64d8)); bl.position.set(0, 0.56, 0.35); bed.add(bl); const pl = box(0.7, 0.12, 0.35, mat(0xffffff)); pl.position.set(0, 0.6, -0.78); bed.add(pl); const hbd = box(1.2, 0.8, 0.1, mat(0x5a3a22)); hbd.position.set(0, 0.6, -1.03); bed.add(hbd);
  bed.position.set(0.6, 0, -1.4); Rm.scene.add(bed); Rm.bed = bed; bed.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
  return Rm;
}
export function voxStreet(o = {}) {
  const s = new THREE.Scene(); s.background = new THREE.Color(o.sky ?? 0x9fd3ff); s.fog = new THREE.Fog(o.sky ?? 0x9fd3ff, 18, 60); const St = { scene: s };
  s.add(new THREE.HemisphereLight(0xffffff, 0x445533, 1.2)); const sun = new THREE.DirectionalLight(0xfff2d8, 2.6); sun.position.set(-6, 10, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, far: 40 }); s.add(sun);
  const gr = box(80, 0.2, 80, mat(0x5fae4a)); gr.position.y = -0.1; s.add(gr); const side = box(3, 0.22, 80, mat(0xc9c9c9)); side.position.set(0, 0, 0); s.add(side); const road = box(6, 0.21, 80, mat(0x3a3a40)); road.position.set(5, 0, 0); s.add(road);
  const r = rng(o.seed || 5);
  for (let i = 0; i < 16; i++) { const tr = new THREE.Group(); const tk = box(0.35, 1.6, 0.35, mat(0x6b4426)); tk.position.y = 0.8; tr.add(tk); const lf = box(1.8, 1.6, 1.8, mat(new THREE.Color().setHSL(0.3, 0.5, 0.32 + r() * 0.1))); lf.position.y = 2.2; tr.add(lf); const lf2 = box(1.1, 0.9, 1.1, lf.material); lf2.position.y = 3.2; tr.add(lf2); tr.position.set(-2.6 - r() * 1.5, 0, -30 + i * 4 + r()); s.add(tr); }
  for (let i = 0; i < 8; i++) { const h = 3 + r() * 2; const hs = box(5, h, 5, mat(new THREE.Color().setHSL(r(), 0.35, 0.65))); hs.position.set(-9, h / 2, -28 + i * 8); s.add(hs); const rf = box(5.4, 0.6, 5.4, mat(0x7a3a2a)); rf.position.set(-9, h + 0.3, -28 + i * 8); s.add(rf); }
  s.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return St;
}

// ---------- overlay (Day N style) ----------
// CFG: { q1, qHi (pink), days:[{t,label,time}], texts:[{t,end,from,msg,me}], cta:{t, l1, l2}, words (from TL lines) }
export function voxOverlay(CFG, TL) {
  const LINES = TL.tl.filter(x => x.type === 'line');
  function fit(txt, maxW, start, font = "'Archivo Black'") { let fs = start; for (;;) { ctx.font = `${fs}px ${font}`; if (ctx.measureText(txt).width <= maxW || fs < 30) return fs; fs -= 3; } }
  function question(t) {
    const end = CFG.qEnd ?? (LINES[1] ? LINES[1].t : 4); if (t > end + 0.3) return; const a = clamp((end + 0.3 - t) / 0.3);
    ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    const fs1 = fit(CFG.q1, W - 140, 74); strokeText(CFG.q1, W / 2, 360, `${fs1}px 'Archivo Black'`, '#ffffff', '#000', 12);
    const fs2 = Math.min(fit(CFG.qHi, W - 120, 92), 92);
    ctx.save(); ctx.shadowColor = '#ff2fa0'; ctx.shadowBlur = 30; strokeText(CFG.qHi, W / 2, 360 + fs1 * 0.6 + fs2, `${fs2}px 'Archivo Black'`, '#ff4fb3', '#3a0020', 12); ctx.restore();
    ctx.globalAlpha = 1;
  }
  function day(t) {
    const d = [...(CFG.days || [])].reverse().find(x => t >= x.t); if (!d) return; const lt = t - d.t; const pop = 1 + 0.25 * clamp(1 - lt / 0.15);
    ctx.save(); ctx.translate(70, 170); ctx.scale(pop, pop); ctx.textAlign = 'left'; strokeText(d.label, 0, 0, "78px 'Archivo Black'", '#ffcf3a', '#000', 12);
    if (d.time) { ctx.font = "78px 'Archivo Black'"; const w = ctx.measureText(d.label).width; strokeText(' · ' + d.time, w, -6, "44px 'Archivo Black'", '#ffffff', '#000', 9); } ctx.restore();
  }
  function caption(t) {
    if (CFG.cta && CFG.cta.opts && t >= CFG.cta.t) return;
    const l = LINES.find(x => t >= x.t && t < x.end + 0.15); if (!l || l.title) return; const w = l.words; let i = w.findIndex(x => t < x.e); if (i < 0) i = w.length - 1;
    const st = Math.floor(i / 3) * 3; const grp = w.slice(st, st + 3); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    const txt = grp.map(x => x.w).join(' '); const fs = fit(txt, W - 160, 70); ctx.font = `${fs}px 'Archivo Black'`; let x0 = W / 2 - ctx.measureText(txt).width / 2; ctx.textAlign = 'left';
    grp.forEach((x, k) => { const s = x.w + (k < grp.length - 1 ? ' ' : ''); const on = st + k === i; strokeText(s, x0, 1460, `${fs}px 'Archivo Black'`, on ? '#ffcf3a' : '#ffffff', '#000', 12); ctx.font = `${fs}px 'Archivo Black'`; x0 += ctx.measureText(s).width; });
  }
  function rr(x, y, w, h, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
  function texts(t) {
    for (const m of (CFG.texts || [])) {
      if (t < m.t || t > m.end) continue; const lt = t - m.t, out = m.end - t; const a = clamp(lt / 0.12) * clamp(out / 0.15); const dy = (1 - easeOut(lt / 0.2)) * -60;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(0, dy + (m.y ?? 1000));
      rr(90, 0, W - 180, 230 + (m.msg.split('\n').length - 1) * 54, 34, 'rgba(255,255,255,0.96)'); ctx.textAlign = 'left';
      ctx.fillStyle = '#2f6bff'; ctx.beginPath(); ctx.arc(150, 62, 30, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = "800 32px Inter"; ctx.textAlign = 'center'; ctx.fillText(m.from[0], 150, 74);
      ctx.textAlign = 'left'; ctx.fillStyle = '#111'; ctx.font = "800 40px Inter"; ctx.fillText(m.from, 196, 76); ctx.fillStyle = '#888'; ctx.font = "600 28px Inter"; ctx.fillText(m.sub || 'iMessage · now', W - 380, 74);
      ctx.font = "800 44px Inter"; const ml = m.msg.split('\n'); const tw = Math.min(W - 300, Math.max(...ml.map(x => ctx.measureText(x).width)) + 70); const bx = m.me ? W - 120 - tw : 130; const bh = 82 + (ml.length - 1) * 54;
      rr(bx, 112, tw, bh, 41, m.me ? '#2f6bff' : '#e8e8ee'); ctx.fillStyle = m.me ? '#fff' : '#111'; ml.forEach((x, k) => ctx.fillText(x, bx + 35, 168 + k * 54));
      ctx.restore();
    }
  }
  function cta(t) {
    const c = CFG.cta; if (!c || t < c.t) return;
    if (c.opts) { const lt = t - c.t; const a = clamp(lt / 0.2); ctx.fillStyle = `rgba(0,0,0,${0.5 * a})`; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = a; ctx.textAlign = 'center';
      const f1 = fit(c.l1, W - 140, 76); strokeText(c.l1, W / 2, 640, `${f1}px 'Archivo Black'`, '#ffffff', '#000', 12);
      if (c.l2) { const f2 = fit(c.l2, W - 140, 76); strokeText(c.l2, W / 2, 640 + f1 * 1.15, `${f2}px 'Archivo Black'`, '#ffffff', '#000', 12); }
      c.opts.forEach((o, i) => { const pop = clamp((lt - 0.25 - i * 0.25) / 0.15); if (pop <= 0) return; const y = 900 + i * 230; ctx.save(); ctx.translate(W / 2, y + 80); ctx.scale(0.8 + 0.2 * pop, 0.8 + 0.2 * pop);
        rr(-430, -80, 860, 170, 34, i ? '#ff4fb3' : '#ffcf3a'); ctx.fillStyle = '#111'; const fo = fit(o, 640, 64); ctx.font = `${fo}px 'Archivo Black'`; ctx.textAlign = 'left'; ctx.fillText((i + 1) + '', -390, 25); ctx.textAlign = 'center'; ctx.fillText(o, 40, 25); ctx.restore(); });
      ctx.globalAlpha = 1; strokeText('COMMENT 1 OR 2 👇'.replace(' 👇', ''), W / 2, 1640, "64px 'Archivo Black'", '#ffffff', '#000', 10); return; } const lt = t - c.t; const a = clamp(lt / 0.2);
    ctx.fillStyle = `rgba(0,0,0,${0.55 * a})`; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = a; ctx.textAlign = 'center';
    const f1 = fit(c.l1, W - 140, 70); strokeText(c.l1, W / 2, 820, `${f1}px 'Archivo Black'`, '#ffffff', '#000', 12);
    const f2 = fit(c.l2, W - 120, 84); ctx.save(); ctx.shadowColor = '#ff2fa0'; ctx.shadowBlur = 26; strokeText(c.l2, W / 2, 820 + f1 + 30, `${f2}px 'Archivo Black'`, '#ff4fb3', '#3a0020', 12); ctx.restore(); ctx.globalAlpha = 1;
  }
  const ov = (t, shot, lt) => { if (window.__cover) { ov.cover(); return; } question(t); day(t); texts(t); caption(t); cta(t); const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.8); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.3)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); };
  ov.cover = () => { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center'; ctx.font = "60px 'Archivo Black'"; const bw = ctx.measureText('3D WHAT IF').width + 70; rr(W / 2 - bw / 2, 240, bw, 96, 18, '#ffcf3a'); ctx.fillStyle = '#111'; ctx.fillText('3D WHAT IF', W / 2, 310);
    const f1 = fit(CFG.c1 || CFG.q1, W - 100, 110); strokeText(CFG.c1 || CFG.q1, W / 2, 470, `${f1}px 'Archivo Black'`, '#ffffff', '#000', 16);
    const f2 = fit(CFG.c2 || CFG.qHi, W - 90, 130); ctx.save(); ctx.shadowColor = '#ff2fa0'; ctx.shadowBlur = 36; strokeText(CFG.c2 || CFG.qHi, W / 2, 470 + f1 * 0.25 + f2, `${f2}px 'Archivo Black'`, '#ff4fb3', '#3a0020', 16); ctx.restore(); };
  return ov;
}
export { L };

// ================= story driver =================
const CASTS = {
  YOU: { skin: '#8d5a3b', hoodie: '#d8342c', hair: 'afro', seed: 4 },
  BRO: { skin: '#c99063', hoodie: '#2f64d8', hair: 'short', hairC: '#2a1b12', pants: '#1f2330', seed: 9 },
  MOM: { skin: '#8d5a3b', hoodie: '#e86fa8', pants: '#3a3046', hair: 'bun', hairC: '#1d1410', seed: 22 },
  BROMOM: { skin: '#c99063', hoodie: '#5fb3a8', pants: '#3a3046', hair: 'bun', hairC: '#3a2418', seed: 23 },
  CRUSH: { skin: '#f0c29a', hoodie: '#8a5cf0', hair: 'bun', hairC: '#b5651d', seed: 33 },
  TEACH: { skin: '#f0c29a', hoodie: '#3a3d44', pants: '#2b2b30', hair: 'short', hairC: '#7a7a7a', seed: 41 },
  KID: { skin: '#8d5a3b', hoodie: '#f2b632', hair: 'short', hairC: '#1d1410', seed: 52, scale: 0.72 },
  BROX: { skin: '#c99063', hoodie: '#d8342c', hair: 'short', hairC: '#2a1b12', pants: '#1f2330', seed: 9 },
  GUY: { skin: '#f0c29a', hoodie: '#3aa860', hair: 'cap', capC: '#d8342c', seed: 61 },
  NPC1: { skin: '#f0c29a', hoodie: '#f2b632', hair: 'bun', hairC: '#e0b050', pants: '#33406a', seed: 71 },
  NPC2: { skin: '#5a3824', hoodie: '#3aa8a0', hair: 'short', hairC: '#120c08', seed: 72 },
  NPC3: { skin: '#e0ac80', hoodie: '#e86f3a', hair: 'cap', capC: '#222831', seed: 73 },
  NPC4: { skin: '#8d5a3b', hoodie: '#c43a8a', hair: 'bun', hairC: '#1d1410', seed: 74 },
  NPC5: { skin: '#f0c29a', hoodie: '#7a8a9a', hair: 'short', hairC: '#6a4020', pants: '#2b2b30', seed: 75 },
  NPC6: { skin: '#c99063', hoodie: '#5f7ad8', hair: 'afro', hairC: '#1d1410', seed: 76 },
  SANTA: { skin: '#c99063', hoodie: '#d8202a', pants: '#d8202a', hair: 'short', hairC: '#2a1b12', seed: 9 },
  GRANDMA: { skin: '#f0c29a', hoodie: '#b07ad8', hair: 'bun', hairC: '#dcdcdc', pants: '#5a4a6a', seed: 81 },
  SUIT: { skin: '#c99063', hoodie: '#1c1c24', pants: '#1c1c24', hair: 'short', hairC: '#2a1b12', seed: 9 },
  YOUSUIT: { skin: '#8d5a3b', hoodie: '#1c1c24', pants: '#1c1c24', hair: 'afro', seed: 4 },
};
function buildProp(name) {
  const g = new THREE.Group(); const B = (w, h, d, c, x = 0, y = 0, z = 0) => { const b = box(w, h, d, mat(c)); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  if (name === 'car') { B(1.8, 0.6, 3.6, 0xd8342c, 0, 0.55, 0); B(1.6, 0.5, 1.8, 0xb82a24, 0, 1.1, -0.2); B(1.62, 0.36, 1.6, 0x9fd3ff, 0, 1.1, -0.2); for (const [x, z] of [[-0.9, 1.2], [0.9, 1.2], [-0.9, -1.2], [0.9, -1.2]]) B(0.25, 0.5, 0.5, 0x161616, x, 0.25, z); }
  if (name === 'jar') { B(0.14, 0.18, 0.14, 0x9fd88a, 0, 0, 0); B(0.15, 0.05, 0.15, 0xd8b030, 0, 0.11, 0); }
  if (name === 'dumbbell') { B(0.5, 0.05, 0.05, 0x888888); B(0.08, 0.2, 0.2, 0x222222, -0.25); B(0.08, 0.2, 0.2, 0x222222, 0.25); }
  if (name === 'mic') { B(0.04, 0.3, 0.04, 0x222222, 0, 0.15, 0); B(0.09, 0.14, 0.09, 0x444444, 0, 0.35, 0); }
  if (name === 'desk') { B(1.4, 0.06, 0.7, 0x8a5a32, 0, 0.75, 0); for (const [x, z] of [[-0.6, -0.28], [0.6, -0.28], [-0.6, 0.28], [0.6, 0.28]]) B(0.06, 0.75, 0.06, 0x5a3a22, x, 0.375, z); }
  if (name === 'laptop') { B(0.4, 0.02, 0.28, 0x333333, 0, 0, 0); const s = B(0.4, 0.26, 0.02, 0x333333, 0, 0.13, -0.14); }
  if (name === 'tv') { B(1.6, 0.9, 0.08, 0x111111, 0, 0, 0); const s = mesh(new THREE.PlaneGeometry(1.5, 0.8), new THREE.MeshStandardMaterial({ color: 0x6fa0ff, emissive: 0x6fa0ff, emissiveIntensity: 1 })); s.position.z = 0.045; g.add(s); }
  if (name === 'board') { B(2.6, 1.2, 0.06, 0x1f4a32, 0, 0, 0); B(2.7, 0.08, 0.1, 0x8a5a32, 0, -0.62, 0.02); }
  if (name === 'bag') { B(0.5, 0.6, 0.3, 0x3a3a46); }
  if (name === 'flowers') { B(0.06, 0.35, 0.06, 0x3aa860, 0, 0.17, 0); for (const [x, y, z, c] of [[0, 0.4, 0, 0xff4fb3], [0.08, 0.36, 0.03, 0xff9ad0], [-0.08, 0.37, -0.02, 0xffcf3a], [0.03, 0.42, -0.07, 0xff4f6a], [-0.05, 0.41, 0.07, 0xc07aff]]) B(0.09, 0.09, 0.09, c, x, y, z); B(0.18, 0.12, 0.18, 0xf2f2f2, 0, 0.12, 0); }
  if (name === 'ring') { B(0.16, 0.12, 0.16, 0xd8342c, 0, 0, 0); B(0.08, 0.06, 0.03, 0xffd84a, 0, 0.09, 0); B(0.04, 0.04, 0.04, 0xbfe8ff, 0, 0.14, 0); }
  if (name === 'letter') { B(0.3, 0.2, 0.01, 0xfff4e0, 0, 0, 0); B(0.08, 0.07, 0.015, 0xff4fb3, 0, 0, 0.005); }
  if (name === 'guitar') { B(0.32, 0.4, 0.1, 0xc07a3a, 0, 0, 0); B(0.06, 0.55, 0.05, 0x5a3a22, 0, 0.45, 0); B(0.1, 0.1, 0.11, 0x2a1b12, 0, 0.05, 0.01); }
  if (name === 'cake') { B(0.5, 0.25, 0.5, 0xf2d0e0, 0, 0.125, 0); B(0.52, 0.04, 0.52, 0xe86fa8, 0, 0.26, 0); }
  const CY = (rt, rb, h, c, x = 0, y = 0, z = 0, em) => { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, 20), em ? new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: em }) : mat(c)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const SP = (r, c, x = 0, y = 0, z = 0, em) => { const m = mesh(new THREE.SphereGeometry(r, 18, 14), em ? new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: em }) : mat(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  const PL = (w, h, draw, x = 0, y = 0, z = 0, em = 0, cw = 256) => { const ch = Math.round(cw * h / w); const tx = canvasTex(cw, ch, draw); const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tx, emissive: em ? 0xffffff : 0, emissiveMap: em ? tx : null, emissiveIntensity: em })); m.position.set(x, y, z); g.add(m); return m; };
  const TXT = (txt, col = '#111', bg = '#fff', fs = 0.5) => (c2) => { const w = c2.canvas.width, h = c2.canvas.height; c2.fillStyle = bg; c2.fillRect(0, 0, w, h); c2.fillStyle = col; c2.textAlign = 'center'; c2.textBaseline = 'middle'; const lines = txt.split('\n'); const f = Math.min(h * fs / lines.length, w * 1.6 / Math.max(...lines.map(l => l.length))); c2.font = `${f}px 'Archivo Black', sans-serif`; lines.forEach((l, i) => c2.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * f * 1.15)); };
  if (name === 'chips') { B(0.3, 0.4, 0.12, 0xffcf3a, 0, 0.2, 0); PL(0.26, 0.16, TXT('CHIPS', '#fff', '#d8342c', 0.7), 0, 0.22, 0.065); }
  if (name === 'snack') { B(0.2, 0.26, 0.08, 0x8a5cf0, 0, 0.13, 0); PL(0.17, 0.1, TXT('YUM', '#fff', '#ff4fb3', 0.7), 0, 0.15, 0.045); }
  if (/^test[A-F]$/.test(name)) { const LT = name[4], LC = LT === 'A' ? '#1a9e3a' : LT === 'C' ? '#e07a10' : '#e02020'; PL(0.42, 0.55, (c2) => { c2.fillStyle = '#fff'; c2.fillRect(0, 0, 256, 335); c2.fillStyle = '#9ab'; for (let i = 0; i < 9; i++) c2.fillRect(20, 120 + i * 22, 150 + (i * 37) % 60, 6); c2.strokeStyle = LC; c2.lineWidth = 10; c2.beginPath(); c2.arc(190, 70, 50, 0, 7); c2.stroke(); c2.fillStyle = LC; c2.font = "80px 'Archivo Black'"; c2.textAlign = 'center'; c2.fillText(LT, 190, 98); }, 0, 0, 0); g.children[g.children.length - 1].rotation.x = -Math.PI / 2; g.children[g.children.length - 1].position.y = 0.005; }
  if (name === 'paperUp') { PL(0.34, 0.44, TXT('ROSES ARE\nRED\nYOU\'RE MY\nBRO', '#d8342c', '#fff8e8', 0.75), 0, 0, 0); }
  if (name === 'itinerary') { B(0.38, 0.5, 0.01, 0xffffff, 0, 0, 0); PL(0.36, 0.48, (c2) => { c2.fillStyle = '#eaf6ff'; c2.fillRect(0, 0, 256, 341); c2.fillStyle = '#2f64d8'; c2.font = "30px 'Archivo Black'"; c2.textAlign = 'center'; c2.fillText('SLEEPOVER', 128, 50); c2.fillText('PLAN', 128, 85); c2.font = "22px 'Archivo Black'"; c2.textAlign = 'left'; ['7PM  ARRIVE', '8PM  MASKS', '10PM ROMCOM', '1AM  TRUTH', '9AM  PANCAKES'].forEach((l, i) => { c2.fillStyle = '#333'; c2.fillText(l, 22, 140 + i * 40); }); c2.fillStyle = 'rgba(255,255,255,0.35)'; c2.fillRect(0, 0, 256, 60); }, 0, 0, 0.007, 0.15); }
  if (name === 'alarm') { CY(0.11, 0.11, 0.07, 0xd8342c, 0, 0.13, 0).rotation.x = Math.PI / 2; PL(0.17, 0.17, (c2) => { c2.fillStyle = '#fff'; c2.beginPath(); c2.arc(64, 64, 62, 0, 7); c2.fill(); c2.strokeStyle = '#111'; c2.lineWidth = 7; c2.beginPath(); c2.moveTo(64, 64); c2.lineTo(64, 22); c2.moveTo(64, 64); c2.lineTo(92, 64); c2.stroke(); }, 0, 0.13, 0.037, 0, 128); SP(0.04, 0xffcf3a, -0.08, 0.25, 0); SP(0.04, 0xffcf3a, 0.08, 0.25, 0); B(0.03, 0.06, 0.03, 0x222222, -0.07, 0.03, 0); B(0.03, 0.06, 0.03, 0x222222, 0.07, 0.03, 0); }
  if (name === 'pancakes') { CY(0.26, 0.24, 0.03, 0xffffff, 0, 0.015, 0); for (let i = 0; i < 4; i++) CY(0.18, 0.18, 0.05, 0xd89a4a, 0, 0.055 + i * 0.05, 0); CY(0.12, 0.12, 0.02, 0xffe07a, 0, 0.26, 0); const hs = new THREE.Shape(); hs.moveTo(0, -0.06); hs.bezierCurveTo(-0.12, 0.03, -0.05, 0.1, 0, 0.04); hs.bezierCurveTo(0.05, 0.1, 0.12, 0.03, 0, -0.06); const hm = mesh(new THREE.ExtrudeGeometry(hs, { depth: 0.03, bevelEnabled: false }), mat(0xff3a6a)); hm.position.set(0, 0.36, 0); hm.castShadow = true; g.add(hm); }
  if (name === 'heart') { const hs = new THREE.Shape(); hs.moveTo(0, -0.12); hs.bezierCurveTo(-0.24, 0.06, -0.1, 0.2, 0, 0.08); hs.bezierCurveTo(0.1, 0.2, 0.24, 0.06, 0, -0.12); const hm = mesh(new THREE.ExtrudeGeometry(hs, { depth: 0.06, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0xff2f7a, emissive: 0xff2f7a, emissiveIntensity: 0.4 })); hm.castShadow = true; g.add(hm); }
  if (name === 'shoes') { for (const x of [-0.09, 0.09]) { B(0.14, 0.1, 0.3, 0xffffff, x, 0.05, 0); B(0.145, 0.03, 0.31, 0xd8342c, x, 0.015, 0); } }
  if (name === 'insoles') { for (const x of [-0.08, 0.08]) { const m = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), mat(0x4fc3ff)); m.scale.set(1, 1, 2.3); m.position.set(x, 0.01, 0); g.add(m); } }
  if (name === 'frame') { B(0.62, 0.5, 0.04, 0xc99a2e, 0, 0, 0); PL(0.5, 0.38, TXT('ROSES ARE RED\nYOU\'RE MY BRO\n♥', '#d8342c', '#fff8e8', 0.8), 0, 0, 0.022); }
  if (name === 'candle') { CY(0.035, 0.035, 0.2, 0xfff4e0, 0, 0.1, 0); SP(0.025, 0xffb030, 0, 0.23, 0, 3); }
  if (name === 'table2') { CY(0.5, 0.5, 0.05, 0xffffff, 0, 0.75, 0); CY(0.52, 0.52, 0.18, 0xf2f2f2, 0, 0.66, 0); CY(0.06, 0.08, 0.72, 0x3a2418, 0, 0.36, 0); for (const z of [-0.25, 0.25]) CY(0.13, 0.12, 0.02, 0xffffff, 0, 0.79, z); for (const x of [-0.08, 0.08]) { CY(0.025, 0.025, 0.16, 0xfff4e0, x, 0.86, 0); SP(0.022, 0xffb030, x, 0.96, 0, 3); } B(0.06, 0.12, 0.06, 0x3aa860, 0.22, 0.84, 0); SP(0.05, 0xff4f6a, 0.22, 0.93, 0); }
  if (name === 'chair') { B(0.45, 0.06, 0.45, 0x6b4426, 0, 0.45, 0); B(0.45, 0.5, 0.06, 0x6b4426, 0, 0.72, -0.2); for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) B(0.05, 0.45, 0.05, 0x5a3a22, x, 0.22, z); }
  if (name === 'chairW') { B(0.42, 0.05, 0.42, 0xffffff, 0, 0.45, 0); B(0.42, 0.45, 0.05, 0xffffff, 0, 0.7, -0.19); for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) B(0.04, 0.45, 0.04, 0xeeeeee, x, 0.22, z); }
  const SCR = (draw) => { B(1.7, 1.0, 0.08, 0x111111, 0, 0, 0); PL(1.58, 0.88, draw, 0, 0, 0.045, 1.0, 512); B(0.1, 0.5, 0.1, 0x222222, 0, -0.7, -0.05); B(0.6, 0.05, 0.3, 0x222222, 0, -0.95, -0.05); };
  if (name === 'slideshow') SCR((c2) => { const w = 512, h = 285; c2.fillStyle = '#9fd3ff'; c2.fillRect(0, 0, w, h); c2.fillStyle = '#5fae4a'; c2.fillRect(0, 200, w, 85); c2.fillStyle = '#3a3a40'; c2.fillRect(330, 60, 12, 150); c2.fillStyle = '#2f64d8'; c2.fillRect(300, 50, 120, 40); c2.fillStyle = '#fff'; c2.font = "20px 'Archivo Black'"; c2.fillText('BUS', 335, 78);
    for (const [x, col, sk] of [[150, '#2f64d8', '#c99063'], [215, '#d8342c', '#8d5a3b']]) { c2.fillStyle = sk; c2.fillRect(x, 95, 44, 44); c2.fillStyle = col; c2.fillRect(x - 6, 140, 56, 60); c2.fillStyle = '#222'; c2.fillRect(x + 10, 110, 6, 8); c2.fillRect(x + 28, 110, 6, 8); }
    c2.fillStyle = 'rgba(0,0,0,0.6)'; c2.fillRect(0, 0, w, 44); c2.fillStyle = '#fff'; c2.font = "26px 'Archivo Black'"; c2.textAlign = 'center'; c2.fillText('SLIDE 40: US AT THE BUS STOP ♥', w / 2, 32); });
  if (name === 'tvRom') SCR((c2) => { const w = 512, h = 285; const gr = c2.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff9ad0'); gr.addColorStop(1, '#ff4f6a'); c2.fillStyle = gr; c2.fillRect(0, 0, w, h); c2.fillStyle = '#ffe0f0'; for (let i = 0; i < 14; i++) { const x = (i * 97) % w, y = (i * 61) % h; c2.font = "30px serif"; c2.fillText('♥', x, y); } c2.fillStyle = '#3a1020'; c2.fillRect(170, 120, 60, 120); c2.fillRect(280, 120, 60, 120); c2.beginPath(); c2.arc(200, 100, 32, 0, 7); c2.arc(310, 100, 32, 0, 7); c2.fill(); c2.fillStyle = '#fff'; c2.font = "28px 'Archivo Black'"; c2.textAlign = 'center'; c2.fillText('THE NOTEBOOK 4', w / 2, 270); });
  if (name === 'popcorn') { CY(0.13, 0.1, 0.26, 0xffffff, 0, 0.13, 0); for (let i = 0; i < 4; i++) { const m = CY(0.131, 0.101, 0.26, 0xd8342c); m.scale.set(0.3, 1, 0.3); m.position.set(Math.cos(i * 1.57) * 0.09, 0.13, Math.sin(i * 1.57) * 0.09); } for (let i = 0; i < 10; i++) SP(0.04, 0xfff0b0, Math.cos(i * 2.4) * 0.07, 0.28 + (i % 3) * 0.03, Math.sin(i * 2.4) * 0.07); }
  if (name === 'balloonP' || name === 'balloonY' || name === 'balloonB') { const c = { balloonP: 0xff4fb3, balloonY: 0xffcf3a, balloonB: 0x4fa3ff }[name]; const m = SP(0.2, c, 0, 0, 0); m.scale.y = 1.2; B(0.01, 0.9, 0.01, 0xffffff, 0, -0.68, 0); }
  if (name === 'banner') { PL(2.6, 0.5, TXT('HAPPY BIRTHDAY!', '#fff', '#ff4fb3', 0.7), 0, 0, 0, 0.2, 512); }
  if (name === 'bdaycake') { CY(0.3, 0.3, 0.3, 0xf2d0e0, 0, 0.15, 0); CY(0.31, 0.31, 0.05, 0xe86fa8, 0, 0.3, 0); for (let i = 0; i < 5; i++) { const a = i * 1.26; CY(0.015, 0.015, 0.12, [0x4fa3ff, 0xffcf3a, 0x3aa860][i % 3], Math.cos(a) * 0.18, 0.39, Math.sin(a) * 0.18); SP(0.02, 0xffb030, Math.cos(a) * 0.18, 0.47, Math.sin(a) * 0.18, 3); } }
  if (name === 'locker') { for (let i = 0; i < 6; i++) { B(0.55, 1.9, 0.5, 0x2f64d8, i * 0.58, 0.95, 0); B(0.3, 0.03, 0.01, 0x1c3f8f, i * 0.58, 1.6, 0.255); B(0.3, 0.03, 0.01, 0x1c3f8f, i * 0.58, 1.52, 0.255); B(0.05, 0.12, 0.03, 0xcccccc, i * 0.58 + 0.18, 1.0, 0.26); } }
  if (name === 'sandwich') { B(0.3, 0.05, 0.3, 0xe8c27a, 0, 0.025, 0); B(0.31, 0.03, 0.31, 0x5fae4a, 0, 0.065, 0); B(0.3, 0.03, 0.3, 0xd84a3a, 0, 0.09, 0); B(0.3, 0.05, 0.3, 0xe8c27a, 0, 0.13, 0); const l = B(0.18, 0.12, 0.01, 0xfff4e0, 0.05, 0.18, 0.05); l.rotation.z = 0.3; B(0.05, 0.04, 0.012, 0xff4fb3, 0.05, 0.18, 0.056); }
  if (name === 'trophy') { CY(0.12, 0.07, 0.2, 0xffc83a, 0, 0.32, 0, 0.3); CY(0.03, 0.03, 0.12, 0xffc83a, 0, 0.16, 0, 0.3); B(0.22, 0.1, 0.22, 0x3a2418, 0, 0.05, 0); }
  if (name === 'hoop') { B(1.2, 0.8, 0.06, 0xffffff, 0, 3.0, 0); B(0.4, 0.3, 0.065, 0xd8342c, 0, 2.85, 0.001); const r = mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 24), mat(0xff6a1a)); r.rotation.x = Math.PI / 2; r.position.set(0, 2.62, 0.28); g.add(r); B(0.12, 3.0, 0.12, 0x555555, 0, 1.5, -0.2); }
  if (name === 'ball') { SP(0.12, 0xff7a1a, 0, 0.12, 0); }
  if (name === 'arch') { for (const x of [-0.9, 0.9]) B(0.12, 2.4, 0.12, 0xffffff, x, 1.2, 0); B(1.95, 0.12, 0.14, 0xffffff, 0, 2.4, 0); for (let i = 0; i < 16; i++) { const a = i / 15; const x = -0.95 + a * 1.9; SP(0.09, [0xff9ad0, 0xffffff, 0xff4f6a][i % 3], x, 2.48 + Math.sin(a * Math.PI) * 0.05, 0.05); } for (let i = 0; i < 6; i++) for (const x of [-0.92, 0.92]) SP(0.08, [0xff9ad0, 0xffffff][i % 2], x, 0.6 + i * 0.3, 0.06); }
  if (name === 'micstand') { CY(0.12, 0.14, 0.03, 0x222222, 0, 0.015, 0); CY(0.015, 0.015, 1.4, 0x333333, 0, 0.7, 0); SP(0.05, 0x444444, 0, 1.45, 0.03); }
  if (name === 'tissues') { B(0.24, 0.12, 0.14, 0x9ad0ff, 0, 0.06, 0); B(0.08, 0.08, 0.02, 0xffffff, 0, 0.15, 0); }
  if (name === 'plant') { CY(0.2, 0.15, 0.35, 0xb5651d, 0, 0.175, 0); SP(0.32, 0x3aa860, 0, 0.62, 0); SP(0.22, 0x4fbf70, 0.12, 0.85, 0.05); }
  if (name === 'bench') { B(1.4, 0.08, 0.45, 0x8a5a32, 0, 0.45, 0); for (const x of [-0.6, 0.6]) B(0.08, 0.45, 0.4, 0x444444, x, 0.22, 0); }
  if (name === 'door') { B(1.0, 2.1, 0.06, 0xb07a4a, 0, 1.05, 0); SP(0.05, 0xffc83a, 0.38, 1.0, 0.05); }
  if (name === 'letterFloor') { const l = B(0.3, 0.01, 0.2, 0xfff4e0, 0, 0.005, 0); B(0.08, 0.012, 0.07, 0xff4fb3, 0, 0.006, 0); }
  if (name === 'toast') { for (const x of [-0.09, 0.09]) { B(0.16, 0.18, 0.04, 0xe8b46a, x, 0.12, 0); B(0.13, 0.15, 0.042, 0xf6d9a0, x, 0.11, 0.002); } CY(0.2, 0.19, 0.02, 0xffffff, 0, 0.01, 0); }
  if (name === 'key') { CY(0.06, 0.06, 0.02, 0xffc83a, 0, 0.18, 0, 0.3).rotation.x = Math.PI / 2; B(0.03, 0.16, 0.02, 0xffc83a, 0, 0.06, 0, 0.3); B(0.05, 0.02, 0.02, 0xffc83a, 0.03, 0.0, 0, 0.3); }
  if (name === 'xtree') { CY(0.08, 0.1, 0.3, 0x6b4426, 0, 0.15, 0); for (const [r, y, h] of [[0.75, 0.75, 0.8], [0.58, 1.25, 0.7], [0.4, 1.7, 0.6]]) { const c = mesh(new THREE.ConeGeometry(r, h, 18), mat(0x2e8b4a)); c.position.y = y; c.castShadow = true; g.add(c); }
    for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 0.55 + (i % 8) * 0.17, r = 0.68 - (y - 0.5) * 0.42; SP(0.05, [0xff2f4a, 0xffcf3a, 0x4fa3ff, 0xffffff][i % 4], Math.cos(a) * r, y, Math.sin(a) * r, 1.2); }
    const st = mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshStandardMaterial({ color: 0xffd400, emissive: 0xffd400, emissiveIntensity: 1.5 })); st.position.y = 2.08; g.add(st); }
  if (name === 'gift' || name === 'gift2' || name === 'gift3' || name === 'giftBig') { const [c1, c2, sz] = { gift: [0xd8202a, 0xffcf3a, 0.32], gift2: [0x2e64d8, 0xffffff, 0.26], gift3: [0x2e9e4a, 0xff4fb3, 0.36], giftBig: [0xff4fb3, 0xffcf3a, 0.9] }[name]; B(sz, sz * 0.8, sz, c1, 0, sz * 0.4, 0); B(sz * 0.18, sz * 0.82, sz * 1.02, c2, 0, sz * 0.4, 0); B(sz * 1.02, sz * 0.82, sz * 0.18, c2, 0, sz * 0.4, 0); SP(sz * 0.12, c2, -sz * 0.08, sz * 0.86, 0); SP(sz * 0.12, c2, sz * 0.08, sz * 0.86, 0); }
  if (name === 'candycane') { for (let i = 0; i < 6; i++) B(0.05, 0.07, 0.05, i % 2 ? 0xffffff : 0xd8202a, 0, 0.035 + i * 0.07, 0); const t = mesh(new THREE.TorusGeometry(0.07, 0.025, 8, 16, Math.PI), mat(0xd8202a)); t.position.set(0.07, 0.42, 0); g.add(t); }
  if (name === 'mistletoe') { B(0.01, 0.5, 0.01, 0x2a6a2a, 0, 0.25, 0); for (const [x, z] of [[-0.08, 0], [0.08, 0.02], [0, -0.06]]) { const l = mesh(new THREE.SphereGeometry(0.09, 10, 8), mat(0x3aa860)); l.scale.set(1, 0.4, 0.6); l.position.set(x, 0, z); g.add(l); } SP(0.035, 0xff2f4a, 0, -0.03, 0.05, 0.6); SP(0.035, 0xff2f4a, 0.04, -0.04, 0.02, 0.6); }
  if (name === 'stocking') { B(0.16, 0.34, 0.06, 0xd8202a, 0, 0.17, 0); B(0.22, 0.1, 0.06, 0xd8202a, 0.04, 0.0, 0); B(0.18, 0.08, 0.07, 0xffffff, 0, 0.35, 0); }
  if (name === 'snowman') { SP(0.4, 0xffffff, 0, 0.38, 0); SP(0.3, 0xffffff, 0, 0.95, 0); SP(0.21, 0xffffff, 0, 1.38, 0); const n = mesh(new THREE.ConeGeometry(0.04, 0.2, 10), mat(0xff7a1a)); n.rotation.x = Math.PI / 2; n.position.set(0, 1.38, 0.28); g.add(n); SP(0.03, 0x111111, -0.07, 1.45, 0.18); SP(0.03, 0x111111, 0.07, 1.45, 0.18); }
  if (name === 'socks') { for (const x of [-0.08, 0.08]) { B(0.1, 0.28, 0.08, 0x2e9e4a, x, 0.14, 0); B(0.1, 0.06, 0.16, 0xd8202a, x, 0.03, 0.04); } }
  if (name === 'binoculars') { for (const x of [-0.05, 0.05]) CY(0.035, 0.035, 0.14, 0x222222, x, 0, 0).rotation.x = Math.PI / 2; }
  if (name === 'carKey') { B(0.08, 0.12, 0.03, 0x222222, 0, 0.06, 0); B(0.02, 0.1, 0.01, 0xcccccc, 0, 0.17, 0); }
  if (name === 'car') { B(1.6, 0.4, 0.8, 0xd8202a, 0, 0.35, 0); B(0.9, 0.35, 0.75, 0xd8202a, -0.1, 0.72, 0); B(0.85, 0.28, 0.77, 0x9fd3ff, -0.1, 0.72, 0); for (const [x, z] of [[-0.55, 0.38], [0.55, 0.38], [-0.55, -0.38], [0.55, -0.38]]) CY(0.17, 0.17, 0.1, 0x111111, x, 0.17, z).rotation.x = Math.PI / 2; const bw = mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 20), mat(0xff4fb3)); bw.position.set(-0.1, 0.98, 0); g.add(bw); }
  if (name === 'photoFrame') { B(0.7, 0.55, 0.04, 0xc99a2e, 0, 0, 0); PL(0.6, 0.45, (c2) => { c2.fillStyle = '#9fd3ff'; c2.fillRect(0, 0, 256, 192); c2.fillStyle = '#3aa860'; c2.fillRect(0, 140, 256, 52); c2.fillStyle = '#5a3a22'; c2.fillRect(150, 60, 18, 90); c2.fillStyle = '#2e8b4a'; c2.beginPath(); c2.arc(159, 60, 45, 0, 7); c2.fill(); c2.fillStyle = '#d8342c'; c2.fillRect(60, 80, 34, 50); c2.fillStyle = '#8d5a3b'; c2.fillRect(63, 55, 28, 26); c2.fillStyle = '#fff'; c2.font = "18px 'Archivo Black'"; c2.fillText('📸', 170, 40); }, 0, 0, 0.022); }
  if (name === 'salad') { CY(0.2, 0.13, 0.12, 0xffffff, 0, 0.06, 0); for (let i = 0; i < 9; i++) SP(0.06, [0x3aa860, 0x6fd06a, 0xd8342c][i % 3], Math.cos(i * 2.3) * 0.1, 0.13 + (i % 2) * 0.03, Math.sin(i * 2.3) * 0.1); }
  if (name === 'listUp') { PL(0.34, 0.44, (c2) => { c2.fillStyle = '#fff8e8'; c2.fillRect(0, 0, 256, 331); c2.fillStyle = '#d8202a'; c2.font = "30px 'Archivo Black'"; c2.textAlign = 'center'; c2.fillText('MY LIST', 128, 50); c2.font = "28px 'Archivo Black'"; c2.fillStyle = '#222'; c2.fillText('AIRPODS', 128, 130); c2.fillText('PS5', 128, 200); c2.strokeStyle = '#d8202a'; c2.lineWidth = 7; c2.beginPath(); c2.moveTo(40, 120); c2.lineTo(216, 120); c2.moveTo(80, 190); c2.lineTo(176, 190); c2.stroke(); c2.fillStyle = '#2e9e4a'; c2.fillText('SOCKS', 128, 270); }, 0, 0, 0); }
  if (name === 'momList') { PL(0.34, 0.44, (c2) => { c2.fillStyle = '#fff0f6'; c2.fillRect(0, 0, 256, 331); c2.fillStyle = '#c2185b'; c2.font = "26px 'Archivo Black'"; c2.textAlign = 'center'; c2.fillText('FOR YOU ♥', 128, 46); c2.font = "18px 'Archivo Black'"; c2.fillText('page 1 of 4', 128, 74); c2.fillStyle = '#222'; c2.font = "24px 'Archivo Black'"; c2.fillText('1. CLEAN ROOM', 128, 135); c2.fillText('2. GET A JOB', 128, 190); c2.fillText('3. CALL GRANDMA', 128, 245); c2.fillText('4. ...', 128, 300); }, 0, 0, 0); }
  if (name === 'textbook') { B(0.32, 0.06, 0.42, 0x2f64d8, 0, 0.03, 0); B(0.3, 0.05, 0.4, 0xffffff, 0.01, 0.03, 0); }
  return g;
}
const SCN = {};
function scene(name) {
  if (SCN[name]) return SCN[name];
  let S;
  if (name === 'couch') S = voxRoom({ night: true }); else if (name === 'couchDay') S = voxRoom({ night: false, wall: 0xd9cbb0 });
  else if (name === 'bedroom') S = voxBedroom({ night: true }); else if (name === 'bedroomDay') S = voxBedroom({ night: false, wall: 0xa9c7e8 });
  else if (name === 'street') S = voxStreet({ seed: 5 }); else if (name === 'streetNight') { S = voxStreet({ seed: 7, sky: 0x1a2340 }); }
  else if (name === 'kitchen') { S = voxRoom({ night: false, wall: 0xe7d6a8, couch: 0x6b4426 }); S.couch.visible = false; S.table.visible = false; const t = buildProp('desk'); t.scale.set(1.2, 1, 1.3); t.position.set(0, 0, -0.4); S.scene.add(t); }
  else if (name === 'office' || name === 'class') { S = voxRoom({ night: false, wall: name === 'class' ? 0xe8e0c8 : 0xc9d3dc, couch: 0x555555 }); S.couch.visible = false; S.table.visible = false; if (name === 'class') { const b = buildProp('board'); b.position.set(0, 1.7, -2.45); S.scene.add(b); } }
  else if (name === 'xmas') {
    S = voxRoom({ night: false, wall: 0xe8d8c0, couch: 0x8a2a2a }); const sc = S.scene; const add = (p, x, y, z, ry = 0, s2 = 1) => { const o = buildProp(p); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s2); sc.add(o); return o; };
    add('xtree', -2.0, 0, -1.6, 0, 1.1); add('gift', -1.6, 0, -1.0); add('gift2', -2.3, 0, -0.9); add('gift3', -1.9, 0, -0.6, 0.4); add('stocking', 1.4, 1.5, -2.38); add('stocking', 1.8, 1.5, -2.38);
    for (let i = 0; i < 18; i++) { const l = mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshStandardMaterial({ color: [0xff2f4a, 0xffcf3a, 0x4fa3ff, 0x3aa860][i % 4], emissive: [0xff2f4a, 0xffcf3a, 0x4fa3ff, 0x3aa860][i % 4], emissiveIntensity: 2 })); l.position.set(-2.8 + i * 0.33, 2.7 + Math.sin(i * 0.9) * 0.08, -2.42); sc.add(l); }
    sc.traverse(m => { if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; } });
  }
  else if (name === 'beach') {
    S = voxStreet({ seed: 5, sky: 0x8fd3ff }); const sc = S.scene; sc.children.filter(o => o.isMesh && ((o.position.x === 5 && o.position.y === 0) || (o.position.x === 0 && o.position.y === 0 && o.position.z === 0) || o.position.x === -9)).forEach(o => o.visible = false);
    const sand = mesh(new THREE.PlaneGeometry(40, 40), mat(0xf2d8a0)); sand.rotation.x = -Math.PI / 2; sand.position.y = 0.012; sand.receiveShadow = true; sc.add(sand);
    sc.traverse(o => { if (o.isMesh && o.material && o.material.color && o !== sand) { const c = o.material.color; if (c.g > c.r * 1.15 && c.g > c.b && o.position.y < 1.5) o.visible = false; } });
    const sea = mesh(new THREE.PlaneGeometry(60, 20), new THREE.MeshStandardMaterial({ color: 0x2f9fd8, emissive: 0x1a6fa8, emissiveIntensity: 0.3 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.0, -14); sc.add(sea);
    const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8), mat(0xffffff)); pole.position.set(-1.3, 1.1, -0.8); sc.add(pole); const um = mesh(new THREE.ConeGeometry(1.0, 0.45, 12), mat(0xff4f6a)); um.position.set(-1.3, 2.25, -0.8); um.castShadow = true; sc.add(um);
  }
  else if (name === 'snow' || name === 'snowNight') {
    S = voxStreet({ seed: 7, sky: name === 'snow' ? 0xcfe3f5 : 0x1a2440 }); const sc = S.scene;
    sc.traverse(o => { if (o.isMesh && o.material && o.material.color && o.position.y < 0.05 && o.geometry.type.includes('Plane') === false) { const c = o.material.color; if (c.g > c.r && c.g > c.b) { o.material = o.material.clone(); o.material.color.set(0xf4f8ff); } } });
    const gr = mesh(new THREE.PlaneGeometry(40, 40), mat(0xf4f8ff)); gr.rotation.x = -Math.PI / 2; gr.position.y = -0.09; gr.receiveShadow = true; sc.add(gr);
    const o = buildProp('snowman'); o.position.set(1.8, 0, -1.8); sc.add(o);
    const N = 500, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 12; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 10; }
    const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const pts = new THREE.Points(gm, new THREE.PointsMaterial({ color: 0xffffff, size: 0.06 })); sc.add(pts); S.snowPts = pts; S.snowBase = pos.slice();
    if (name === 'snowNight') { if (S.hemi) S.hemi.intensity *= 0.5; if (S.key) S.key.intensity *= 0.5; }
  }
  else if (['mall', 'hallway', 'restaurant', 'court', 'stage', 'party', 'livingDay'].includes(name)) {
    const cfg = { mall: { night: false, wall: 0xf4efe6 }, hallway: { night: false, wall: 0xe8e0c8 }, restaurant: { night: true, wall: 0x5a2a2a }, court: { night: false, wall: 0x9aa4b0 }, stage: { night: true, wall: 0x1a1020 }, party: { night: false, wall: 0xffd6e8 }, livingDay: { night: false, wall: 0xd9cbb0 } }[name];
    S = voxRoom({ ...cfg, couch: 0x2d3f8f }); const sc = S.scene; if (name !== 'livingDay') { S.couch.visible = false; S.table.visible = false; }
    const add = (p, x, y, z, ry = 0, s2 = 1) => { const o = buildProp(p); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s2); sc.add(o); return o; };
    const flat = (w, d, col, y = 0.004, x = 0, z = 0) => { const m = mesh(new THREE.PlaneGeometry(w, d), mat(col)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; sc.add(m); return m; };
    sc.traverse(o => { if (o.isMesh && o.geometry.type === 'PlaneGeometry' && Math.abs(o.position.z + 2.48) < 0.05) o.visible = name === 'livingDay'; }); // hide window+poster
    if (name === 'mall') { sc.background = new THREE.Color(0xf4efe6); const tt = canvasTex(256, 256, (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#e9e4da' : '#d6cfc2'; g.fillRect(x * 64, y * 64, 64, 64); } }); tt.wrapS = tt.wrapT = THREE.RepeatWrapping; tt.repeat.set(6, 6);
      const fl = mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ map: tt })); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.003; fl.receiveShadow = true; sc.add(fl);
      [['SHOES', 0xd8342c, -2.4], ['BOBA ♥', 0xff4fb3, 0], ['GAMES', 0x2f64d8, 2.4]].forEach(([t2, col, x]) => { const st = new THREE.Group(); const f = box(2.1, 2.4, 0.2, mat(col)); f.position.y = 1.2; st.add(f); const gl = mesh(new THREE.PlaneGeometry(1.8, 1.6), new THREE.MeshStandardMaterial({ color: 0xbfe4ff, emissive: 0x8fc8ff, emissiveIntensity: 0.6 })); gl.position.set(0, 1.0, 0.11); st.add(gl);
        const sg = mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (g) => { g.fillStyle = '#111'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff'; g.font = "40px 'Archivo Black'"; g.textAlign = 'center'; g.fillText(t2, 128, 48); }), emissive: 0xffffff, emissiveIntensity: 0.5 })); sg.material.emissiveMap = sg.material.map; sg.position.set(0, 2.15, 0.11); st.add(sg); st.position.set(x, 0, -2.45); sc.add(st); });
      add('plant', -3.0, 0, -1.4); add('plant', 3.0, 0, -1.4); add('bench', -2.2, 0, 0.4, 0.4); add('plant', 2.6, 0, 1.0, 0, 0.8);
      for (let i = 0; i < 5; i++) { const l = mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshStandardMaterial({ color: 0xfff4c0, emissive: 0xfff0b0, emissiveIntensity: 1.5 })); l.position.set(-3 + i * 1.5, 3.2, -1); sc.add(l); }
      S.key.intensity = 2.2; S.hemi.intensity = 1.4; }
    if (name === 'hallway') { const lk = buildProp('locker'); lk.position.set(-1.45, 0, -2.25); sc.add(lk); flat(10, 1.2, 0xcfc6b0, 0.005, 0, 0); }
    if (name === 'restaurant') { for (let i = 0; i < 14; i++) { const l = mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffd080, emissive: 0xffc060, emissiveIntensity: 3 })); l.position.set(-3 + i * 0.46, 2.6 + Math.sin(i * 0.7) * 0.15, -2.4); sc.add(l); } add('plant', -2.4, 0, -1.8); add('plant', 2.4, 0, -1.8); S.lamp.position.set(0, 2.2, 0.2); S.lamp.intensity = 7; }
    if (name === 'court') { flat(10, 10, 0xd9a45a, 0.003); flat(0.08, 6, 0xffffff, 0.006, 0, 0); const r = mesh(new THREE.RingGeometry(0.9, 0.97, 40), mat(0xffffff)); r.rotation.x = -Math.PI / 2; r.position.set(0, 0.007, -1.6); sc.add(r); add('hoop', 0, 0, -2.3); }
    if (name === 'stage') { const st = box(7, 0.4, 3.2, mat(0x6b4426)); st.position.set(0, 0.2, -1.2); st.castShadow = st.receiveShadow = true; sc.add(st);
      for (const [x, w] of [[-3.0, 1.6], [3.0, 1.6]]) { const c2 = box(w, 3.6, 0.2, mat(0xa01a2a)); c2.position.set(x, 2.2, -1.6); sc.add(c2); } const bk = box(7, 3.6, 0.2, mat(0x7a1020)); bk.position.set(0, 2.2, -2.5); sc.add(bk);
      const sp = new THREE.SpotLight(0xfff0d0, 40, 9, 0.45, 0.5, 1.5); sp.position.set(0, 5, 1.5); sp.target.position.set(0, 0.4, -0.8); sp.castShadow = true; sc.add(sp); sc.add(sp.target); S.spot = sp;
      const cone = mesh(new THREE.ConeGeometry(1.1, 4.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.08, depthWrite: false })); cone.position.set(0, 2.7, -0.4); cone.rotation.x = -0.2; sc.add(cone);
      for (let i = 0; i < 9; i++) { const h2 = box(0.42, 0.42, 0.42, mat([0x2a1b12, 0x1d1410, 0x6a4020, 0xe0b050][i % 4])); h2.position.set(-2.6 + i * 0.65, 0.55 + (i % 2) * 0.05, 1.35 + (i % 2) * 0.25); sc.add(h2); } S.hemi.intensity = 0.35; S.key.intensity = 0.4; S.lamp.intensity = 0; }
    if (name === 'party') { [['balloonP', -2.2, 1.9, -1.9], ['balloonY', -1.6, 2.1, -2.0], ['balloonB', 1.7, 2.0, -1.9], ['balloonP', 2.3, 1.8, -1.8], ['balloonY', 0.9, 2.3, -2.1]].forEach(([p, x, y, z]) => add(p, x, y, z)); add('banner', 0, 2.75, -2.4); const tb = buildProp('desk'); tb.position.set(0, 0, -1.4); sc.add(tb); add('bdaycake', 0, 0.78, -1.4); }
    sc.traverse(m => { if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; } });
  }
  else if (name === 'wedding') {
    S = voxStreet({ seed: 11, sky: 0xbfe4ff }); const sc = S.scene; sc.children.filter(o => o.isMesh && ((o.position.x === 5 && o.position.y === 0) || (o.position.x === 0 && o.position.y === 0 && o.position.z === 0) || o.position.x === -9)).forEach(o => o.visible = false);
    const add = (p, x, y, z, ry = 0) => { const o = buildProp(p); o.position.set(x, y, z); o.rotation.y = ry; sc.add(o); return o; };
    add('arch', 0, 0, -1.6); const run = mesh(new THREE.PlaneGeometry(1.0, 8), mat(0xffffff)); run.rotation.x = -Math.PI / 2; run.position.set(0, 0.01, 2); sc.add(run);
    for (let r = 0; r < 4; r++) for (const x of [-1.2, -1.75, 1.2, 1.75]) add('chairW', x, 0, 1.0 + r * 0.9, Math.PI);
    for (let i = 0; i < 10; i++) { const p = mesh(new THREE.SphereGeometry(0.06, 8, 6), mat(0xff9ad0)); p.position.set(Math.sin(i * 3.1) * 0.4, 0.02, 0.5 + i * 0.5); sc.add(p); }
    sc.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  }
  else if (name === 'gym') { S = voxRoom({ night: false, wall: 0x9aa4b0, couch: 0x333333 }); S.couch.visible = false; S.table.visible = false; }
  SCN[name] = S; return S;
}
const POOL = {};
function guy(key, slot) { const k = key + '#' + slot; if (POOL[k]) return POOL[k]; const [kb, of] = key.split('@'); const o = of ? { ...CASTS[kb], hoodie: CASTS[of].hoodie, pants: CASTS[of].pants || CASTS[kb].pants } : (CASTS[kb] || CASTS.GUY); const g = makeVox(o); g.scaleBase = o.scale || 1; g.phone = makePhone(); g.armR.tip.add(g.phone); g.phone.rotation.set(-0.5, Math.PI, 0); POOL[k] = g; return g; }
// ================= director: shots per narration, pose blending, movement =================
const JT = g => [[g.armL.sh.rotation, 'x'], [g.armL.sh.rotation, 'y'], [g.armL.sh.rotation, 'z'], [g.armL.el.rotation, 'x'], [g.armR.sh.rotation, 'x'], [g.armR.sh.rotation, 'y'], [g.armR.sh.rotation, 'z'], [g.armR.el.rotation, 'x'],
  [g.legL.hp.rotation, 'x'], [g.legL.hp.rotation, 'z'], [g.legL.kn.rotation, 'x'], [g.legR.hp.rotation, 'x'], [g.legR.hp.rotation, 'z'], [g.legR.kn.rotation, 'x'], [g.hips.position, 'y'], [g.hips.rotation, 'x'], [g.hips.rotation, 'z'],
  [g.torso.rotation, 'x'], [g.torso.rotation, 'y'], [g.torso.rotation, 'z'], [g.head.rotation, 'x'], [g.head.rotation, 'y'], [g.head.rotation, 'z'], [g.root.rotation, 'x'], [g.root.rotation, 'z'], [g, '_dy']];
const snap = g => JT(g).map(([o, k]) => o[k] || 0);
const setSnap = (g, a) => JT(g).forEach(([o, k], i) => { o[k] = a[i]; });
const PHONEP = new Set(['phone', 'sitphone', 'liephone', 'film', 'sitfilm']);
function applyPose(g, p, t, c = {}) {
  g.reset(); g._dy = 0; const A = g.armL, R = g.armR, sd = c.side || 1;
  const sitP = ['sit', 'sitphone', 'type', 'guitar', 'sitcry', 'sitsleep', 'write', 'sitread', 'sitfilm', 'sitlean', 'siteat', 'sitclap'];
  if (sitP.includes(p)) g.sit();
  switch (p) {
    case 'phone': case 'sitphone': g.phonePose(-1); g.head.rotation.x = 0.22; break;
    case 'lie': case 'liephone': case 'liesleep': g.root.rotation.x = -Math.PI / 2; if (p === 'liephone') { R.sh.rotation.x = -1.6; R.el.rotation.x = -1.3; } break;
    case 'lift': case 'cheer': A.sh.rotation.z = 2.8; R.sh.rotation.z = -2.8; if (p === 'cheer') { g._dy = Math.abs(Math.sin(t * 7)) * 0.15; A.sh.rotation.z += Math.sin(t * 7) * 0.2; R.sh.rotation.z -= Math.sin(t * 7) * 0.2; } break;
    case 'point': R.sh.rotation.x = -1.5; R.sh.rotation.z = 0.3; break;
    case 'facepalm': R.sh.rotation.x = -2.3; R.el.rotation.x = -1.6; g.head.rotation.x = 0.25; break;
    case 'shrug': A.sh.rotation.z = 0.9; R.sh.rotation.z = -0.9; A.el.rotation.x = -1.2; R.el.rotation.x = -1.2; g.head.rotation.z = 0.12; break;
    case 'type': A.sh.rotation.x = -1.0; R.sh.rotation.x = -1.0; A.el.rotation.x = -0.6 + Math.sin(t * 30) * 0.08; R.el.rotation.x = -0.6 + Math.cos(t * 30) * 0.08; g.head.rotation.x = 0.2; break;
    case 'write': R.sh.rotation.x = -0.9; R.el.rotation.x = -0.7 + Math.sin(t * 9) * 0.1; R.sh.rotation.y = Math.sin(t * 4) * 0.1; A.sh.rotation.x = -0.8; A.el.rotation.x = -0.6; g.head.rotation.x = 0.35; g.torso.rotation.x = 0.15; break;
    case 'hug': A.sh.rotation.x = -1.3; R.sh.rotation.x = -1.3; A.sh.rotation.z = -0.5; R.sh.rotation.z = 0.5; A.el.rotation.x = -0.4; R.el.rotation.x = -0.4; break;
    case 'holdL': A.sh.rotation.z = 0.45; break; case 'holdR': R.sh.rotation.z = -0.45; break;
    case 'holdhand': (sd > 0 ? A : R).sh.rotation.z = sd > 0 ? 0.32 : -0.32; break;
    case 'give': R.sh.rotation.x = -1.25; A.sh.rotation.x = -1.25; A.el.rotation.x = -0.2; R.el.rotation.x = -0.2; break;
    case 'read': case 'sitread': A.sh.rotation.x = -1.1; R.sh.rotation.x = -1.1; A.sh.rotation.z = -0.25; R.sh.rotation.z = 0.25; A.el.rotation.x = -0.8; R.el.rotation.x = -0.8; g.head.rotation.x = 0.28; break;
    case 'kneel': g.legR.hp.rotation.x = -1.5; g.legR.kn.rotation.x = 1.5; g.legL.hp.rotation.x = 0.1; g.legL.kn.rotation.x = 1.4; g.hips.position.y = 0.45; R.sh.rotation.x = -1.3; A.sh.rotation.x = -1.1; g.head.rotation.x = -0.15; break;
    case 'guitar': R.sh.rotation.x = -0.6; R.el.rotation.x = -0.8 + Math.sin(t * 14) * 0.15; A.sh.rotation.x = -1.0; A.sh.rotation.z = -0.4; g.head.rotation.z = Math.sin(t * 2) * 0.1; break;
    case 'shake': g.root.position.x += Math.sin(t * 40) * 0.02; break;
    case 'sixseven': { const k = Math.sin(t * 9); A.sh.rotation.z = 0.55; R.sh.rotation.z = -0.55; A.el.rotation.x = -1.3 + 0.4 * k; R.el.rotation.x = -1.3 - 0.4 * k; g.head.rotation.z = 0.08 * k; break; }
    case 'wave': R.sh.rotation.z = -2.5 + Math.sin(t * 11) * 0.3; R.el.rotation.x = -0.2; break;
    case 'wave2': R.sh.rotation.z = -2.5 + Math.sin(t * 11) * 0.3; A.sh.rotation.z = 2.5 - Math.sin(t * 11) * 0.3; break;
    case 'clap': case 'sitclap': { const q = Math.abs(Math.sin(t * 9)); A.sh.rotation.x = -1.2; R.sh.rotation.x = -1.2; A.sh.rotation.y = -0.45 + q * 0.35; R.sh.rotation.y = 0.45 - q * 0.35; A.el.rotation.x = -0.5; R.el.rotation.x = -0.5; break; }
    case 'cry': case 'sitcry': A.sh.rotation.x = -2.2; R.sh.rotation.x = -2.2; A.el.rotation.x = -1.5; R.el.rotation.x = -1.5; A.sh.rotation.z = -0.2; R.sh.rotation.z = 0.2; g.head.rotation.x = 0.3 + Math.sin(t * 12) * 0.04; g.torso.rotation.x = 0.15 + Math.sin(t * 12) * 0.03; break;
    case 'sad': g.head.rotation.x = 0.4; g.torso.rotation.x = 0.18; A.sh.rotation.z = 0.05; R.sh.rotation.z = -0.05; break;
    case 'sneeze': { const q = (t * 0.8) % 1.6; const s = q < 0.5 ? -0.35 * ease(q / 0.5) : q < 0.62 ? -0.35 + 0.95 * ((q - 0.5) / 0.12) : 0.6 * (1 - ease(clamp((q - 0.62) / 0.6))); g.head.rotation.x = s; g.torso.rotation.x = s * 0.5; R.sh.rotation.x = -2.0; R.el.rotation.x = -1.5; break; }
    case 'hop': g.legL.hp.rotation.x = -1.0; g.legL.kn.rotation.x = 1.8; A.sh.rotation.x = -0.9; A.el.rotation.x = -0.6; R.sh.rotation.z = -1.4 + Math.sin(t * 9) * 0.3; g._dy = Math.abs(Math.sin(t * 8)) * 0.16; g.torso.rotation.x = 0.2; g.root.rotation.z = Math.sin(t * 8) * 0.06; break;
    case 'sleep': case 'sitsleep': g.head.rotation.z = 0.35 * sd; g.head.rotation.x = 0.25; g.torso.rotation.z = 0.08 * sd; break;
    case 'lean': case 'sitlean': g.torso.rotation.z = 0.32 * sd; g.head.rotation.z = 0.45 * sd; g.head.rotation.x = 0.1; break;
    case 'film': case 'sitfilm': R.sh.rotation.x = -1.55; R.el.rotation.x = -0.55; A.sh.rotation.x = -1.45; A.sh.rotation.y = -0.35; A.el.rotation.x = -0.6; break;
    case 'dance': A.sh.rotation.z = 2.3 + Math.sin(t * 8) * 0.5; R.sh.rotation.z = -2.3 + Math.sin(t * 8 + 1.5) * 0.5; g.hips.rotation.z = Math.sin(t * 8) * 0.12; g._dy = Math.abs(Math.sin(t * 8)) * 0.06; break;
    case 'proud': g.torso.rotation.x = -0.12; g.head.rotation.x = -0.2; A.sh.rotation.z = 0.75; R.sh.rotation.z = -0.75; A.el.rotation.x = -1.5; R.el.rotation.x = -1.5; break;
    case 'jump': { const q = Math.abs(Math.sin(t * 5)); g._dy = q * 0.35; A.sh.rotation.z = 2.6; R.sh.rotation.z = -2.6; g.legL.kn.rotation.x = g.legR.kn.rotation.x = (1 - q) * 0.6; break; }
    case 'think': R.sh.rotation.x = -2.0; R.el.rotation.x = -2.0; A.sh.rotation.x = -0.7; A.el.rotation.x = -1.3; g.head.rotation.z = 0.15; g.head.rotation.x = -0.1; break;
    case 'eat': case 'siteat': R.sh.rotation.x = -1.7 - Math.max(0, Math.sin(t * 5)) * 0.5; R.el.rotation.x = -1.5; g.head.rotation.x = 0.1; break;
    case 'stretch': A.sh.rotation.z = 2.9; R.sh.rotation.z = -2.9; g.torso.rotation.x = -0.15; g.head.rotation.x = -0.25; break;
    case 'look': g.head.rotation.y = 0.6 * sd; g.torso.rotation.y = 0.15 * sd; break;
    case 'talk': R.sh.rotation.x = -0.6 - Math.sin(t * 3) * 0.2; R.el.rotation.x = -0.9; R.sh.rotation.z = 0.2; A.sh.rotation.x = -0.4 - Math.cos(t * 2.6) * 0.15; A.el.rotation.x = -0.8; break;
  }
}
const HAT = {};
function wear(g, kind) {
  g.wear = g.wear || {}; for (const k in g.wear) g.wear[k].visible = false; if (!kind) return;
  if (kind.includes('+')) { kind.split('+').forEach(k => { wear1(g, k); }); return; }
  wear1(g, kind);
}
function wear1(g, kind) {
  if (!g.wear[kind]) { const w = new THREE.Group(); const B = (a, b, c2, col, x, y, z, em) => { const m = box(a, b, c2, em ? new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: em }) : mat(col)); m.position.set(x, y, z); m.castShadow = true; w.add(m); return m; };
    if (kind === 'crown') { B(0.46, 0.12, 0.46, 0xffc83a, 0, 0.56, 0, 0.25); for (const [x, z] of [[-0.18, 0.18], [0.18, 0.18], [0, 0.2], [-0.18, -0.18], [0.18, -0.18]]) B(0.08, 0.14, 0.08, 0xffc83a, x, 0.68, z, 0.25); B(0.07, 0.07, 0.03, 0xff3a6a, 0, 0.57, 0.24, 0.6); }
    if (kind === 'party') { const cone = mesh(new THREE.ConeGeometry(0.15, 0.34, 16), mat(0xff4fb3)); cone.position.set(0.06, 0.78, 0); cone.rotation.z = -0.2; cone.castShadow = true; w.add(cone); const ball = mesh(new THREE.SphereGeometry(0.05, 10, 8), mat(0xffe14a)); ball.position.set(0.1, 0.96, 0); w.add(ball); }
    if (kind === 'santa' || kind === 'elf') { const col = kind === 'santa' ? 0xd8202a : 0x2e9e4a; const cone = mesh(new THREE.ConeGeometry(0.26, 0.42, 20), mat(col)); cone.position.set(0, 0.76, -0.02); cone.rotation.z = kind === 'elf' ? 0.25 : -0.35; cone.castShadow = true; w.add(cone); const brim = mesh(new THREE.TorusGeometry(0.25, 0.06, 10, 24), mat(0xffffff)); brim.rotation.x = Math.PI / 2; brim.position.set(0, 0.57, -0.02); w.add(brim); const pom = mesh(new THREE.SphereGeometry(0.07, 12, 10), mat(kind === 'santa' ? 0xffffff : 0xffcf3a)); pom.position.set(kind === 'elf' ? -0.1 : 0.12, 0.95, -0.02); w.add(pom); }
    if (kind === 'beard') { const bd = box(0.44, 0.13, 0.08, mat(0xffffff), 0, 0.45); bd.position.set(0, 0.1, 0.26); w.add(bd); const bd2 = box(0.28, 0.1, 0.07, mat(0xffffff), 0, 0.45); bd2.position.set(0, 0.0, 0.25); w.add(bd2); }
    if (kind === 'belly' || kind === 'bellyXL') { const k = kind === 'bellyXL' ? 1.35 : 1; const bm = mesh(new THREE.SphereGeometry(0.25, 28, 20), g.body.material); bm.scale.set(1.0 * k, 0.92 * k, 0.75 * k); bm.position.set(0, 0.2, 0.1 + 0.07 * k); bm.castShadow = true; w.add(bm); w.userData.torso = 1; }
    if (kind === 'tie') { B(0.2, 0.22, 0.03, 0xffffff, 0, -0.16, 0.16); B(0.07, 0.3, 0.04, 0xd8342c, 0, -0.24, 0.17); }
    (w.userData.torso ? g.torso : g.head).add(w); g.wear[kind] = w; }
  g.wear[kind].visible = true;
}
function wordAt(b, key) { const [w0, occ] = key.split('#'); let n = +(occ || 1); for (const l of b.lines) for (const w of (l.words || [])) { if (w.w.toLowerCase().replace(/[^a-z0-9']/g, '').startsWith(w0)) { if (--n === 0) return w.t; } } return null; }
export function story(TL, ST) {
  setStyle(ST.style);
  const LINES = TL.tl.filter(x => x.type === 'line');
  const beatLines = i => LINES.filter(l => l.beat === i);
  const B = ST.beats.map((b, i) => ({ ...b, i, lines: beatLines(i) })).filter(b => b.lines.length);
  B.forEach((b, k) => { b.t0 = b.lines[0].t - (k === 0 ? b.lines[0].t : 0.15); b.t1 = k < B.length - 1 ? B[k + 1].lines[0].t - 0.15 : 999; });
  const at = (b, ref) => { if (typeof ref === 'number') return b.t0 + ref; const w = /^w:([a-z0-9'#]+)([+-][\d.]+)?$/.exec(ref || ''); if (w) { const tw = wordAt(b, w[1]); if (tw == null) console.log('WORD MISSING', w[1]); return (tw ?? b.t0) - 0.1 + (w[2] ? +w[2] : 0); } const m = /^L(\d+)([+-][\d.]+)?$/.exec(ref || 'L0'); const l = b.lines[Math.min(+m[1], b.lines.length - 1)]; return l.t + (m[2] ? +m[2] : 0); };
  const FL = TL.cold && ST.flash ? ST.flash : null;
  if (FL) B[0].t0 = TL.cold;
  // expand beats into shots
  const SH = [];
  B.forEach(b => { const base = { ...b }; delete base.shots; const list = [{ ...base, b, key: String(b.i), t0: b.t0 }];
    (b.shots || []).forEach((s, j) => { const t0 = Math.max(b.t0 + 0.2, at(b, s.at)); list.push({ ...base, ...s, b, key: b.i + '.' + (j + 1), t0 }); });
    list.sort((x, y) => x.t0 - y.t0); list.forEach((s, j) => { s.t1 = j < list.length - 1 ? list[j + 1].t0 : b.t1; }); SH.push(...list.filter(s => s.t1 > s.t0 + 0.05)); });
  const props = {};
  const talkAmt = (who, t) => { const l = LINES.find(l => l.who === who && t > l.t - 0.1 && t < l.end + 0.1); return l ? clamp((t - l.t + 0.1) / 0.25) * clamp((l.end + 0.1 - t) / 0.25) : 0; };
  const talkOf = (who, t) => LINES.some(l => l.who === who && t > l.t && t < l.end) ? Math.abs(Math.sin(t * 15)) * 0.5 : 0;
  const COV = ST.cover ? { ...ST.cover, b: B[B.length - 1], key: 'cover', t0: 0, t1: 99 } : null;
  const shots = () => (window.__cover && COV) ? [['cover', 0, 99]] : (FL ? [['flash', 0, TL.cold]] : []).concat(SH.map(s => [s.key, s.t0, s.t1]));
  const lastPose = c => c.seq && c.seq.length ? c.seq[c.seq.length - 1][1] : (c.pose || 'stand');
  const v3 = new THREE.Vector3();
  function render(n, lt, d, t) {
    if (n === 'flash') { const fb = B.find(x => x.i === (FL.beat ?? B[B.length - 1].i)) || B[B.length - 1]; const end = Math.min(fb.t1, TL.dur - 0.5); const tb = fb.t0 + (end - fb.t0) * (FL.pos ?? 0.6) + lt * 0.4; const s = SH.find(x => x.b === fb && tb >= x.t0 && tb < x.t1) || SH.find(x => x.b === fb); return render(s.key, tb - s.t0, s.t1 - s.t0, tb); }
    const sh = n === 'cover' ? COV : SH.find(x => x.key === n); const b = sh.b; const S = scene(sh.scene); const sc = S.scene; const ix = SH.indexOf(sh); const prevSh = ix > 0 && SH[ix - 1].scene === sh.scene ? SH[ix - 1] : null;
    for (const k in POOL) POOL[k].root.visible = false; for (const k in props) props[k].visible = false;
    if (S.snowPts) { const p = S.snowPts.geometry.attributes.position, b0 = S.snowBase; for (let i = 0; i < p.count; i++) { p.array[i * 3 + 1] = ((b0[i * 3 + 1] - t * 0.6) % 6 + 6) % 6; p.array[i * 3] = b0[i * 3] + Math.sin(t + i) * 0.1; } p.needsUpdate = true; }
    const heads = [];
    (sh.cast || []).forEach((c, idx) => {
      const g = guy(c.c + (c.outfit ? '@' + c.outfit : ''), c.slot ?? idx); if (g.root.parent !== sc) sc.add(g.root); g.root.visible = true; g.phone.visible = false;
      const sc0 = (c.scale ?? 1) * g.scaleBase; let s = sc0; if (c.grow) { const [ta, k1] = c.grow; const q = clamp((t - at(b, ta)) / 0.5); s = sc0 * (1 + (k1 - 1) * (easeOut(q) + Math.sin(q * Math.PI) * 0.1)); } g.root.scale.setScalar(s);
      // movement
      const end = V(...(c.at || [0, 0, 0])); let start = c.from ? V(...c.from) : null; const pvc = prevSh && (prevSh.cast || []).find(x => x.c === c.c && (x.slot ?? -1) === (c.slot ?? -1));
      if (!start && pvc && !c.noMove && c.pose !== 'walk') { const pa = V(...(pvc.at || [0, 0, 0])); if (pa.distanceTo(end) > 0.12) start = pa; }
      let pos = end.clone(), ry = c.ry || 0, walking = false, arrive = sh.t0;
      if (start) { const tm0 = c.moveAt != null ? at(b, c.moveAt) : sh.t0; const dist = start.distanceTo(end); const md = c.moveDur || clamp(dist / 1.3, 0.45, 2.6); const q = clamp((t - tm0) / md);
        const qe = q < 1 ? q * q * (3 - 2 * q) : 1; pos = start.clone().lerp(end, qe); const mry = Math.atan2(end.x - start.x, end.z - start.z); arrive = tm0 + md;
        if (t < tm0) ry = c.ry0 ?? (pvc ? pvc.ry || 0 : mry); else if (q < 1) { walking = true; ry = mry; } else { const k2 = ease(clamp((t - arrive) / 0.35)); let dr = (c.ry || 0) - mry; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); ry = mry + dr * k2; } }
      g.root.position.copy(pos); g.root.rotation.set(0, ry, 0);
      // pose (with blending)
      const seq = [[sh.t0, c.pose || 'stand']].concat((c.seq || []).map(([r, p]) => [at(b, r), p])).sort((a, b2) => a[0] - b2[0]);
      let si = 0; for (let k = 0; k < seq.length; k++) if (t >= seq[k][0]) si = k;
      let cur = seq[si][1], since = seq[si][0], prevP = si > 0 ? seq[si - 1][1] : (pvc ? lastPose(pvc) : null);
      if (start) { if (walking) { cur = 'walk'; prevP = null; } else if (t >= arrive) { if (si === 0) { prevP = 'stand'; since = arrive; } } else { cur = 'stand'; } }
      const blendT = c.blend ?? 0.4; const kb = prevP && prevP !== cur ? ease(clamp((t - since) / blendT)) : 1;
      if (cur === 'walk') { g.reset(); g._dy = 0; g.walk(t, 9); }
      else if (kb < 1) { applyPose(g, prevP, t, c); const A0 = snap(g); applyPose(g, cur, t, c); const B0 = snap(g); setSnap(g, A0.map((a, i) => a + (B0[i] - a) * kb)); }
      else applyPose(g, cur, t, c);
      g.phone.visible = PHONEP.has(kb < 0.5 ? prevP : cur) || !!c.phone;
      if (c.pose === 'walk' && !start) { g.walk(t); g.root.position.z += (c.walk || 0) * lt; g.root.position.x += (c.walkX || 0) * lt; }
      // idle life: breathing, sway, talking gestures
      const lying = g.root.rotation.x < -0.5; const seed = idx * 1.7 + (c.c.length);
      if (!lying && cur !== 'walk') { g.torso.rotation.x += Math.sin(t * 2.2 + seed) * 0.018; g.torso.rotation.z += Math.sin(t * 1.1 + seed) * 0.02; g.head.rotation.y += Math.sin(t * 0.8 + seed) * 0.07; g.head.rotation.z += Math.sin(t * 0.6 + seed) * 0.03;
        g.armL.sh.rotation.z += 0.05 + Math.sin(t * 2.2 + seed) * 0.025; g.armR.sh.rotation.z -= 0.05 + Math.sin(t * 2.2 + seed) * 0.025; }
      const ta = c.voice ? talkAmt(c.voice, t) : 0; if (ta > 0 && !lying) { g.head.rotation.x += Math.sin(t * 8) * 0.05 * ta; if (cur === 'stand' || cur === 'sit') { g.armR.sh.rotation.x += (-0.55 - Math.sin(t * 3.1) * 0.2) * ta; g.armR.el.rotation.x += -0.9 * ta; g.armL.sh.rotation.x += (-0.3 - Math.cos(t * 2.7) * 0.15) * ta; g.armL.el.rotation.x += -0.6 * ta; } }
      g.root.position.y += g._dy || 0;
      wear(g, c.wear);
      g.root.updateMatrixWorld(true);
      // props: in hand, or placed
      if (c.hold) { const key = 'H' + c.hold + '#' + c.c + '#' + (c.slot ?? idx); if (!props[key]) props[key] = buildProp(c.hold); const pr = props[key]; if (pr.parent !== sc) sc.add(pr); pr.visible = true;
        (c.holdL ? g.armL : g.armR).tip.getWorldPosition(v3); const off = c.holdOff || [0, -0.04, 0.02]; pr.position.set(v3.x + Math.sin(ry) * off[2] + off[0], v3.y + off[1], v3.z + Math.cos(ry) * off[2]); pr.rotation.set(0, ry + (c.holdRy || 0), 0); pr.scale.setScalar((c.holdScale || 0.8) * s); }
      if (c.prop) { const key = c.prop + '#' + idx + '#' + sh.key; if (!props[key]) { props[key] = buildProp(c.prop); } const pr = props[key]; if (pr.parent !== sc) sc.add(pr); pr.visible = true; const p = cur;
        if ((p === 'give' || p === 'kneel') && !c.propAt) { const fx = Math.sin(ry), fz = Math.cos(ry); pr.position.set(pos.x + fx * 0.45 * s, (p === 'kneel' ? 0.75 : 1.05) * s, pos.z + fz * 0.45 * s); pr.rotation.set(0, ry, 0); pr.scale.setScalar(c.propScale || 1); }
        else if (p === 'lift') { pr.position.set(pos.x, pos.y + (2.05 + (c.propY || 0)) * s, pos.z); pr.rotation.set(0, 0, 0); pr.scale.setScalar(c.propScale || 1); }
        else { pr.position.set(...(c.propAt || [pos.x, 0, pos.z + 0.6])); pr.rotation.set(0, c.propRy ?? ry, c.propRz || 0); pr.scale.setScalar(c.propScale || 1); } }
      let face = c.face || 'neutral'; for (const [r, f] of [c.face2, c.face3].filter(Boolean)) if (t > at(b, r)) face = f; for (const [r, f] of (c.faces || [])) if (t > at(b, r)) face = f;
      g.face(face, !window.__cover && g.blinkAt(t + idx) && !/sleep|cry|joy|mask/.test(face), c.voice ? talkOf(c.voice, t) : 0);
      const hy = g.root.rotation.x < -0.5 ? 0.35 : (g.hips.position.y < 0.6 ? 1.3 : g.hips.position.y < 0.7 ? 1.15 : 1.62); heads.push(V(g.root.position.x, g.root.position.y + hy * s, g.root.position.z));
    });
    (sh.props || []).forEach((pp, k) => { const key = 'P' + sh.key + '_' + k; if (!props[key]) props[key] = buildProp(pp.p); const pr = props[key]; if (pr.parent !== sc) sc.add(pr); let vis = true; if (pp.show) vis = t >= at(b, pp.show); pr.visible = vis;
      let ps = pp.s || 1; if (pp.show && vis) { const q = clamp((t - at(b, pp.show)) / 0.3); ps *= easeOut(q) * (1 + Math.sin(q * Math.PI) * 0.2); } pr.position.set(...pp.at); if (pp.bob) pr.position.y += Math.sin(t * 3 + k) * pp.bob; pr.rotation.set(pp.rx || 0, (pp.ry || 0) + (pp.spin ? t * pp.spin : 0), 0); pr.scale.setScalar(Math.max(ps, 0.001)); });
    // camera: eased push, slow drift, settle on cut, optional orbit / tween
    const cm = sh.cam || {}; const dd = Math.max(0.6, d); const k = ease(clamp(lt / dd)); const push = cm.push ?? 0.12; const settle = 1 + 0.06 * (1 - easeOut(clamp(lt / 0.5)));
    const drift = V(Math.sin(t * 0.55) * 0.05, Math.sin(t * 0.8 + 1) * 0.03, 0);
    if (cm.pos) { const p0 = V(...cm.pos), lk = V(...cm.look); if (cm.pos2) p0.lerp(V(...cm.pos2), k); if (cm.look2) lk.lerp(V(...cm.look2), k); const dir = p0.clone().sub(lk); p0.copy(lk).add(dir.multiplyScalar((1 - push * k) * settle)).add(drift); L.setCam(p0, lk, cm.fov || 40); }
    else { let tg; if (cm.on === 'all' || cm.on == null && heads.length > 1) { tg = heads.reduce((a, h) => a.add(h), V(0, 0, 0)).multiplyScalar(1 / heads.length); } else tg = heads[cm.on || 0].clone();
      if (cm.off) tg.add(V(...cm.off));
      const dist = { close: 1.9, med: 2.8, wide: 4.6, xwide: 7.5 }[cm.shot || (heads.length > 1 ? 'wide' : 'med')] * (1 - push * k) * (cm.zoom || 1) * settle; let ang = (cm.side || 0) * 0.5 + (cm.orbit || 0) * (k - 0.5);
      const p0 = V(tg.x + Math.sin(ang) * dist, tg.y + 0.08 + dist * (cm.high ?? 0.05), tg.z + Math.cos(ang) * dist).add(drift); const lk = V(tg.x, tg.y - (cm.shot === 'close' ? 0.05 : 0.15 + dist * 0.06), tg.z);
      if (cm.shake && t > at(b, cm.shake)) { const q = t - at(b, cm.shake); p0.x += Math.sin(q * 60) * 0.03 * Math.max(0, 1 - q / 0.8); }
      L.setCam(p0, lk, cm.fov || 40); }
    toonify(sc);
    return sc;
  }
  const CFG = { q1: ST.q1, qHi: ST.qHi, c1: ST.q1, c2: ST.qHi,
    days: B.filter(b => b.day).map(b => ({ t: b.lines[0].t, label: b.day, time: b.time })),
    texts: B.flatMap(b => (b.texts || []).map(x => ({ ...x, t: at(b, x.at || 'L0+0.3'), end: Math.min(b.t1 - 0.05, x.end ? at(b, x.end) : 999) }))),
    cta: { t: LINES.find(l => l.cta)?.t ?? 999, l1: (ST.cta || [])[0], l2: (ST.cta || [])[1], opts: ST.choice } };
  const ov0 = voxOverlay(CFG, TL);
  const HB = B.filter(b => b.hearts).map(b => [b.t0, b.t1]);
  function heart(x, y, sz, a) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#ff4fb3'; ctx.strokeStyle = '#3a0020'; ctx.lineWidth = sz * 0.12; ctx.beginPath(); ctx.moveTo(x, y + sz * 0.3); ctx.bezierCurveTo(x, y, x - sz * 0.5, y, x - sz * 0.5, y + sz * 0.3); ctx.bezierCurveTo(x - sz * 0.5, y + sz * 0.6, x, y + sz * 0.8, x, y + sz); ctx.bezierCurveTo(x, y + sz * 0.8, x + sz * 0.5, y + sz * 0.6, x + sz * 0.5, y + sz * 0.3); ctx.bezierCurveTo(x + sz * 0.5, y, x, y, x, y + sz * 0.3); ctx.fill(); ctx.stroke(); ctx.restore(); }

  function drawCover() {
    const C = ST.cover; let g = ctx.createLinearGradient(0, 0, 0, 980); g.addColorStop(0, 'rgba(0,0,0,0.78)'); g.addColorStop(0.55, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 980);
    g = ctx.createLinearGradient(0, 1380, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)'); ctx.fillStyle = g; ctx.fillRect(0, 1380, W, H - 1380);
    if (C.ring) { const v = V(...C.ring).project(L.cam); const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, r = C.ringR || 120; ctx.save(); ctx.lineWidth = 26; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.9, 0, 0, 7); ctx.stroke(); ctx.lineWidth = 14; ctx.strokeStyle = '#ff2a2a'; ctx.stroke();
      const sd = C.arrowSide || 1; const ax = x + sd * (r + 230), ay = y + (C.arrowDy ?? -170), bx = x + sd * (r * 0.8 + 18), by = y - r * 0.35; const ang = Math.atan2(by - ay, bx - ax);
      for (const [lw, col] of [[34, '#000'], [18, '#ff2a2a']]) { ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2 + sd * 40, (ay + by) / 2 - 60, bx - Math.cos(ang) * 30, by - Math.sin(ang) * 30); ctx.stroke(); const h = lw === 34 ? 62 : 46; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - Math.cos(ang - 0.5) * h, by - Math.sin(ang - 0.5) * h); ctx.lineTo(bx - Math.cos(ang + 0.5) * h, by - Math.sin(ang + 0.5) * h); ctx.closePath(); ctx.fill(); }
      ctx.restore(); }
    for (const [txt, px, py, rot, col] of (C.marks || [])) { ctx.save(); ctx.translate(px, py); ctx.rotate(rot || 0); strokeText(txt, 0, 0, "120px 'Archivo Black'", col || '#ffd400', '#000', 20); ctx.restore(); }
    ctx.save(); ctx.translate(W / 2, C.y || 320); ctx.rotate(C.tilt ?? -0.03); ctx.textAlign = 'center'; let yy = 0;
    C.rows.forEach((r, i) => { let fs = C.fs || 168; ctx.font = `${fs}px 'Archivo Black'`; while (ctx.measureText(r).width > W - 90 && fs > 60) { fs -= 4; ctx.font = `${fs}px 'Archivo Black'`; } strokeText(r, 0, yy, `${fs}px 'Archivo Black'`, i === C.rows.length - 1 ? (C.hi || '#ffd400') : '#ffffff', '#000', fs * 0.18); yy += fs * 1.02; });
    ctx.restore();
    const sub = C.sub || 'WAIT FOR DAY 30'; ctx.font = "62px 'Archivo Black'"; const tw = ctx.measureText(sub).width + 80, px = W / 2 - tw / 2, py = C.subY || 1540;
    ctx.save(); ctx.translate(W / 2, py + 50); ctx.rotate(0.02); ctx.translate(-W / 2, -py - 50); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.roundRect(px - 8, py - 8, tw + 16, 116, 34); ctx.fill(); ctx.fillStyle = C.subBg || '#ff4fb3'; ctx.beginPath(); ctx.roundRect(px, py, tw, 100, 28); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(sub, W / 2, py + 54); ctx.textBaseline = 'alphabetic'; ctx.restore();
  }
  function drawShare(t) {
    const st = TL.dur - 1.9; if (!ST.share || t < st) return; const q = Math.min(1, (t - st) / 0.25), bob = Math.sin((t - st) * 9) * 6 * (1 - Math.min(1, (t - st) / 1.2));
    ctx.save(); ctx.font = "60px 'Archivo Black'"; const tw = ctx.measureText(ST.share).width + 90, x = W / 2 - tw / 2, y = 1470 + bob;
    ctx.globalAlpha = q; ctx.translate(W / 2, y + 55); ctx.scale(0.8 + 0.2 * q, 0.8 + 0.2 * q); ctx.translate(-W / 2, -y - 55);
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.roundRect(x - 8, y - 8, tw + 16, 126, 36); ctx.fill(); ctx.fillStyle = '#ff4fb3'; ctx.beginPath(); ctx.roundRect(x, y, tw, 110, 30); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ST.share, W / 2, y + 58); ctx.restore(); ctx.textBaseline = 'alphabetic';
  }
  const ov = (t, s, lt) => { if (window.__cover && ST.cover) { drawCover(); return; } if (FL && t < TL.cold && !window.__cover) { ctx.fillStyle = `rgba(255,255,255,${0.7 * clamp(1 - t / 0.12)})`; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center'; const rows = FL.rows; rows.forEach((r, i) => { const pop = 1 + 0.2 * clamp(1 - t / 0.12); ctx.save(); ctx.translate(W / 2, 760 + i * 150); ctx.scale(pop, pop); let fs = 150; ctx.font = `${fs}px 'Archivo Black'`; while (ctx.measureText(r).width > W - 80 && fs > 40) { fs -= 4; ctx.font = `${fs}px 'Archivo Black'`; } strokeText(r, 0, 0, `${fs}px 'Archivo Black'`, i === rows.length - 1 ? '#ff4fb3' : '#ffffff', '#000', fs * 0.16); ctx.restore(); }); return; }
    const hb = HB.find(([a, b]) => t >= a && t < b); if (hb && !window.__cover) { for (let i = 0; i < 9; i++) { const ph = ((t - hb[0]) * 0.35 + i / 9) % 1; heart(120 + ((i * 397) % 840), 1700 - ph * 1300, 60 + (i % 3) * 25, Math.sin(ph * Math.PI) * 0.85); } } ov0(t, s, lt); if (!window.__cover) drawShare(t); };
  ov.cover = ov0.cover; L.makeFrame(shots, render, ov);
}
