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
  g.save(); g.translate(64, 72); g.scale(1.22, 1.22); g.translate(-64, -72);
  const eye = blink ? 'closed' : f.eye; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [ex, dir] of [[38, 1], [90, -1]]) {
    const ey = 62;
    if (eye === 'closed') { g.strokeStyle = P; g.lineWidth = 5; g.beginPath(); g.arc(ex, ey - 2, 10, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); continue; }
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
  else if (name === 'gym') { S = voxRoom({ night: false, wall: 0x9aa4b0, couch: 0x333333 }); S.couch.visible = false; S.table.visible = false; }
  SCN[name] = S; return S;
}
const POOL = {};
function guy(key, slot) { const k = key + '#' + slot; if (POOL[k]) return POOL[k]; const o = CASTS[key] || CASTS.GUY; const g = makeVox(o); g.scaleBase = o.scale || 1; g.phone = makePhone(); g.armR.tip.add(g.phone); g.phone.rotation.set(-0.5, Math.PI, 0); POOL[k] = g; return g; }
export function story(TL, ST) {
  setStyle(ST.style);
  const LINES = TL.tl.filter(x => x.type === 'line');
  const beatLines = i => LINES.filter(l => l.beat === i);
  const B = ST.beats.map((b, i) => ({ ...b, i, lines: beatLines(i) })).filter(b => b.lines.length);
  B.forEach((b, k) => { b.t0 = b.lines[0].t - (k === 0 ? b.lines[0].t : 0.15); b.t1 = k < B.length - 1 ? B[k + 1].lines[0].t - 0.15 : 999; });
  const at = (b, ref) => { if (typeof ref === 'number') return b.t0 + ref; const m = /^L(\d+)([+-][\d.]+)?$/.exec(ref || 'L0'); const l = b.lines[Math.min(+m[1], b.lines.length - 1)]; return l.t + (m[2] ? +m[2] : 0); };
  const props = {};
  const talkOf = (who, t) => LINES.some(l => l.who === who && t > l.t && t < l.end) ? Math.abs(Math.sin(t * 15)) * 0.5 : 0;
  const FL = TL.cold && ST.flash ? ST.flash : null;
  if (FL) B[0].t0 = TL.cold;
  const shots = () => (FL ? [['flash', 0, TL.cold]] : []).concat(B.map(b => [String(b.i), b.t0, b.t1]));
  function render(n, lt, d, t) {
    if (n === 'flash') { const fb = B.find(x => x.i === (FL.beat ?? B[B.length - 1].i)) || B[B.length - 1]; const end = Math.min(fb.t1, TL.dur - 0.5); const tb = fb.t0 + (end - fb.t0) * (FL.pos ?? 0.6) + lt * 0.4; return render(String(fb.i), tb - fb.t0, end - fb.t0, tb); }
    const b = B.find(x => String(x.i) === n); const S = scene(b.scene); const sc = S.scene;
    for (const k in POOL) POOL[k].root.visible = false; for (const k in props) props[k].visible = false;
    const heads = [];
    (b.cast || []).forEach((c, idx) => {
      const g = guy(c.c, c.slot || idx); if (g.root.parent !== sc) sc.add(g.root); g.root.visible = true; g.reset(); g.phone.visible = false;
      const sc0 = (c.scale ?? 1) * g.scaleBase; let s = sc0; if (c.grow) { const [ta, k1] = c.grow; const q = clamp((t - at(b, ta)) / 0.35); s = sc0 * (1 + (k1 - 1) * (easeOut(q) + Math.sin(q * Math.PI) * 0.15)); } g.root.scale.setScalar(s);
      g.root.position.set(...(c.at || [0, 0, 0])); g.root.rotation.set(0, c.ry || 0, 0);
      const p = c.pose || 'stand';
      if (p === 'sit' || p === 'sitphone') g.sit(); if (p === 'phone' || p === 'sitphone') { g.phonePose(-1); g.phone.visible = true; g.head.rotation.x = 0.22; }
      if (p === 'lie' || p === 'liephone') { g.root.rotation.set(-Math.PI / 2, 0, 0); if (p === 'liephone') { g.phonePose(-1); g.phone.visible = true; } }
      if (p === 'walk') { g.walk(t); g.root.position.z += (c.walk || 0) * lt; }
      if (p === 'lift' || p === 'cheer') { g.armL.sh.rotation.z = 2.8; g.armR.sh.rotation.z = -2.8; if (p === 'cheer') g.root.position.y += Math.abs(Math.sin(lt * 7)) * 0.15; }
      if (p === 'point') { g.armR.sh.rotation.x = -1.5; g.armR.sh.rotation.z = 0.3; }
      if (p === 'facepalm') { g.armR.sh.rotation.x = -2.3; g.armR.el.rotation.x = -1.6; g.head.rotation.x = 0.25; }
      if (p === 'shrug') { g.armL.sh.rotation.z = 0.9; g.armR.sh.rotation.z = -0.9; g.armL.el.rotation.x = -1.2; g.armR.el.rotation.x = -1.2; }
      if (p === 'type') { g.sit(); g.armL.sh.rotation.x = -1.0; g.armR.sh.rotation.x = -1.0; g.armL.el.rotation.x = -0.6 + Math.sin(t * 30) * 0.08; g.armR.el.rotation.x = -0.6 + Math.cos(t * 30) * 0.08; g.head.rotation.x = 0.2; }
      if (p === 'hug') { g.armL.sh.rotation.x = -1.3; g.armR.sh.rotation.x = -1.3; g.armL.sh.rotation.z = -0.5; g.armR.sh.rotation.z = 0.5; g.armL.el.rotation.x = -0.4; g.armR.el.rotation.x = -0.4; }
      if (p === 'holdL') { g.armL.sh.rotation.z = 0.45; } if (p === 'holdR') { g.armR.sh.rotation.z = -0.45; }
      if (p === 'give') { g.armR.sh.rotation.x = -1.2; g.armL.sh.rotation.x = -1.2; }
      if (p === 'kneel') { g.legR.hp.rotation.x = -1.5; g.legR.kn.rotation.x = 1.5; g.legL.hp.rotation.x = 0.1; g.legL.kn.rotation.x = 1.4; g.hips.position.y = 0.45; g.armR.sh.rotation.x = -1.3; }
      if (p === 'guitar') { g.sit(); g.armR.sh.rotation.x = -0.6; g.armR.el.rotation.x = -0.8 + Math.sin(t * 14) * 0.15; g.armL.sh.rotation.x = -1.0; g.armL.sh.rotation.z = -0.4; }
      if (p === 'shake') { g.root.position.x += Math.sin(t * 40) * 0.02; }
      if (c.prop) { const key = c.prop + '#' + idx + '#' + b.i; if (!props[key]) { props[key] = buildProp(c.prop); } const pr = props[key]; if (pr.parent !== sc) sc.add(pr); pr.visible = true;
        if ((p === 'give' || p === 'kneel') && !c.propAt) { const fx = Math.sin(g.root.rotation.y), fz = Math.cos(g.root.rotation.y); pr.position.set(g.root.position.x + fx * 0.45 * s, (p === 'kneel' ? 0.75 : 1.05) * s, g.root.position.z + fz * 0.45 * s); pr.rotation.set(0, g.root.rotation.y, 0); pr.scale.setScalar(c.propScale || 1); }
        else if (p === 'lift') { pr.position.set(g.root.position.x, g.root.position.y + (2.05 + (c.propY || 0)) * s, g.root.position.z); pr.rotation.set(0, 0, 0); pr.scale.setScalar(c.propScale || 1); }
        else { pr.position.set(...(c.propAt || [g.root.position.x, 0, g.root.position.z + 0.6])); pr.scale.setScalar(c.propScale || 1); } }
      let face = c.face || 'neutral'; if (c.face2 && t > at(b, c.face2[0])) face = c.face2[1]; if (c.face3 && t > at(b, c.face3[0])) face = c.face3[1];
      g.face(face, g.blinkAt(t + idx), c.voice ? talkOf(c.voice, t) : 0);
      const hy = p === 'sit' || p === 'sitphone' || p === 'type' || p === 'guitar' ? 1.3 : p === 'kneel' ? 1.15 : 1.62; heads.push(V(g.root.position.x, g.root.position.y + hy * s, g.root.position.z));
    });
    (b.props || []).forEach((pp, k) => { const key = 'P' + b.i + '_' + k; if (!props[key]) props[key] = buildProp(pp.p); const pr = props[key]; if (pr.parent !== sc) sc.add(pr); pr.visible = true; pr.position.set(...pp.at); pr.rotation.set(0, pp.ry || 0, 0); pr.scale.setScalar(pp.s || 1); });
    // camera
    const cm = b.cam || {}; const k = ease(lt / Math.max(0.5, Math.min(d, 6))); const push = cm.push ?? 0.15;
    if (cm.pos) { const p0 = V(...cm.pos), lk = V(...cm.look); const dir = p0.clone().sub(lk); p0.copy(lk).add(dir.multiplyScalar(1 - push * k)); L.setCam(p0, lk, cm.fov || 40); }
    else { let tg; if (cm.on === 'all' || cm.on == null && heads.length > 1) { tg = heads.reduce((a, h) => a.add(h), V(0, 0, 0)).multiplyScalar(1 / heads.length); } else tg = heads[cm.on || 0].clone();
      const dist = { close: 1.9, med: 2.8, wide: 4.6, xwide: 7.5 }[cm.shot || (heads.length > 1 ? 'wide' : 'med')] * (1 - push * k) * (cm.zoom || 1); const side = cm.side || 0;
      const p0 = V(tg.x + side * dist * 0.5, tg.y + 0.08 + dist * 0.05, tg.z + dist); const lk = V(tg.x, tg.y - (cm.shot === 'close' ? 0.05 : 0.15 + dist * 0.06), tg.z);
      if (cm.shake && t > at(b, cm.shake)) { const q = t - at(b, cm.shake); p0.x += Math.sin(q * 60) * 0.03 * Math.max(0, 1 - q / 0.8); }
      L.setCam(p0, lk, cm.fov || 40); }
    toonify(sc);
    return sc;
  }
  const CFG = { q1: ST.q1, qHi: ST.qHi, c1: ST.q1, c2: ST.qHi,
    days: B.filter(b => b.day).map(b => ({ t: b.lines[0].t, label: b.day, time: b.time })),
    texts: B.flatMap(b => (b.texts || []).map(x => ({ ...x, t: at(b, x.at || 'L0+0.3'), end: Math.min(b.t1 - 0.05, x.end ? at(b, x.end) : 999) }))),
    cta: { t: LINES.find(l => l.cta)?.t ?? 999, l1: ST.cta[0], l2: ST.cta[1], opts: ST.choice } };
  const ov0 = voxOverlay(CFG, TL);
  const HB = B.filter(b => b.hearts).map(b => [b.t0, b.t1]);
  function heart(x, y, sz, a) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#ff4fb3'; ctx.strokeStyle = '#3a0020'; ctx.lineWidth = sz * 0.12; ctx.beginPath(); ctx.moveTo(x, y + sz * 0.3); ctx.bezierCurveTo(x, y, x - sz * 0.5, y, x - sz * 0.5, y + sz * 0.3); ctx.bezierCurveTo(x - sz * 0.5, y + sz * 0.6, x, y + sz * 0.8, x, y + sz); ctx.bezierCurveTo(x, y + sz * 0.8, x + sz * 0.5, y + sz * 0.6, x + sz * 0.5, y + sz * 0.3); ctx.bezierCurveTo(x + sz * 0.5, y, x, y, x, y + sz * 0.3); ctx.fill(); ctx.stroke(); ctx.restore(); }
  const ov = (t, s, lt) => { if (FL && t < TL.cold && !window.__cover) { ctx.fillStyle = `rgba(255,255,255,${0.7 * clamp(1 - t / 0.12)})`; ctx.fillRect(0, 0, W, H); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, W, H); ctx.textAlign = 'center'; const rows = FL.rows; rows.forEach((r, i) => { const pop = 1 + 0.2 * clamp(1 - t / 0.12); ctx.save(); ctx.translate(W / 2, 760 + i * 150); ctx.scale(pop, pop); let fs = 150; ctx.font = `${fs}px 'Archivo Black'`; while (ctx.measureText(r).width > W - 80 && fs > 40) { fs -= 4; ctx.font = `${fs}px 'Archivo Black'`; } strokeText(r, 0, 0, `${fs}px 'Archivo Black'`, i === rows.length - 1 ? '#ff4fb3' : '#ffffff', '#000', fs * 0.16); ctx.restore(); }); return; }
    const hb = HB.find(([a, b]) => t >= a && t < b); if (hb && !window.__cover) { for (let i = 0; i < 9; i++) { const ph = ((t - hb[0]) * 0.35 + i / 9) % 1; heart(120 + ((i * 397) % 840), 1700 - ph * 1300, 60 + (i % 3) * 25, Math.sin(ph * Math.PI) * 0.85); } } ov0(t, s, lt); };
  ov.cover = ov0.cover; L.makeFrame(shots, render, ov);
}
