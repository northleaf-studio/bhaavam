import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/* ---------- small helpers ---------- */
const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + (b - a) * rnd();
function hash(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let r = 0;
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++)
    r += hash(xi + dx, yi + dy, zi + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  return r;
}
function displace(geo, amp, freq, oct = 2) {
  geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let d = 0, a = 1, f = freq;
    for (let o = 0; o < oct; o++) { d += (noise3(v.x * f + 11, v.y * f + 5, v.z * f + 3) - 0.5) * a; a *= 0.5; f *= 2.1; }
    p.setXYZ(i, v.x + n.getX(i) * d * amp, v.y + n.getY(i) * d * amp, v.z + n.getZ(i) * d * amp);
  }
  geo.computeVertexNormals();
  return geo;
}
function planarUV(geo, r, cx = 0, cz = 0) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - cx) / (2 * r) + 0.5; uv[i * 2 + 1] = 0.5 - (p.getZ(i) - cz) / (2 * r); }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

/* ---------- procedural textures ---------- */
const texCache = {};
function canvasTex(key, draw, size = 512, srgb = true) {
  if (texCache[key]) return texCache[key];
  const c = document.createElement("canvas"); c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return (texCache[key] = t);
}
function blotches(g, s, n, cols, rmin, rmax, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * s, y = rnd() * s, r = rr(rmin, rmax) * s, c = cols[(rnd() * cols.length) | 0];
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, c.replace("A", alpha)); gr.addColorStop(1, c.replace("A", 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
}
function speckle(g, s, n, col, size) { g.fillStyle = col; for (let i = 0; i < n; i++) g.fillRect(rnd() * s, rnd() * s, size * rr(.5, 1.5), size * rr(.5, 1.5)); }
const T = {
  crisp: () => canvasTex("crisp", (g, s) => { // golden dosa surface
    g.fillStyle = "#d9a04a"; g.fillRect(0, 0, s, s);
    blotches(g, s, 260, ["rgba(150,80,20,A)", "rgba(120,60,15,A)", "rgba(240,190,110,A)"], .01, .06, .55);
    blotches(g, s, 900, ["rgba(110,55,10,A)"], .002, .01, .7);
    speckle(g, s, 1500, "rgba(255,230,170,.35)", 2);
  }),
  lacy: () => canvasTex("lacy", (g, s) => { // rava dosa
    g.fillStyle = "#e2b468"; g.fillRect(0, 0, s, s);
    blotches(g, s, 500, ["rgba(160,90,25,A)", "rgba(250,215,150,A)"], .005, .03, .6);
    speckle(g, s, 500, "rgba(60,30,10,.6)", 3);
  }),
  lacyAlpha: () => canvasTex("lacyA", (g, s) => {
    g.fillStyle = "#fff"; g.fillRect(0, 0, s, s); g.fillStyle = "#000";
    for (let i = 0; i < 700; i++) { g.beginPath(); g.ellipse(rnd() * s, rnd() * s, rr(2, 9), rr(2, 7), rnd() * 3, 0, TAU); g.fill(); }
  }, 512, false),
  idli: () => canvasTex("idli", (g, s) => {
    g.fillStyle = "#f4f0e4"; g.fillRect(0, 0, s, s);
    blotches(g, s, 300, ["rgba(225,215,190,A)", "rgba(255,255,250,A)"], .01, .05, .6);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(200,188,160,${rr(.2, .6)})`; g.beginPath(); g.arc(rnd() * s, rnd() * s, rr(.6, 2.2), 0, TAU); g.fill(); }
  }),
  fried: () => canvasTex("fried", (g, s) => { // vada / bonda
    g.fillStyle = "#c2802f"; g.fillRect(0, 0, s, s);
    blotches(g, s, 300, ["rgba(130,65,15,A)", "rgba(225,160,70,A)", "rgba(95,45,10,A)"], .01, .05, .6);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${rr(80, 240)},${rr(40, 150)},10,${rr(.2, .6)})`; g.beginPath(); g.arc(rnd() * s, rnd() * s, rr(.5, 2.5), 0, TAU); g.fill(); }
  }),
  puri: () => canvasTex("puri", (g, s) => {
    g.fillStyle = "#e3b462"; g.fillRect(0, 0, s, s);
    blotches(g, s, 220, ["rgba(190,120,40,A)", "rgba(250,220,150,A)"], .02, .08, .6);
  }),
  pesarattu: () => canvasTex("pesa", (g, s) => {
    g.fillStyle = "#a89a4a"; g.fillRect(0, 0, s, s);
    blotches(g, s, 300, ["rgba(110,110,40,A)", "rgba(200,150,60,A)", "rgba(80,60,20,A)"], .01, .05, .6);
    speckle(g, s, 500, "rgba(60,110,40,.8)", 3); speckle(g, s, 300, "rgba(230,230,210,.6)", 3);
  }),
  potato: () => canvasTex("potato", (g, s) => {
    g.fillStyle = "#e0b33c"; g.fillRect(0, 0, s, s);
    blotches(g, s, 200, ["rgba(240,200,80,A)", "rgba(190,140,30,A)"], .02, .07, .7);
    speckle(g, s, 200, "rgba(30,20,10,.8)", 3); speckle(g, s, 120, "rgba(60,120,40,.8)", 5);
  }),
  foam: () => canvasTex("foam", (g, s) => {
    g.fillStyle = "#c9a27a"; g.fillRect(0, 0, s, s);
    blotches(g, s, 400, ["rgba(240,225,205,A)", "rgba(160,110,70,A)"], .01, .06, .7);
    for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(255,250,240,${rr(.2, .6)})`; g.beginPath(); g.arc(rnd() * s, rnd() * s, rr(1, 5), 0, TAU); g.stroke(); }
  }),
  leaf: () => canvasTex("leaf", (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, "#1f5a1c"); gr.addColorStop(.5, "#2c7426"); gr.addColorStop(1, "#1c521a");
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 3) { g.strokeStyle = `rgba(${rnd() < .5 ? "20,70,20" : "120,190,90"},${rr(.08, .25)})`; g.lineWidth = rr(.5, 1.5); g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + rr(-2, 2)); g.stroke(); }
    g.fillStyle = "rgba(190,220,140,.85)"; g.fillRect(0, s / 2 - 3, s, 6);
    blotches(g, s, 40, ["rgba(255,255,220,A)"], .05, .2, .12);
  }),
  hammer: () => canvasTex("hammer", (g, s) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) { const x = rnd() * s, y = rnd() * s, r = rr(4, 14); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  }, 512, false),
  noodle: () => canvasTex("noodle", (g, s) => { g.fillStyle = "#d9a956"; g.fillRect(0, 0, s, s); blotches(g, s, 200, ["rgba(170,100,40,A)", "rgba(240,200,120,A)"], .01, .05, .6); }, 256),
  sauce: (c1, c2, k) => canvasTex("sauce" + k, (g, s) => { g.fillStyle = c1; g.fillRect(0, 0, s, s); blotches(g, s, 260, [c2, "rgba(30,10,5,A)", "rgba(255,180,120,A)"], .01, .06, .45); }),
  liquid: (c1, k, dots) => canvasTex("liq" + k, (g, s) => {
    g.fillStyle = c1; g.fillRect(0, 0, s, s);
    blotches(g, s, 160, ["rgba(255,255,255,A)", "rgba(0,0,0,A)"], .02, .1, .12);
    if (dots) speckle(g, s, 260, dots, 4);
  }),
  smoke: () => canvasTex("smoke", (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, s, s); }, 128),
};
const loader = new THREE.TextureLoader();
const photoCache = {};
function photo(name) {
  if (photoCache[name]) return photoCache[name];
  const t = loader.load(`img/${name}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (photoCache[name] = t);
}

/* ---------- materials ---------- */
const M = {
  brass: () => new THREE.MeshStandardMaterial({ color: 0xa0741f, metalness: 1, roughness: 0.34, bumpMap: T.hammer(), bumpScale: 0.6, envMapIntensity: 0.9 }),
  steel: () => new THREE.MeshStandardMaterial({ color: 0xd6dadd, metalness: 1, roughness: 0.18, envMapIntensity: 1.1 }),
  ceramic: () => new THREE.MeshPhysicalMaterial({ color: 0xf8f6f0, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 }),
  food: (map, o = {}) => new THREE.MeshStandardMaterial({ map, bumpMap: o.bump === false ? null : map, bumpScale: o.bumpScale ?? 1.2, roughness: o.rough ?? 0.75, side: o.side ?? THREE.FrontSide, ...(o.extra || {}) }),
  glossy: (map, color) => new THREE.MeshPhysicalMaterial({ map, color: color ?? 0xffffff, roughness: 0.35, clearcoat: 0.45, clearcoatRoughness: 0.35, bumpMap: map, bumpScale: 0.6 }),
  flat: (c, rough = .7) => new THREE.MeshStandardMaterial({ color: c, roughness: rough }),
};

/* ---------- reusable pieces ---------- */
function lathe(pts, seg = 96) { return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); }
function brassPlate(R = 1.9) {
  const g = new THREE.Group();
  const geo = lathe([[0.001, -0.03], [R * .8, -0.03], [R * .97, 0.1], [R, 0.15], [R * .995, 0.172], [R * .975, 0.168], [R * .95, 0.13], [R * .8, 0.012], [0.001, 0.012]], 128);
  const m = new THREE.Mesh(geo, M.brass()); m.receiveShadow = true; m.castShadow = true; g.add(m);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R * .8, 0.008, 8, 160), M.brass()); ring.rotation.x = Math.PI / 2; ring.position.y = 0.014; g.add(ring);
  const ring2 = ring.clone(); ring2.scale.setScalar(.25 / .8); g.add(ring2);
  return g;
}
function bananaLeaf(len = 3.2, w = 1.5) {
  const s = new THREE.Shape(); s.moveTo(-len / 2, 0);
  s.bezierCurveTo(-len / 3, w * .62, len / 3, w * .58, len / 2, 0.04);
  s.bezierCurveTo(len / 3, -w * .58, -len / 3, -w * .62, -len / 2, 0);
  const geo = new THREE.ShapeGeometry(s, 48);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, (x * x) * 0.03 + Math.abs(y) * 0.05 + Math.sin(x * 4) * 0.008); }
  geo.computeVertexNormals();
  // uv along leaf
  const uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / len + .5, p.getY(i) / w + .5);
  const mat = new THREE.MeshPhysicalMaterial({ map: T.leaf(), roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.receiveShadow = true;
  return m;
}
function katori(r = 0.42, h = 0.26, liquidMat, mat) {
  const g = new THREE.Group();
  const geo = lathe([[0.001, 0], [r * .7, 0], [r * .95, h * .8], [r, h], [r * .97, h + .012], [r * .93, h], [r * .66, 0.03], [0.001, 0.03]], 72);
  const b = new THREE.Mesh(geo, mat || M.steel()); b.castShadow = true; b.receiveShadow = true; g.add(b);
  if (liquidMat) {
    const ly = h * .78, lr = r * .66 + (r * .93 - r * .66) * ((ly - .03) / (h - .03));
    const liq = new THREE.Mesh(planarUV(new THREE.CircleGeometry(lr, 48).rotateX(-Math.PI / 2), lr), liquidMat);
    liq.position.y = ly; liq.receiveShadow = true; g.add(liq); g.userData.top = ly; g.userData.lr = lr;
  }
  return g;
}
function tempering(group, y, r, n = 26) { // mustard seeds + curry leaves on a liquid top
  const seedM = M.flat(0x1a120c, .5), leafM = new THREE.MeshPhysicalMaterial({ color: 0x2c6b23, roughness: .4, clearcoat: .6, side: THREE.DoubleSide });
  const sg = new THREE.SphereGeometry(0.012, 8, 6);
  for (let i = 0; i < n; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * .8; const m = new THREE.Mesh(sg, seedM); m.position.set(Math.cos(a) * d, y + .006, Math.sin(a) * d); group.add(m); }
  const lg = new THREE.CircleGeometry(0.06, 12); lg.scale(1, 0.45, 1);
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(lg, leafM); const a = rnd() * TAU, d = rnd() * r * .5; m.position.set(Math.cos(a) * d, y + .01, Math.sin(a) * d); m.rotation.set(-Math.PI / 2 + rr(-.3, .3), 0, rnd() * TAU); group.add(m); }
}
function sideBowl(kind, r = 0.32) {
  const L = {
    coconut: M.food(photo("coconut-chutney"), { rough: .5, bumpScale: .4 }),
    tomato: M.glossy(T.liquid("#b5341c", "tom", "rgba(90,20,10,.6)")),
    peanut: M.food(T.liquid("#c99a5a", "pea", "rgba(120,70,30,.6)"), { rough: .55, bumpScale: .3 }),
    ginger: M.glossy(T.liquid("#8a4a1c", "gin", "rgba(50,25,10,.6)")),
    sambar: M.glossy(photo("sambar")),
    curry: M.food(T.potato(), { rough: .6 }),
  }[kind];
  const b = katori(r, r * .62, L);
  if (kind !== "curry") tempering(b, b.userData.top, b.userData.lr, 14);
  return b;
}
function place(obj, x, z, y = 0, ry = 0) { obj.position.set(x, y, z); obj.rotation.y = ry; return obj; }

/* ---------- dish parts ---------- */
function idliCake(r = 0.42) {
  const geo = displace(new THREE.SphereGeometry(r, 56, 28), 0.04, 6);
  geo.scale(1, 0.42, 1);
  const m = new THREE.Mesh(geo, M.food(T.idli(), { rough: .9, bumpScale: .5 })); m.castShadow = true; return m;
}
function vada() {
  const geo = displace(new THREE.TorusGeometry(0.3, 0.16, 32, 64), 0.09, 7, 3);
  geo.rotateX(Math.PI / 2); geo.scale(1, 0.75, 1);
  const m = new THREE.Mesh(geo, M.food(T.fried(), { rough: .6, bumpScale: 2 })); m.castShadow = true; return m;
}
function bonda(r = 0.3) {
  const geo = displace(new THREE.SphereGeometry(r, 48, 32), r * .35, 5 / r * .3, 3);
  const m = new THREE.Mesh(geo, M.food(T.fried(), { rough: .55, bumpScale: 2 })); m.castShadow = true; return m;
}
function rollGeo(len, r, turns = 1.7) {
  const us = 90, vs = 24, pos = [], uv = [], idx = [];
  for (let i = 0; i <= us; i++) {
    const u = i / us, th = u * TAU * turns, rad = r * (1 - 0.22 * u);
    for (let j = 0; j <= vs; j++) {
      const v = j / vs, x = v * len - len / 2, wob = 1 + 0.03 * Math.sin(v * 9 + u * 5);
      pos.push(x, Math.sin(th) * rad * wob, Math.cos(th) * rad * wob); uv.push(u * turns, v * len / 1.2);
    }
  }
  for (let i = 0; i < us; i++) for (let j = 0; j < vs; j++) { const a = i * (vs + 1) + j, b = a + vs + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function dosaRoll(len, r, filling) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(rollGeo(len, r), M.food(T.crisp(), { side: THREE.DoubleSide, rough: .55, bumpScale: 1.4 }));
  m.castShadow = true; g.add(m);
  if (filling) { const f = new THREE.Mesh(displace(new THREE.CylinderGeometry(r * .62, r * .62, len * .92, 32, 6), .05, 8), M.food(T.potato(), { rough: .7 })); f.rotation.z = Math.PI / 2; g.add(f); }
  return g;
}
function flatDosa(r, tex, { half = false, alpha = null, lift = 0.03 } = {}) {
  const geo = new THREE.CircleGeometry(r, 96, 0, half ? Math.PI : TAU); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) / r; p.setY(i, lift + Math.pow(d, 3) * 0.08 + (noise3(x * 3, 0, z * 3) - .5) * 0.05); }
  geo.computeVertexNormals(); planarUV(geo, r);
  const mat = M.food(tex, { side: THREE.DoubleSide, rough: .55, bumpScale: 1.2, extra: alpha ? { alphaMap: alpha, alphaTest: 0.5 } : {} });
  const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
function toppings(group, n, r, y, kinds) {
  const geos = { onion: new THREE.TorusGeometry(0.035, 0.008, 6, 14, Math.PI), tomato: new THREE.BoxGeometry(0.05, 0.02, 0.05), chilli: new THREE.CylinderGeometry(0.01, 0.01, 0.06, 6), cori: new THREE.CircleGeometry(0.025, 6), carrot: new THREE.BoxGeometry(0.09, 0.012, 0.014), cabbage: new THREE.BoxGeometry(0.08, 0.008, 0.02), spring: new THREE.TorusGeometry(0.018, 0.006, 6, 12) };
  const mats = { onion: new THREE.MeshPhysicalMaterial({ color: 0xc98bb0, roughness: .3, clearcoat: .8 }), tomato: new THREE.MeshPhysicalMaterial({ color: 0xc4261a, roughness: .3, clearcoat: .8 }), chilli: M.flat(0x2e8a2a, .4), cori: new THREE.MeshStandardMaterial({ color: 0x3a8f2e, side: THREE.DoubleSide, roughness: .5 }), carrot: M.flat(0xe8741c, .45), cabbage: M.flat(0xd8e8b0, .5), spring: M.flat(0x5aa83a, .45) };
  for (let i = 0; i < n; i++) {
    const k = kinds[(rnd() * kinds.length) | 0], a = rnd() * TAU, d = Math.sqrt(rnd()) * r;
    const m = new THREE.Mesh(geos[k], mats[k]); m.position.set(Math.cos(a) * d, y + rr(0, .02), Math.sin(a) * d); m.rotation.set(rr(-.4, .4) + (k === "cori" ? -Math.PI / 2 : 0), rnd() * TAU, rr(-.4, .4)); m.castShadow = true; group.add(m);
  }
}
function mound(r, h, map, o = {}) {
  const geo = displace(new THREE.SphereGeometry(r, 64, 32, 0, TAU, 0, Math.PI / 2), o.amp ?? 0.08, o.freq ?? 9, 3);
  geo.scale(1, h / r, 1); planarUV(geo, r * (o.uvScale ?? 1.15));
  const m = new THREE.Mesh(geo, o.glossy ? M.glossy(map) : M.food(map, { rough: o.rough ?? .75, bumpScale: o.bumpScale ?? 1.5 })); m.castShadow = true; m.receiveShadow = true; return m;
}
function ceramicBowl(r = 1.05, h = 0.55) {
  const geo = lathe([[0.001, 0], [r * .42, 0], [r * .44, 0.05], [r * .8, h * .55], [r, h], [r * .97, h + .015], [r * .94, h], [r * .4, 0.08], [0.001, 0.08]], 96);
  const m = new THREE.Mesh(geo, M.ceramic()); m.castShadow = true; m.receiveShadow = true;
  const band = new THREE.Mesh(new THREE.TorusGeometry(r * .985, 0.012, 8, 120), M.brass()); band.rotation.x = Math.PI / 2; band.position.y = h + .005;
  const g = new THREE.Group(); g.add(m, band); return g;
}
function noodles(group, r, y0, h) {
  const mat = M.food(T.noodle(), { rough: .45, bumpScale: .3 });
  for (let i = 0; i < 70; i++) {
    const pts = []; let a = rnd() * TAU, d = rnd() * r * .7;
    for (let k = 0; k < 7; k++) { a += rr(-1.2, 1.2); d = Math.min(r * .85, Math.max(0, d + rr(-.25, .25))); const yy = y0 + (1 - d / r) * h * rr(.6, 1.05); pts.push(new THREE.Vector3(Math.cos(a) * d, yy, Math.sin(a) * d)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.016, 6), mat); m.castShadow = true; group.add(m);
  }
  toppings(group, 60, r * .7, y0 + h * .7, ["carrot", "cabbage", "spring", "chilli"]);
}
function rice(group, r, y0, h, colA, colB) {
  const geo = new THREE.SphereGeometry(0.03, 8, 6); geo.scale(1, .45, .45);
  const n = 1700, mat = new THREE.MeshStandardMaterial({ roughness: .55 });
  const im = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(), c = new THREE.Color(), cA = new THREE.Color(colA), cB = new THREE.Color(colB);
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, top = y0 + h * Math.sqrt(Math.max(0, 1 - (d / r) ** 2));
    o.position.set(Math.cos(a) * d, y0 + rnd() * (top - y0), Math.sin(a) * d); if (rnd() < .55) o.position.y = top - rnd() * .03;
    o.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    im.setColorAt(i, c.copy(cA).lerp(cB, rnd()));
  }
  im.castShadow = true; im.receiveShadow = true; group.add(im);
  toppings(group, 70, r * .85, y0 + h * .55, ["carrot", "spring", "cabbage"]);
}
function saucedPieces(group, n, r, y, makeGeo, sauceMat) {
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rr(-.3, .3), d = i === 0 ? 0 : rr(r * .35, r * .8); const m = new THREE.Mesh(makeGeo(), sauceMat); m.position.set(Math.cos(a) * d, y + rr(0, .08) + (d < r * .4 ? .12 : 0), Math.sin(a) * d); m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); m.castShadow = true; group.add(m); }
}

/* ---------- dish builders ---------- */
const DISH = {
  "idli"(g) { g.add(bananaLeaf(3.1, 1.55)); [[-.45, .3], [.25, .4], [-.05, -.3]].forEach(([x, z]) => g.add(place(idliCake(), x, z, .07))); g.add(place(sideBowl("sambar", .36), .85, -.45, .02)); g.add(place(sideBowl("coconut", .28), -1.0, -.35, .02)); g.add(place(sideBowl("tomato", .25), .95, .45, .02)); },
  "vada"(g) { [[-.35, .2, 0], [.35, .25, 1], [0, -.35, 2]].forEach(([x, z, k]) => g.add(place(vada(), x, z, .1, k))); g.add(place(sideBowl("sambar", .36), -.9, -.6, .02)); g.add(place(sideBowl("coconut", .3), .95, -.5, .02)); },
  "plain-dosa"(g) { g.add(bananaLeaf(3, 1.4)); g.add(place(dosaRoll(2.3, .2), 0, .15, .23, .15)); g.add(place(dosaRoll(2.1, .19), 0, -.3, .22, -.1)); g.add(place(sideBowl("coconut", .28), -1.0, -.75, .02)); g.add(place(sideBowl("tomato", .26), 1.0, -.75, .02)); g.add(place(sideBowl("sambar", .3), 1.05, .75, .02)); },
  "masala-dosa"(g) { g.add(bananaLeaf(3.2, 1.5)); g.add(place(dosaRoll(2.9, .32, true), 0, 0, .34, .08)); g.add(place(sideBowl("sambar", .32), -.8, -.85, .02)); g.add(place(sideBowl("coconut", .27), .2, -.95, .02)); g.add(place(sideBowl("tomato", .25), .95, -.75, .02)); },
  "ghee-roast"(g) { const r = dosaRoll(3.7, .26); r.scale.set(1, .9, .9); g.add(place(r, 0, .1, .26, .35)); g.add(place(sideBowl("sambar", .34), -.7, -.85, .02)); g.add(place(sideBowl("coconut", .27), .6, -.95, .02)); },
  "onion-dosa"(g) { const d = flatDosa(1.55, T.crisp()); g.add(d); toppings(g, 160, 1.3, .07, ["onion", "onion", "chilli", "cori", "tomato"]); g.add(place(sideBowl("peanut", .28), 1.35, -1.25, .02)); },
  "rava-dosa"(g) { g.add(bananaLeaf(3.2, 1.6)); const d = flatDosa(1.4, T.lacy(), { half: true, alpha: T.lacyAlpha(), lift: .06 }); d.rotation.y = .2; g.add(d); g.add(place(sideBowl("tomato", .27), -.8, .85, .02)); g.add(place(sideBowl("coconut", .27), .5, .95, .02)); },
  "pesarattu"(g) { const d = flatDosa(1.45, T.pesarattu(), { half: true }); d.rotation.y = -.3; g.add(d); toppings(g, 50, 1.0, .07, ["onion", "chilli", "cori"]); g.add(place(sideBowl("ginger", .34), .6, .95, .02)); },
  "upma"(g) { g.add(mound(1.05, .42, photo("upma"), { amp: .12, freq: 10, uvScale: 1.6 })); toppings(g, 30, .8, .3, ["carrot", "cori", "chilli"]); g.add(place(sideBowl("coconut", .28), 1.25, -1.05, .02)); },
  "pongal"(g) { g.add(mound(1.0, .45, photo("pongal"), { amp: .1, freq: 8, uvScale: 1.5, rough: .45 })); const cash = M.flat(0xe8c98a, .5), pep = M.flat(0x1a120c, .5);
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(.05, .025, 8, 16, Math.PI * 1.1), cash); const a = rnd() * TAU, d = rnd() * .7; m.position.set(Math.cos(a) * d, .44 * Math.sqrt(1 - (d / 1) ** 2) + .02, Math.sin(a) * d); m.rotation.set(rnd() * 3, rnd() * 3, 0); g.add(m); }
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.014, 8, 6), pep); const a = rnd() * TAU, d = rnd() * .85; m.position.set(Math.cos(a) * d, .45 * Math.sqrt(Math.max(0, 1 - (d / 1) ** 2)) + .01, Math.sin(a) * d); g.add(m); }
    g.add(place(sideBowl("sambar", .3), 1.2, -1.05, .02)); },
  "puri"(g) { [[-.4, .25, .15], [.35, .3, -.1], [0, -.3, .05]].forEach(([x, z, t]) => { const geo = displace(new THREE.SphereGeometry(.6, 48, 24), .05, 4); geo.scale(1, .3, 1); const m = new THREE.Mesh(geo, M.food(T.puri(), { rough: .45, bumpScale: .8 })); m.position.set(x, .18, z); m.rotation.z = t; m.castShadow = true; g.add(m); }); g.add(place(sideBowl("curry", .42), .95, -.9, .02)); },
  "uttapam"(g) { g.add(bananaLeaf(3.2, 1.6)); [[-.5, .3], [.5, .25], [0, -.55]].forEach(([x, z]) => { const geo = displace(new THREE.CylinderGeometry(.55, .56, .1, 48, 2), .02, 8); const m = new THREE.Mesh(geo, M.food(T.idli(), { rough: .7 })); m.position.set(x, .08, z); m.castShadow = true; g.add(m); const top = new THREE.Group(); toppings(top, 40, .45, .14, ["onion", "tomato", "chilli", "cori"]); top.position.set(x, 0, z); g.add(top); }); },
  "mysore-bonda"(g) { [[0, 0, .3, .36], [-.42, .2, .3, .1], [.4, .25, .28, .1], [.05, -.45, .3, .1], [-.3, -.3, .26, .38]].forEach(([x, z, r, y]) => g.add(place(bonda(r), x, z, y + .2))); g.add(place(sideBowl("coconut", .3), 1.15, -.75, .02)); },
  "punugulu"(g) { for (let i = 0; i < 34; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * .85, r = rr(.09, .12); g.add(place(bonda(r), Math.cos(a) * d, Math.sin(a) * d, .1 + (1 - d / .85) * .25 + rnd() * .05)); } g.add(place(sideBowl("peanut", .3), 1.2, -.8, .02)); },
  "coconut-chutney"(g) { g.add(sideBowl("coconut", .85)); },
  "tomato-chutney"(g) { g.add(sideBowl("tomato", .85)); },
  "peanut-chutney"(g) { g.add(sideBowl("peanut", .85)); },
  "ginger-chutney"(g) { g.add(sideBowl("ginger", .85)); },
  "sambar"(g) { const b = sideBowl("sambar", .95); g.add(b); const dm = M.flat(0x4e7a2a, .5); for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .35, 10), dm); m.position.set(rr(-.4, .4), b.userData.top + .02, rr(-.4, .4)); m.rotation.set(Math.PI / 2 + rr(-.2, .2), 0, rnd() * 3); g.add(m); } },
  "filter-coffee"(g) {
    const dab = new THREE.Mesh(lathe([[0.001, 0], [.55, 0], [.8, .25], [.82, .3], [.78, .3], [.52, .04], [0.001, .04]], 96), M.steel()); dab.castShadow = true; dab.receiveShadow = true; g.add(dab);
    const tum = new THREE.Mesh(lathe([[0.001, .04], [.36, .04], [.38, .07], [.46, .95], [.48, 1.0], [.45, 1.0], [.43, .95], [0.001, .1]], 96), M.steel()); tum.castShadow = true; g.add(tum);
    const foam = new THREE.Mesh(planarUV(displace(new THREE.SphereGeometry(.44, 48, 16, 0, TAU, 0, Math.PI / 2), .03, 12).scale(1, .18, 1), .44), M.food(T.foam(), { rough: .9, bumpScale: 1 })); foam.position.y = .93; g.add(foam);
  },
  "hakka-noodles"(g) { const b = ceramicBowl(1.05, .55); g.add(b); noodles(g, .95, .12, .55); const cm = M.flat(0x3a1f12, .5); [-.08, .08].forEach((o, i) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.025, .035, 2.4, 8), cm); c.position.set(1.1 + o, .75, .2 + i * .1); c.rotation.set(0, 0, Math.PI / 2.4); c.castShadow = true; g.add(c); }); },
  "schezwan-rice"(g) { g.add(ceramicBowl(1.05, .5)); rice(g, .92, .1, .6, 0xd9622b, 0xf0a060); },
  "gobi-manchurian"(g) { const sm = M.glossy(T.sauce("#8a2c14", "rgba(200,60,30,A)", "g")); saucedPieces(g, 11, 1.0, .15, () => { const geo = displace(new THREE.SphereGeometry(.2, 24, 16), .12, 6, 3); geo.scale(1, .85, 1.1); return geo; }, sm); toppings(g, 50, 1.0, .35, ["spring", "spring", "chilli"]); },
  "veg-manchurian"(g) { const b = ceramicBowl(1.05, .45); g.add(b); const gr = new THREE.Mesh(planarUV(new THREE.CircleGeometry(.92, 48).rotateX(-Math.PI / 2), .92), M.glossy(T.sauce("#4a1e0e", "rgba(120,50,20,A)", "v"))); gr.position.y = .32; g.add(gr); saucedPieces(g, 9, .8, .38, () => displace(new THREE.SphereGeometry(.19, 24, 16), .06, 7), M.glossy(T.sauce("#3a160a", "rgba(110,40,15,A)", "v2"))); toppings(g, 40, .8, .55, ["spring", "cabbage"]); },
  "paneer-manchurian"(g) { const sm = M.glossy(T.sauce("#b8862e", "rgba(120,50,15,A)", "p")); saucedPieces(g, 13, 1.0, .14, () => displace(new THREE.BoxGeometry(.26, .22, .26, 4, 4, 4), .04, 6), sm); const cap = new THREE.MeshPhysicalMaterial({ color: 0x3a8f2a, roughness: .3, clearcoat: .8 }); for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.18, .015, .16), cap); const a = rnd() * TAU, d = rnd() * .95; m.position.set(Math.cos(a) * d, .2 + rnd() * .15, Math.sin(a) * d); m.rotation.set(rnd(), rnd() * 3, rnd()); m.castShadow = true; g.add(m); } toppings(g, 30, 1.0, .3, ["onion", "spring"]); },
};
const NO_PLATE = new Set(["filter-coffee", "hakka-noodles", "schezwan-rice", "veg-manchurian"]);
const HOT = new Set(["idli", "vada", "plain-dosa", "masala-dosa", "ghee-roast", "onion-dosa", "rava-dosa", "pesarattu", "upma", "pongal", "puri", "uttapam", "mysore-bonda", "punugulu", "sambar", "filter-coffee", "hakka-noodles", "schezwan-rice", "gobi-manchurian", "veg-manchurian", "paneer-manchurian"]);

/* ---------- real-photo relief dish ---------- */
function photoRelief(id, R = 1.68, Z = 0.84) {
  const geo = new THREE.RingGeometry(0.0001, R, 180, 90); geo.rotateX(-Math.PI / 2);
  // zoom into the photo centre so the photo's own plate edge is hidden
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * Z, 0.5 + (uv.getY(i) - 0.5) * Z);
  const mat = new THREE.MeshPhysicalMaterial({ map: photo(id), roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.35 });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.position.y = 0.03;
  const img = new Image(); img.src = `img/${id}-s.webp`;
  img.onload = () => {
    const N = 160, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    g.filter = "blur(2.5px)"; g.drawImage(img, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data;
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z) / R;
      const u = Math.min(N - 1, Math.max(0, ((x / R * Z + 1) / 2) * N | 0)), v = Math.min(N - 1, Math.max(0, ((z / R * Z + 1) / 2) * N | 0));
      const k = (v * N + u) * 4, lum = (0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2]) / 255;
      const fall = r > 0.82 ? Math.max(0, 1 - (r - 0.82) / 0.18) : 1, f = fall * fall * (3 - 2 * fall);
      p.setY(i, (0.04 + Math.max(lum - 0.3, -0.08) * 0.26) * f + 0.012 * (1 - f));
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  };
  const g = new THREE.Group(); g.add(mesh);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R, 0.03, 12, 160), new THREE.MeshStandardMaterial({ color: 0x5a3c10, roughness: .5, metalness: .6 })); lip.rotation.x = Math.PI / 2; lip.position.y = 0.04; g.add(lip);
  return g;
}

export function buildDish(id, mode = "photo") {
  if (mode === "photo") { const g = new THREE.Group(); g.add(brassPlate(2.0)); g.add(photoRelief(id, 1.68, id === "filter-coffee" ? 1 : 0.84)); return g; }
  seed = 1 + [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const g = new THREE.Group();
  if (!NO_PLATE.has(id)) g.add(brassPlate());
  else if (id !== "filter-coffee") { const p = brassPlate(1.65); p.position.y = -0.02; g.add(p); }
  const food = new THREE.Group(); food.position.y = NO_PLATE.has(id) ? 0 : 0.012;
  (DISH[id] || DISH["idli"])(food); g.add(food);
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow || false; o.receiveShadow = true; } });
  return g;
}

/* ---------- viewer ---------- */
export class Viewer {
  constructor(container, { hero = false } = {}) {
    this.c = container; this.hero = hero; this.auto = true;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.82;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = "c3d"; container.appendChild(r.domElement);
    const s = this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.7; pm.dispose();
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60); this.cam.position.set(0, 6.6, 4.7);
    const key = new THREE.DirectionalLight(0xffe0b0, 2.6); key.position.set(3, 6, 2.5); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 15 }); key.shadow.bias = -0.0005; key.shadow.radius = 6;
    s.add(key, new THREE.HemisphereLight(0xfff1dc, 0x0b3b2e, 0.55));
    const rim = new THREE.DirectionalLight(0xffc870, 1.2); rim.position.set(-3, 2.5, -4); s.add(rim);
    const lamp = new THREE.PointLight(0xffa040, 3, 8, 2); lamp.position.set(0, 2.2, 1.5); s.add(lamp);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.45 }));
    ground.position.y = -0.035; ground.receiveShadow = true; s.add(ground);
    this.root = new THREE.Group(); s.add(this.root);
    // steam
    this.steam = new THREE.Group(); s.add(this.steam);
    const sm = new THREE.SpriteMaterial({ map: T.smoke(), depthWrite: false, transparent: true, opacity: 0 });
    for (let i = 0; i < 9; i++) { const sp = new THREE.Sprite(sm.clone()); sp.userData.t = i / 9; sp.userData.x = rr(-.5, .5); sp.userData.z = rr(-.4, .4); this.steam.add(sp); }
    const ctl = this.controls = new OrbitControls(this.cam, r.domElement);
    ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.enablePan = false; ctl.autoRotate = true; ctl.autoRotateSpeed = hero ? 2.2 : 1.6;
    ctl.minPolarAngle = 0.05; ctl.maxPolarAngle = 1.38; ctl.minDistance = 3.6; ctl.maxDistance = 9; ctl.target.set(0, 0.25, 0);
    ctl.enableZoom = !hero; ctl.rotateSpeed = 0.8;
    if (hero) { r.domElement.style.touchAction = "pan-y"; this.cam.position.set(0, 6.9, 5.0); ctl.target.set(0, 0.02, 0); ctl.minPolarAngle = 0.4; ctl.maxPolarAngle = 1.0; }
    ctl.addEventListener("start", () => { this.interacting = true; this.onStart && this.onStart(); });
    ctl.addEventListener("end", () => { this.interacting = false; this.onEnd && this.onEnd(); });
    this.clock = new THREE.Clock(); this.running = false; this.visible = true;
    new ResizeObserver(() => this.resize()).observe(container); this.resize();
    new IntersectionObserver(e => { this.visible = e[0].isIntersecting; this.visible ? this.start() : this.stop(); }).observe(container);
    document.addEventListener("visibilitychange", () => document.hidden ? this.stop() : this.start());
  }
  resize() { const w = this.c.clientWidth || 300, h = this.c.clientHeight || w; this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  setMode(m) { this.mode = m; if (this.id) this.setDish(this.id); }
  setDish(id) {
    const old = this.root.children.slice(); old.forEach(o => { this.root.remove(o); o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); } }); });
    const d = buildDish(id, this.mode || "photo"); d.scale.setScalar(0.001); this.root.add(d); this.dish = d; this.grow = 0; this.hot = HOT.has(id); this.id = id;
    this.start();
  }
  setAuto(b) { this.auto = b; this.controls.autoRotate = b; }
  setView(top) { this.targetPolar = top ? 0.06 : 0.62; }
  start() { if (this.running || !this.visible || document.hidden) return; this.running = true; this.clock.getDelta(); this.loop(); }
  stop() { this.running = false; }
  loop() {
    if (!this.running) return; requestAnimationFrame(() => this.loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.dish && this.grow < 1) { this.grow = Math.min(1, this.grow + dt * 2.2); const k = 1 - Math.pow(1 - this.grow, 3); this.dish.scale.setScalar(0.6 + 0.4 * k); this.dish.position.y = (1 - k) * 0.4; }
    if (this.targetPolar != null) { // smooth tilt change
      const off = this.cam.position.clone().sub(this.controls.target), sph = new THREE.Spherical().setFromVector3(off);
      sph.phi += (this.targetPolar - sph.phi) * 0.12; if (Math.abs(this.targetPolar - sph.phi) < 0.002) this.targetPolar = null;
      off.setFromSpherical(sph); this.cam.position.copy(this.controls.target).add(off);
    }
    this.steam.children.forEach(sp => { const u = sp.userData; u.t = (u.t + dt * 0.22) % 1; const t = u.t;
      sp.position.set(u.x + Math.sin(t * 6 + u.z * 9) * 0.12, 0.5 + t * 1.6, u.z); sp.scale.setScalar(0.5 + t * 1.1); sp.material.opacity = this.hot ? Math.sin(t * Math.PI) * 0.28 : 0; });
    this.controls.update(); this.renderer.render(this.scene, this.cam);
  }
}
window.BH3D = { Viewer, buildDish };
window.dispatchEvent(new Event("bh3d-ready"));
