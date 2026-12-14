// Comida modelada en 3D con código: sin fotos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// En teléfonos se usa una versión ligera: menos polígonos y materiales más simples.
export const LIGERO = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
const seg = (n) => (LIGERO ? Math.max(8, Math.round(n * .55)) : n);

/* ---------- ruido y ayudas ---------- */
const azar = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(9137);
const hash = (x, y, z) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const mez = (a, b, t) => a + (b - a) * t;
function ruido(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(x - xi), v = s(y - yi), w = s(z - zi);
  const c = (i, j, k) => hash(xi + i, yi + j, zi + k);
  return mez(
    mez(mez(c(0, 0, 0), c(1, 0, 0), u), mez(c(0, 1, 0), c(1, 1, 0), u), v),
    mez(mez(c(0, 0, 1), c(1, 0, 1), u), mez(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}

// Deforma según la posición (no según la normal) para que las costuras no se abran.
function arrugar(geo, fuerza, escala) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = ruido(v.x * escala, v.y * escala, v.z * escala) + .45 * ruido(v.x * escala * 2.7, v.y * escala * 2.7, v.z * escala * 2.7);
    const d = v.clone().normalize().multiplyScalar(n * fuerza);
    p.setXYZ(i, v.x + d.x, v.y + d.y, v.z + d.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function pintar(geo, color) {
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    color(c, p.getX(i), p.getY(i), p.getZ(i));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const mancha = (c, a, b, t) => c.set(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(t, 0, 1));

function lienzo(tam, dibujar, comoColor = true) {
  const el = document.createElement('canvas');
  el.width = el.height = tam;
  dibujar(el.getContext('2d'), tam);
  const t = new THREE.CanvasTexture(el);
  if (comoColor) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const grano = lienzo(256, (g, s) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9000; i++) {
    const v = Math.floor(azar() * 255);
    g.fillStyle = `rgba(${v},${v},${v},.5)`;
    g.beginPath();
    g.arc(azar() * s, azar() * s, azar() * 1.8 + .4, 0, 7);
    g.fill();
  }
}, false);
grano.wrapS = grano.wrapT = THREE.RepeatWrapping;
grano.repeat.set(5, 3);

function materia(o) {
  if (!LIGERO) return new THREE.MeshPhysicalMaterial({ roughness: .5, bumpMap: grano, bumpScale: .9, ...o });
  const { clearcoat, clearcoatRoughness, bumpMap, bumpScale, ...resto } = o;
  // sin la capa de barniz, el brillo sale de una rugosidad menor
  return new THREE.MeshStandardMaterial({ roughness: .5, ...resto, ...(clearcoat > .4 ? { roughness: (o.roughness ?? .5) * .8 } : {}) });
}
const conSombra = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const malla = (geo, mat) => conSombra(new THREE.Mesh(geo, mat));
const grupo = (...hijos) => {
  const g = new THREE.Group();
  if (hijos.length) g.add(...hijos);
  return g;
};

/** Disco de canto redondeado con anillos en las tapas, para poder arrugarlo. */
function disco(radio, alto, borde = alto * .42) {
  const pts = [];
  const h = alto / 2;
  const n = seg(18), m = seg(10);
  for (let i = 0; i <= n; i++) pts.push(new THREE.Vector2((radio - borde) * (i / n), -h));
  for (let i = 1; i <= m; i++) {
    const a = -Math.PI / 2 + Math.PI * (i / m);
    pts.push(new THREE.Vector2(radio - borde + Math.cos(a) * borde, Math.sin(a) * h));
  }
  for (let i = n - 1; i >= 0; i--) pts.push(new THREE.Vector2((radio - borde) * (i / n), h));
  return new THREE.LatheGeometry(pts, seg(120), Math.PI);
}

/* ---------- panes ---------- */
function panArriba() {
  const curva = new THREE.SplineCurve([[1.45, 0], [1.57, .14], [1.53, .38], [1.3, .7], [.9, .96], [.45, 1.09], [0, 1.12]].map(([x, y]) => new THREE.Vector2(x, y)));
  const pts = [];
  for (let i = 0; i <= 12; i++) pts.push(new THREE.Vector2(1.45 * (i / 12), 0));
  pts.push(...curva.getPoints(seg(48)).slice(1));
  const geo = arrugar(new THREE.LatheGeometry(pts, seg(128), Math.PI), .018, 2.4);
  pintar(geo, (c, x, y, z) => {
    const n = ruido(x * 2.3, y * 2.3, z * 2.3);
    if (y < .05) return mancha(c, '#f3dcab', '#d89a4e', n * 1.2 + Math.hypot(x, z) - 1);
    mancha(c, '#e9a23f', '#8f3d07', (y - .1) * 1.15 + n * .32);
  });
  const pan = malla(geo, materia({ vertexColors: true, roughness: .42, clearcoat: .45, clearcoatRoughness: .3 }));

  const semilla = new THREE.InstancedMesh(new THREE.SphereGeometry(1, seg(10), 6), materia({ color: '#fff0c9', roughness: .35 }), LIGERO ? 90 : 150);
  const perfil = curva.getPoints(200).filter((p) => p.y > .55);
  const m = new THREE.Object3D();
  for (let i = 0; i < semilla.count; i++) {
    // más semillas donde la cúpula es más ancha
    const k = Math.floor(Math.pow(azar(), 1.4) * (perfil.length - 2));
    const p = perfil[k], q = perfil[k + 1];
    const a = azar() * Math.PI * 2;
    const nx = q.y - p.y, ny = p.x - q.x;
    const largo = Math.hypot(nx, ny) || 1;
    const normal = new THREE.Vector3(Math.sin(a) * nx / largo, ny / largo, Math.cos(a) * nx / largo);
    m.position.set(Math.sin(a) * p.x, p.y, Math.cos(a) * p.x).addScaledVector(normal, .016);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    m.rotateY(azar() * 6);
    m.scale.set(.052, .017, .03);
    m.updateMatrix();
    semilla.setMatrixAt(i, m.matrix);
  }
  semilla.castShadow = true;
  return grupo(pan, semilla);
}

function panAbajo() {
  const geo = arrugar(disco(1.5, .46), .016, 3);
  pintar(geo, (c, x, y, z) => {
    const n = ruido(x * 7, y * 7, z * 7);
    const r = Math.hypot(x, z);
    if (y > .2 && r < 1.36) return mancha(c, '#f6dfae', '#d99849', n * .9 + (r - .9) * .8);
    mancha(c, '#e7a851', '#b86a1f', -y * 2 + n * .3);
  });
  return grupo(malla(geo, materia({ vertexColors: true, clearcoat: .25, bumpScale: 2 })));
}

function panPlancha(arriba) {
  const geo = disco(1.5, .42, .2);
  geo.scale(1.25, 1, .82);
  if (arriba) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) p.setY(i, p.getY(i) + .16 * Math.max(0, 1 - (p.getX(i) / 1.9) ** 2 - (p.getZ(i) / 1.25) ** 2));
    }
  }
  arrugar(geo, .022, 3);
  pintar(geo, (c, x, y, z) => {
    const n = ruido(x * 3, y * 3, z * 3);
    const tostada = arriba ? y > 0 : y < 0;
    if (!tostada && Math.abs(y) > .12) return mancha(c, '#f7e2b3', '#dca255', n);
    const raya = Math.abs(Math.sin((x + z * .9) * 4.2)) > .9 && tostada && Math.abs(y) > .14;
    if (raya) return mancha(c, '#5c2705', '#8a4310', n + .4);
    mancha(c, '#e9ac52', '#b4641a', n * .8 + .35);
  });
  return grupo(malla(geo, materia({ vertexColors: true, roughness: .45, clearcoat: .35, bumpScale: 1.6 })));
}

/* ---------- proteínas ---------- */
function carne() {
  const geo = arrugar(disco(1.55, .5), .075, 3.6);
  pintar(geo, (c, x, y, z) => {
    const n = ruido(x * 5, y * 5, z * 5);
    const raya = y > .14 && Math.abs(Math.sin((x * .8 + z * .55) * 5)) > .86;
    if (raya) return mancha(c, '#1a0a04', '#3c1a0a', n + .3);
    mancha(c, '#35140a', '#7d3812', n * .9 + .3);
    if (ruido(x * 14, y * 14, z * 14) > .45) c.multiplyScalar(.6);
  });
  return grupo(malla(geo, materia({ vertexColors: true, roughness: .46, clearcoat: .55, clearcoatRoughness: .25, bumpScale: 4 })));
}

function pechuga() {
  const geo = disco(1.42, .36);
  geo.scale(1.2, 1, .8);
  arrugar(geo, .1, 2.1);
  pintar(geo, (c, x, y, z) => {
    const n = ruido(x * 4, y * 4, z * 4);
    const raya = y > .08 && Math.abs(Math.sin((x * .9 - z * .6) * 4.6)) > .88;
    if (raya) return mancha(c, '#4a1d05', '#7d370c', n + .4);
    mancha(c, '#e09a3f', '#9c4a10', n + .35);
  });
  return grupo(malla(geo, materia({ vertexColors: true, roughness: .4, clearcoat: .7, clearcoatRoughness: .22, bumpScale: 2 })));
}

function queso(lado = 2.85, borde = 1.45) {
  const geo = new THREE.PlaneGeometry(lado, lado, seg(72), seg(72));
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI / 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    let y = ruido(x * 2, 1, z * 2) * .025;
    if (r > borde) {
      const fuera = Math.min(r - borde, .6);
      const nuevo = borde + Math.sin(Math.min(fuera * 2.4, 1.5)) * .22;
      x *= nuevo / r;
      z *= nuevo / r;
      y -= fuera * fuera * 1.9 + fuera * .25;
    }
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return grupo(malla(geo, materia({ color: '#ffae0d', roughness: .3, clearcoat: .7, side: THREE.DoubleSide, bumpScale: .3 })));
}

/* ---------- vegetales ---------- */
function lechuga(radio = 1.78) {
  const geo = new THREE.RingGeometry(.02, radio, seg(200), seg(30));
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const t = Math.hypot(x, z) / radio;
    const k = 1 + (.07 * Math.sin(a * 7) + .04 * Math.sin(a * 17)) * t * t;
    const y = Math.sin(a * 9 + ruido(x, 0, z) * 3) * .19 * t ** 3 + Math.sin(a * 24) * .07 * t ** 4 + ruido(x * 2.5, 2, z * 2.5) * .09;
    p.setXYZ(i, x * k, y, z * k);
  }
  geo.computeVertexNormals();
  pintar(geo, (c, x, y, z) => {
    const a = Math.atan2(z, x);
    const r = Math.hypot(x, z) / radio;
    mancha(c, '#d5ea8c', '#3b8c1d', r * 1.15 - .15 + ruido(x * 4, 3, z * 4) * .3);
    if (Math.abs(Math.sin(a * 6 + r * 2)) > .95 && r < .85) c.lerp(new THREE.Color('#e9f5bd'), .55);
  });
  return grupo(malla(geo, materia({ vertexColors: true, roughness: .5, clearcoat: .3, side: THREE.DoubleSide, bumpScale: 2.5 })));
}

const caraTomate = lienzo(512, (g, s) => {
  const c = s / 2;
  const circulo = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  circulo(c, c, c, '#c81f16');
  circulo(c, c, c * .9, '#f4543c');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + .3;
    const x = c + Math.cos(a) * c * .5, y = c + Math.sin(a) * c * .5;
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#b5170f'; g.beginPath(); g.ellipse(0, 0, c * .2, c * .3, 0, 0, 7); g.fill(); g.restore();
    for (let k = 0; k < 9; k++) circulo(x + (azar() - .5) * c * .28, y + (azar() - .5) * c * .4, 8 + azar() * 4, '#ffdf9a');
  }
  circulo(c, c, c * .13, '#ff9a7c');
});
const piel = materia({ color: '#b9150d', roughness: .25, clearcoat: 1 });
function rodaja(radio, alto, lado, cara) {
  const tapa = materia({ map: cara, roughness: .28, clearcoat: .8, bumpScale: .5 });
  return malla(new THREE.CylinderGeometry(radio, radio, alto, seg(72), 1), [lado, tapa, tapa]);
}
function tomate() {
  const g = grupo();
  [[-.68, 0, .12, .3], [.7, .07, -.25, 1.9], [.12, .14, .65, 4]].forEach(([x, y, z, giro]) => {
    const r = rodaja(.82, .15, piel, caraTomate);
    r.position.set(x, y, z);
    r.rotation.set(.03, giro, -.04);
    g.add(r);
  });
  return g;
}

const caraPepino = lienzo(256, (g, s) => {
  const c = s / 2;
  g.fillStyle = '#d8eca6'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#7fae45'; g.lineWidth = 14; g.beginPath(); g.arc(c, c, c - 7, 0, 7); g.stroke();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.283, r = c * (.28 + .18 * azar());
    g.fillStyle = '#f6f2c4'; g.beginPath(); g.ellipse(c + Math.cos(a) * r, c + Math.sin(a) * r, 9, 5, a, 0, 7); g.fill();
  }
});
function pepino() {
  const verde = materia({ color: '#2f6b1c', clearcoat: .6 });
  const g = grupo();
  [[-1.55, 0, .75], [-1.15, .08, 1.15], [1.6, 0, .55], [1.25, .1, 1.05], [-1.3, .12, -.95]].forEach(([x, y, z]) => {
    const r = rodaja(.46, .1, verde, caraPepino);
    r.position.set(x, y, z);
    r.rotation.set((azar() - .5) * .25, azar() * 6, (azar() - .5) * .25);
    g.add(r);
  });
  return g;
}

const caraLimon = lienzo(256, (g, s) => {
  const c = s / 2;
  g.fillStyle = '#f1f6cf'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = '#b9d84a'; g.beginPath(); g.moveTo(c, c);
    g.arc(c, c, c - 18, (i / 9) * 6.283 + .05, ((i + 1) / 9) * 6.283 - .05); g.closePath(); g.fill();
  }
  g.strokeStyle = '#5d9a1e'; g.lineWidth = 12; g.beginPath(); g.arc(c, c, c - 6, 0, 7); g.stroke();
});
function gajo() {
  const cascara = materia({ color: '#6fb31f', clearcoat: .6, bumpScale: 3 });
  const pulpa = materia({ map: caraLimon, roughness: .2, clearcoat: 1, side: THREE.DoubleSide });
  const ang = Math.PI * .42;
  const g = grupo(malla(new THREE.SphereGeometry(.55, seg(40), seg(32), 0, ang), cascara));
  [[0, Math.PI], [ang, 0]].forEach(([phi, extra]) => {
    const cara = malla(new THREE.CircleGeometry(.55, seg(40), -Math.PI / 2, Math.PI), pulpa);
    cara.rotation.y = phi + extra;
    if (extra) cara.scale.x = 1;
    g.add(cara);
  });
  return g;
}
function limones() {
  const a = gajo(), b = gajo();
  a.position.set(-.55, 0, .1); a.rotation.set(.5, .4, 1.3);
  b.position.set(.6, .05, -.1); b.rotation.set(-.3, 2.3, 1.5);
  const g = grupo(a, b);
  g.scale.setScalar(.68);
  g.position.set(1.55, 0, .75);
  return grupo(g);
}

/* ---------- salsas ---------- */
// Un hilo de salsa: aplastado, de grosor irregular y con su propio recorrido.
function salsa(color, giro = 0, ancho = 1.15, grosor = .05, ondas = 9) {
  const pts = [];
  for (let i = 0; i <= ondas; i++) {
    const x = -ancho + (2 * ancho * i) / ondas;
    const tope = Math.sqrt(Math.max(.04, ancho * ancho - x * x)) * (.45 + .35 * Math.abs(ruido(i * 1.7, giro * 5, 2)));
    pts.push(new THREE.Vector3(x + ruido(i, giro * 9, 0) * .14, 0, (i % 2 ? 1 : -1) * tope));
  }
  const curva = new THREE.CatmullRomCurve3(pts);
  const mat = materia({ color, roughness: .14, clearcoat: 1, clearcoatRoughness: .08, bumpMap: null });
  const geo = new THREE.TubeGeometry(curva, seg(260), grosor, seg(14));
  geo.scale(1, .55, 1);
  const g = grupo(malla(geo, mat));
  [0, 1].forEach((t) => {
    const punta = malla(new THREE.SphereGeometry(grosor * 1.7, seg(16), seg(12)), mat);
    punta.scale.y = .5;
    punta.position.copy(curva.getPoint(t)).y = 0;
    g.add(punta);
  });
  g.rotation.y = giro;
  return g;
}

/* ---------- alitas, pechurinas y papas ---------- */
function alita(i) {
  const curva = new THREE.SplineCurve([[0, -.02], [.17, .04], [.15, .34], [.27, .68], [.43, 1.02], [.4, 1.3], [.22, 1.43], [0, 1.46]].map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.LatheGeometry(curva.getPoints(seg(60)), seg(72), Math.PI);
  geo.translate(0, -.75, 0);
  geo.scale(1, 1, .78);
  arrugar(geo, .06, 4 + (i % 3));
  pintar(geo, (c, x, y, z) => {
    const n = ruido(x * 5 + i, y * 5, z * 5);
    mancha(c, '#c25414', '#5a1204', n * 1.3 + .45);
    if (ruido(x * 11, y * 11 + i, z * 11) > .5) c.multiplyScalar(.55);
  });
  const g = grupo(malla(geo, materia({ vertexColors: true, roughness: .2, clearcoat: 1, clearcoatRoughness: .14, bumpScale: 2.5 })));
  const hueso = malla(new THREE.CylinderGeometry(.075, .095, .3, 16), materia({ color: '#e9d3a8' }));
  hueso.position.y = -.85;
  const nudo = malla(new THREE.SphereGeometry(.11, 16, 12), hueso.material);
  nudo.position.y = -1;
  g.add(hueso, nudo);
  return g;
}
function alitas() {
  const g = grupo();
  [[-1, 0, .35, .7], [.15, 0, .8, -1.9], [1.1, 0, .05, 2.4], [-.5, 0, -.7, -.5], [.65, 0, -.65, 1.2], [-.25, .48, .1, 2], [.55, .5, .2, -.9]].forEach(([x, y, z, giro], i) => {
    const a = alita(i);
    a.rotation.set(Math.PI / 2 - .12 + (azar() - .5) * .3, 0, giro);
    a.position.set(x, y, z);
    g.add(a);
  });
  return g;
}
function glaseado() {
  const g = grupo(salsa('#6e1505', .15, 1.35, .045, 11), salsa('#9c2a08', -.9, 1.0, .03, 7));
  const n = LIGERO ? 55 : 90;
  const sesamo = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, LIGERO ? 4 : 6), materia({ color: '#fbe8b8' }), n);
  const m = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    m.position.set((azar() - .5) * 2.6, (azar() - .5) * .22, (azar() - .5) * 2);
    m.rotation.set(azar(), azar() * 6, azar());
    m.scale.set(.046, .018, .028);
    m.updateMatrix();
    sesamo.setMatrixAt(i, m.matrix);
  }
  g.add(sesamo);
  return g;
}

function pechurina(i) {
  const geo = new THREE.SphereGeometry(1, seg(96), seg(64));
  geo.scale(.92, .3, .42);
  arrugar(geo, .11, 5.5 + i * .3);
  pintar(geo, (c, x, y, z) => {
    const n = ruido(x * 8 + i, y * 8, z * 8);
    mancha(c, '#f0ae3e', '#a3520c', n * 1.4 + .35);
    if (ruido(x * 18, y * 18, z * 18 + i) > .5) c.lerp(new THREE.Color('#ffd27a'), .6);
  });
  return grupo(malla(geo, materia({ vertexColors: true, roughness: .55, clearcoat: .25, bumpScale: 5 })));
}
function pechurinas() {
  const g = grupo();
  [[-.75, 0, .35, .5], [.75, 0, .4, -.6], [0, .05, -.55, 1.55], [-.15, .45, .1, -.2], [.5, .42, -.25, 1]].forEach(([x, y, z, giro], i) => {
    const t = pechurina(i);
    t.position.set(x, y, z);
    t.rotation.set((azar() - .5) * .3, giro, (azar() - .5) * .25);
    g.add(t);
  });
  return g;
}
function papas() {
  const g = grupo();
  const mat = materia({ vertexColors: true, roughness: .48, clearcoat: .25 });
  const formas = [1.05, 1.3, 1.6].map((largo, k) => {
    const geo = new THREE.BoxGeometry(.15, .15, largo, 1, 1, LIGERO ? 6 : 16);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin((p.getZ(i) / largo) * 3 + k) * .05);
    geo.computeVertexNormals();
    return pintar(geo, (c, x, y, z) => mancha(c, '#ffd45c', '#d8870f', Math.abs(z / largo) * 3 - .7 + ruido(x * 20, y * 20, z * 4) * .4));
  });
  const sueltas = [];
  const molde = new THREE.Object3D();
  const total = LIGERO ? 90 : 120;
  for (let i = 0; i < total; i++) {
    const a = azar() * 6.283, r = Math.sqrt(azar()) * 1.2;
    molde.position.set(Math.cos(a) * r, (azar() - .5) * .34 * (1.6 - r), Math.sin(a) * r * .85);
    molde.rotation.set((azar() - .5) * .45, azar() * 6.283, (azar() - .5) * .5);
    molde.updateMatrix();
    sueltas.push(formas[i % 3].clone().applyMatrix4(molde.matrix));
  }
  g.add(malla(mergeGeometries(sueltas), mat));
  return g;
}

/* ---------- platos: capas de abajo hacia arriba ---------- */
// y = altura con el plato armado
const capa = (nombre, detalle, y, crear, extra) => ({ nombre, detalle, y, crear, ...extra });

export const PLATOS = [
  { id: 'hamburguesa', nombre: 'Hamburguesa', palabra: 'BURGER', frase: 'Carne a la parrilla y queso que se derrite por los lados.', fondo: '#ffbe1f', tinta: '#1c1006', capas: [
    capa('Pan de abajo', 'Base suave que recoge los jugos.', -1, panAbajo),
    capa('Lechuga', 'Fresca y crujiente.', -.68, () => lechuga()),
    capa('Tomate', 'En rodajas.', -.56, tomate),
    capa('Carne a la parrilla', 'Sellada, con marcas de la parrilla.', -.2, carne),
    capa('Queso amarillo', 'Derretido sobre la carne caliente.', .08, () => queso()),
    capa('Salsas', 'Kétchup y mayonesa.', .16, () => grupo(salsa('#c8160d', .5, 1.1, .055, 7), salsa('#fff3d8', -.65, 1.0, .048, 6))),
    capa('Pan de arriba', 'Dorado y con ajonjolí.', .14, panArriba)] },
  { id: 'sandwich', nombre: 'Sándwich de pechuga', palabra: 'SÁNDWICH', frase: 'Pan a la plancha, pechuga de pollo y queso que se escurre.', fondo: '#f4561d', tinta: '#fff8ee', capas: [
    capa('Pan tostado', 'Marcado en la plancha.', -.85, () => panPlancha(false)),
    capa('Lechuga', 'Fresca y crujiente.', -.57, () => lechuga(1.62)),
    capa('Tomate', 'En rodajas.', -.45, tomate),
    capa('Pechuga de pollo', 'A la plancha, jugosa.', -.17, pechuga),
    capa('Queso derretido', 'Cae por los bordes.', .05, () => queso(2.7, 1.3)),
    capa('Pan de arriba', 'Crujiente por fuera.', .3, () => panPlancha(true))] },
  { id: 'alitas', nombre: 'Alitas BBQ', palabra: 'ALITAS', frase: 'Glaseadas, brillantes y con ajonjolí.', fondo: '#a4121b', tinta: '#fff4ec', capas: [
    capa('Lechuga', 'La cama del plato.', -.72, () => lechuga(2.05)),
    capa('Pepino', 'Rodajas frescas.', -.56, pepino),
    capa('Alitas', 'Doraditas.', -.28, alitas, { base: true }),
    capa('Salsa BBQ y ajonjolí', 'Dulce y ahumada.', .52, glaseado, { encima: .92 }),
    capa('Limón', 'Para exprimir al momento.', -.2, limones)] },
  { id: 'pechurinas', nombre: 'Pechurinas con papas', palabra: 'CRUNCH', frase: 'Pechurinas empanizadas sobre papas fritas, con las tres salsas.', fondo: '#14674a', tinta: '#f4fbe9', capas: [
    capa('Papas fritas', 'Doradas, recién salidas.', -.75, papas),
    capa('Pechurinas', 'Empanizadas y crujientes.', -.28, pechurinas, { base: true }),
    capa('Kétchup', 'En zigzag.', .46, () => salsa('#c8160d', .45, 1.15, .042, 8), { encima: .9 }),
    capa('Mayonesa', 'Cremosa.', .5, () => salsa('#fff3d8', -.55, 1.05, .04, 6), { encima: .9 }),
    capa('Mostaza', 'El toque amarillo.', .54, () => salsa('#ffc400', 1.5, .8, .036, 5), { encima: .9 }),
    capa('Limón', 'Para exprimir al momento.', -.45, limones)] },
];

/* Piezas pequeñas que flotan alrededor de cada plato. */
export function flotantes(id) {
  const chico = (o, s) => { o.scale.setScalar(s); return o; };
  const uno = (color) => { const r = rodaja(.82, .15, piel, caraTomate); return grupo(r); };
  const hoja = () => lechuga(1);
  const creadores = {
    hamburguesa: [() => chico(uno(), .42), () => chico(hoja(), .36), () => chico(gajoSemilla(), .9), () => chico(uno(), .32), () => chico(hoja(), .28), () => chico(gajoSemilla(), .7)],
    sandwich: [() => chico(uno(), .42), () => chico(hoja(), .38), () => chico(uno(), .3), () => chico(hoja(), .26)],
    alitas: [() => chico(gajo(), .7), () => chico(hoja(), .32), () => chico(gajo(), .5), () => chico(hoja(), .26)],
    pechurinas: [() => chico(gajo(), .65), () => chico(papas1(), 1), () => chico(gajo(), .45), () => chico(papas1(), .8)],
  };
  return creadores[id].map((f) => f());
}
function gajoSemilla() {
  const m = malla(new THREE.SphereGeometry(1, 20, 14), materia({ color: '#fff0c9', roughness: .35 }));
  m.scale.set(.22, .08, .13);
  return grupo(m);
}
function papas1() {
  const m = malla(new THREE.BoxGeometry(.11, .11, .85, 2, 2, 4), materia({ color: '#ffc740' }));
  return grupo(m);
}

/* ---------- salsas y semillas posadas sobre la comida ---------- */
const N = 200, MITAD = 2.6;
const celda = (v) => Math.floor(((v + MITAD) / (2 * MITAD)) * N);

// Mapa de alturas visto desde arriba de las capas que sirven de base.
function relieve(bases) {
  const mapa = new Float32Array(N * N).fill(-Infinity);
  const poner = (i, j, y) => { if (i >= 0 && j >= 0 && i < N && j < N && y > mapa[j * N + i]) mapa[j * N + i] = y; };
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  bases.forEach((base) => base.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index;
    const total = idx ? idx.count : pos.count;
    for (let t = 0; t < total; t += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k).applyMatrix4(o.matrixWorld));
      const [a, b, c] = v;
      v.forEach((p) => poner(celda(p.x), celda(p.z), p.y));
      const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(det) < 1e-9) continue;
      for (let j = celda(Math.min(a.z, b.z, c.z)); j <= celda(Math.max(a.z, b.z, c.z)); j++) {
        for (let i = celda(Math.min(a.x, b.x, c.x)); i <= celda(Math.max(a.x, b.x, c.x)); i++) {
          const x = ((i + .5) / N) * 2 * MITAD - MITAD, z = ((j + .5) / N) * 2 * MITAD - MITAD;
          const l1 = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det;
          const l2 = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
          if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) poner(i, j, l1 * a.y + l2 * b.y + (1 - l1 - l2) * c.y);
        }
      }
    }
  }));
  return (x, z) => {
    const i = celda(x), j = celda(z);
    return i >= 0 && j >= 0 && i < N && j < N ? mapa[j * N + i] : -Infinity;
  };
}

// Si un punto cae fuera de la comida, se acerca al centro hasta encontrarla.
function apoyo(alto, x, z) {
  for (let n = 0; n < 24; n++) {
    const h = alto(x, z);
    if (h > -Infinity) return { x, z, h };
    x *= .9;
    z *= .9;
  }
  return { x, z, h: 0 };
}

function posarMalla(malla, alto, pie) {
  const geo = malla.geometry, pos = geo.attributes.position;
  const inversa = malla.matrixWorld.clone().invert();
  const mundo = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(malla.matrixWorld));
  const base = new THREE.Vector3().setFromMatrixPosition(malla.parent.matrixWorld).y;
  // un tubo se posa anillo por anillo; las puntas, enteras
  const lado = geo.type === 'TubeGeometry' ? geo.parameters.radialSegments + 1 : mundo.length;
  const anillos = [];
  for (let i = 0; i < mundo.length; i += lado) {
    const puntos = mundo.slice(i, i + lado);
    const c = puntos.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(puntos.length);
    const a = apoyo(alto, c.x * pie, c.z * pie);
    anillos.push({ puntos, c, a });
  }
  // se suaviza para que el hilo no se hunda entre pieza y pieza
  const ventana = (lista, i, r) => lista.slice(Math.max(0, i - r), i + r + 1);
  const techos = anillos.map((_, i) => Math.max(...ventana(anillos, i, seg(5)).map((v) => v.a.h)));
  const alturas = anillos.map((v, i) => Math.max(v.a.h, ventana(techos, i, seg(7)).reduce((s, h) => s + h, 0) / ventana(techos, i, seg(7)).length));
  const destino = new Float32Array(pos.count * 3);
  let n = 0;
  anillos.forEach(({ puntos, c, a }, i) => puntos.forEach((p) => {
    const q = new THREE.Vector3(a.x + (p.x - c.x), alturas[i] + .03 + (p.y - base), a.z + (p.z - c.z)).applyMatrix4(inversa);
    q.toArray(destino, n);
    n += 3;
  }));
  const copia = geo.clone();
  copia.setAttribute('position', new THREE.BufferAttribute(destino, 3));
  copia.computeVertexNormals();
  geo.morphAttributes.position = [copia.attributes.position];
  geo.morphAttributes.normal = [copia.attributes.normal];
  malla.updateMorphTargets();
  malla.frustumCulled = false;
  return (t) => { malla.morphTargetInfluences[0] = 1 - t; };
}

function posarSemillas(semillas, alto) {
  const base = new THREE.Vector3().setFromMatrixPosition(semillas.parent.matrixWorld).y;
  const sueltas = [], posadas = [];
  const m = new THREE.Matrix4(), arriba = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < semillas.count; i++) {
    semillas.getMatrixAt(i, m);
    const s = { p: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Vector3() };
    m.decompose(s.p, s.q, s.e);
    sueltas.push(s);
    let x = 0, z = 0, h = -Infinity;
    for (let n = 0; n < 60 && h === -Infinity; n++) {
      x = (azar() - .5) * 3;
      z = (azar() - .5) * 2.4;
      h = alto(x, z);
    }
    const d = .07;
    const pendiente = (a, b) => (a > -Infinity && b > -Infinity ? THREE.MathUtils.clamp((a - b) / (2 * d), -1.2, 1.2) : 0);
    const normal = new THREE.Vector3(pendiente(alto(x - d, z), alto(x + d, z)), 1, pendiente(alto(x, z - d), alto(x, z + d))).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(arriba, normal).multiply(new THREE.Quaternion().setFromAxisAngle(arriba, azar() * 6));
    posadas.push({ p: new THREE.Vector3(x, (h === -Infinity ? 0 : h) - base + .02, z), q, e: s.e });
  }
  const p = new THREE.Vector3(), q = new THREE.Quaternion();
  semillas.frustumCulled = false;
  return (t) => {
    posadas.forEach((a, i) => {
      const b = sueltas[i];
      semillas.setMatrixAt(i, m.compose(p.lerpVectors(a.p, b.p, t), q.slerpQuaternions(a.q, b.q, t), a.e));
    });
    semillas.instanceMatrix.needsUpdate = true;
  };
}

/** Devuelve cómo mover cada capa de "encima": 0 = posada, 1 = separada. */
export function posar(raiz, capas) {
  if (!capas.some((c) => c.encima)) return;
  raiz.updateMatrixWorld(true);
  const alto = relieve(capas.filter((c) => c.base).map((c) => c.objeto));
  capas.filter((c) => c.encima).forEach((c) => {
    const pasos = [];
    c.objeto.traverse((o) => {
      if (o.isInstancedMesh) pasos.push(posarSemillas(o, alto));
      else if (o.isMesh) pasos.push(posarMalla(o, alto, c.encima));
    });
    let antes = -1;
    c.posar = (t) => {
      if (Math.abs(t - antes) < .001) return;
      antes = t;
      pasos.forEach((f) => f(t));
    };
    c.posar(0);
  });
}
