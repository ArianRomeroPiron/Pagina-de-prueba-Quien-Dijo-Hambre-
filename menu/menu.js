import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PLATOS, flotantes, posar, LIGERO } from './comida3d.js?v=3';

const WHATSAPP = '18094494585';
const OTROS = ['Yaroas', 'Longaniza', 'Salchipapa', 'Costillas', 'Filetes de cerdo', 'Sándwiches de pollo'];

const $ = (s) => document.querySelector(s);
const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (t) => t * t * (3 - 2 * t);
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Pedido ---------- */
let pedido = {};
try { pedido = JSON.parse(localStorage.getItem('qdh-pedido')) || {}; } catch { pedido = {}; }
function pintarPedido() {
  try { localStorage.setItem('qdh-pedido', JSON.stringify(pedido)); } catch { /* sin almacenamiento */ }
  const lineas = Object.entries(pedido);
  $('#cuenta').textContent = lineas.reduce((s, [, c]) => s + c, 0);
  $('#lineas').innerHTML = lineas.map(([n, c]) => `<li><span>${n}</span>
    <button type="button" data-n="${n}" data-d="-1" aria-label="Quitar uno de ${n}">−</button><b>${c}</b>
    <button type="button" data-n="${n}" data-d="1" aria-label="Sumar uno de ${n}">+</button></li>`).join('');
  $('#flotante').hidden = lineas.length === 0;
  $('#flotante b').textContent = $('#cuenta').textContent;
  $('#vacio').hidden = lineas.length > 0;
  $('#enviar').hidden = lineas.length === 0;
}
let reloj;
function sumar(nombre, cuantos = 1) {
  pedido[nombre] = (pedido[nombre] || 0) + cuantos;
  pintarPedido();
  $('#aviso').textContent = `Añadido a tu pedido: ${nombre}`;
  $('#aviso').classList.add('visible');
  clearTimeout(reloj);
  reloj = setTimeout(() => $('#aviso').classList.remove('visible'), 2200);
}
$('#lineas').onclick = (e) => {
  const b = e.target.closest('[data-n]');
  if (!b) return;
  const { n, d } = b.dataset;
  pedido[n] += +d;
  if (pedido[n] < 1) delete pedido[n];
  pintarPedido();
};
$('#abrirPedido').onclick = $('#flotante').onclick = () => $('#pedido').showModal();
$('#enviar').onclick = () => {
  const texto = ['Hola, quiero pedir:', ...Object.entries(pedido).map(([n, c]) => `• ${c} × ${n}`), '¿Cuánto sería?'].join('\n');
  window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
};
$('#pedirJueves').onclick = () => { sumar('Hamburguesa', 2); $('#pedido').showModal(); };
$('#lista').innerHTML = OTROS.map((n) => `<li><span>${n}</span><button type="button" class="pill" data-sumar="${n}">Añadir</button></li>`).join('');
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sumar]');
  if (b) sumar(b.dataset.sumar);
  if (e.target.tagName === 'DIALOG') e.target.close();
});
pintarPedido();

/* ---------- Escena 3D ---------- */
const escena = $('#escena');
const lienzo = $('#lienzo');
const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
let nitidez = Math.min(devicePixelRatio, LIGERO ? 1.3 : 1.6);
render.toneMapping = THREE.ACESFilmicToneMapping;
render.toneMappingExposure = 1.05;
render.shadowMap.enabled = !LIGERO;     // las sombras duplican el trabajo en el teléfono
render.shadowMap.type = THREE.PCFSoftShadowMap;

const mundo = new THREE.Scene();
mundo.environment = new THREE.PMREMGenerator(render).fromScene(new RoomEnvironment(), .04).texture;
mundo.environmentIntensity = .5;
const camara = new THREE.PerspectiveCamera(30, 1, .1, 100);
const sol = new THREE.DirectionalLight('#fff1dc', 2.6);
sol.position.set(-5, 8, 6);
sol.castShadow = true;
sol.shadow.mapSize.set(1024, 1024);
Object.assign(sol.shadow.camera, { left: -5, right: 5, top: 6, bottom: -6 });
sol.shadow.bias = -.0004;
sol.shadow.normalBias = .03;
const contra = new THREE.DirectionalLight('#ffd9a0', 1.4);
contra.position.set(6, 3, -5);
mundo.add(sol, contra, new THREE.AmbientLight('#fff', .25));

const platos = PLATOS.map((datos, i) => {
  const raiz = new THREE.Group();
  const capas = datos.capas.map((c) => {
    const objeto = c.crear();
    objeto.position.y = c.y;
    raiz.add(objeto);
    return { ...c, objeto };
  });
  posar(raiz, capas);
  const aire = new THREE.Group();
  flotantes(datos.id).slice(0, LIGERO ? 3 : 9).forEach((o, k, todos) => {
    const a = (k / todos.length) * Math.PI * 2 + i;
    o.userData = { a, r: 3 + (k % 3) * .55, y: Math.sin(a * 2.3 + k) * 1.7, v: .4 + (k % 3) * .25 };
    o.rotation.set(a, a * 2, a / 2);
    aire.add(o);
  });
  mundo.add(raiz, aire);
  return { ...datos, raiz, aire, capas };
});

/* ---------- Estado ---------- */
const seccion = $('#platos');
seccion.style.height = `${100 + (platos.length - 1) * 120}svh`;
let ancho = 1, alto = 1, movil = false;
let indice = -1;
let explorando = false;
let abierto = 0;      // 0 armado, 1 separado
let foco = -1;        // capa en detalle
let giro = 0, giroMeta = 0;
let u = 0;            // plato en pantalla (con decimales mientras cambia)
const mira = new THREE.Vector3();
let distancia = 13;
let altoTexto = 180;
const vigiaTexto = new ResizeObserver(() => { altoTexto = $(explorando ? '#detalle' : '#info').offsetHeight || altoTexto; });
vigiaTexto.observe($('#info'));
vigiaTexto.observe($('#detalle'));
let subida = 0;       // cuánto se sube la imagen para no quedar bajo el texto

function medir() {
  ancho = escena.clientWidth;
  alto = escena.clientHeight;
  movil = ancho < 900 && alto > ancho;
  render.setPixelRatio(nitidez);
  render.setSize(ancho, alto, false);
  camara.aspect = ancho / alto;
  camara.updateProjectionMatrix();
}

// se mide con el alto de la escena: no cambia cuando el navegador del teléfono esconde su barra
const avance = () => limitar((scrollY - seccion.offsetTop) / Math.max(1, seccion.offsetHeight - alto));
function platoSegunScroll() {
  const v = avance() * (platos.length - 1);
  const i = Math.min(platos.length - 2, Math.floor(v));
  return i + suave(limitar((v - i - .2) / .6)); // se queda quieto en cada plato
}
const irPlato = (i, inmediato) => scrollTo({ top: seccion.offsetTop + (i / (platos.length - 1)) * (seccion.offsetHeight - alto), behavior: inmediato || quieto ? 'instant' : 'smooth' });

function mostrarPlato(i) {
  indice = i;
  const p = platos[i];
  $('#nombre').textContent = p.nombre;
  $('#frase').textContent = p.frase;
  $('#palabra').textContent = p.palabra;
  escena.style.setProperty('--tinta', p.tinta);
  document.querySelectorAll('#puntos button').forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  lienzo.setAttribute('aria-label', `${p.nombre} en tres dimensiones`);
  ajustarPalabra();
}
function ajustarPalabra() {
  const el = $('#palabra');
  el.style.fontSize = '100px';
  el.style.fontSize = `${Math.min((100 * ancho * .96) / el.scrollWidth, alto * .42)}px`;
}

/* ---------- Capa por capa ---------- */
function explorar() {
  const i = Math.round(u);
  irPlato(i, true);
  explorando = true;
  foco = -1;
  giroMeta = .35;
  escena.classList.add('explorando');
  document.documentElement.classList.add('fijo');
  $('#rotulos').innerHTML = platos[i].capas.map((c, k) => `<button type="button" data-capa="${k}">${c.nombre}</button>`).join('');
  pintarDetalle();
  if (!history.state?.capas) history.pushState({ capas: true }, '');
  $('#cerrar').focus({ preventScroll: true });
}
function cerrar(desdeAtras) {
  if (desdeAtras !== true && history.state?.capas) history.back();
  explorando = false;
  foco = -1;
  giroMeta = 0;
  escena.classList.remove('explorando');
  document.documentElement.classList.remove('fijo');
  $('#explorar').focus({ preventScroll: true });
}
function enfocar(k) {
  foco = limitar(k, -1, platos[indice].capas.length - 1);
  pintarDetalle();
}
function pintarDetalle() {
  const p = platos[indice];
  const c = p.capas[foco];
  $('#capaNombre').textContent = c ? c.nombre : p.nombre;
  $('#capaDetalle').textContent = c ? c.detalle : 'Toca una capa para verla de cerca. Arrastra para girar.';
  document.querySelectorAll('#rotulos button').forEach((b, k) => b.classList.toggle('activo', k === foco));
}
$('#explorar').onclick = explorar;
$('#cerrar').onclick = () => cerrar();
history.scrollRestoration = 'manual';
addEventListener('popstate', () => { if (explorando) cerrar(true); });
// Se recorre de arriba (pan) hacia abajo.
$('#siguiente').onclick = () => enfocar(foco === -1 ? platos[indice].capas.length - 1 : foco - 1);
$('#anterior').onclick = () => enfocar(foco === -1 || foco === platos[indice].capas.length - 1 ? -1 : foco + 1);
$('#rotulos').onclick = (e) => { const b = e.target.closest('[data-capa]'); if (b) enfocar(foco === +b.dataset.capa ? -1 : +b.dataset.capa); };
$('#sumar').onclick = () => sumar(platos[indice].nombre);
$('#puntos').innerHTML = platos.map((p, i) => `<button type="button" aria-label="${p.nombre}" style="--c:${p.fondo}" data-ir="${i}"></button>`).join('');
$('#puntos').onclick = (e) => { const b = e.target.closest('[data-ir]'); if (b) irPlato(+b.dataset.ir); };

addEventListener('keydown', (e) => {
  if (!explorando || $('#pedido').open) return;
  if (e.key === 'Escape') cerrar();
  if (e.key === 'ArrowDown') { e.preventDefault(); $('#siguiente').click(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); $('#anterior').click(); }
});
let esperaRueda = 0;
escena.addEventListener('wheel', (e) => {
  if (!explorando) return;
  e.preventDefault();
  if (performance.now() < esperaRueda || Math.abs(e.deltaY) < 8) return;
  esperaRueda = performance.now() + 420;
  $(e.deltaY > 0 ? '#siguiente' : '#anterior').click();
}, { passive: false });

let toque = null;
lienzo.addEventListener('pointerdown', (e) => { toque = { x: e.clientX, y: e.clientY, g: giroMeta, movido: false }; });
addEventListener('pointermove', (e) => {
  if (!toque) return;
  const dx = e.clientX - toque.x;
  if (Math.abs(dx) > 6 || Math.abs(e.clientY - toque.y) > 6) toque.movido = true;
  giroMeta = toque.g + dx * .01;
});
addEventListener('pointerup', (e) => {
  if (!toque) return;
  const dy = e.clientY - toque.y;
  if (explorando && Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(e.clientX - toque.x)) $(dy < 0 ? '#siguiente' : '#anterior').click();
  else if (!toque.movido && !explorando) explorar();
  else if (!toque.movido && foco >= 0) enfocar(-1);
  toque = null;
});
addEventListener('pointercancel', () => { toque = null; });

/* ---------- Dibujo ---------- */
const fondoA = new THREE.Color(), fondoB = new THREE.Color();
const punto = new THREE.Vector3();
let antes = performance.now();
let colorPuesto = '';
let lentos = 0, medidos = 0;
let tiempo = 0;

function dibujar(ahora = performance.now()) {
  const dt = limitar((ahora - antes) / 1000, 0, .05);
  antes = ahora;
  if (!quieto) tiempo += dt;
  const k = quieto ? 1 : 1 - Math.pow(.0015, dt);   // suavizado independiente de los fps
  if (!explorando) u = limitar(u + (platoSegunScroll() - u) * k, 0, platos.length - 1);
  const i = Math.round(u);
  if (i !== indice) mostrarPlato(i);
  abierto += ((explorando ? 1 : 0) - abierto) * k * .8;
  giro += (giroMeta - giro) * k;

  const a = Math.floor(u), b = Math.min(platos.length - 1, a + 1);
  fondoA.set(platos[a].fondo).lerp(fondoB.set(platos[b].fondo), u - a);
  const color = `#${fondoA.getHexString()}`;
  if (color !== colorPuesto) escena.style.backgroundColor = colorPuesto = color;

  const n = platos[i].capas.length;
  const paso = movil ? .86 : .92;
  const desplazar = movil ? -.55 : -1.5;      // deja sitio a los rótulos
  platos.forEach((p, j) => {
    const d = j - u;
    const visible = Math.abs(d) < .93;
    p.raiz.visible = p.aire.visible = visible;
    if (!visible) return;
    const sep = j === i ? abierto : 0;
    p.raiz.position.set(d * (movil ? 4.2 : 7.5) + desplazar * sep, -d * (movil ? 4.5 : 2.8) + (movil ? 0 : .15 * (1 - sep)), 0);
    p.raiz.rotation.set(.04, d * 2.6 + giro + (explorando || quieto ? 0 : Math.sin(tiempo * .5) * .35), -d * .25);
    p.raiz.scale.setScalar((movil ? .9 : 1.08) * (1 - Math.abs(d) * .3));
    p.capas.forEach((c, m) => {
      const separada = (m - (p.capas.length - 1) / 2) * paso;
      c.objeto.position.y = THREE.MathUtils.lerp(c.y, separada, suave(limitar(sep)));
      c.posar?.(suave(limitar(sep)));
    });
    p.aire.visible = sep < .6;
    p.aire.children.forEach((o) => {
      const { a: ang, r, y, v } = o.userData;
      const abre = 1 + sep * 1.6 + Math.abs(d);
      o.position.set(Math.cos(ang + tiempo * .08) * r * abre * (movil ? .62 : 1.2), y - d * 8 * (1 + v) + Math.sin(tiempo * v + ang) * .22, Math.sin(ang + tiempo * .08) * r * .55 - .5);
      o.rotation.x += dt * v * .35 * (quieto ? 0 : 1);
      o.rotation.y += dt * v * .5 * (quieto ? 0 : 1);
    });
  });

  // cámara: plato entero, despiece completo o una capa de cerca
  const actual = platos[i];
  let metaDist = 12.5;
  let metaY = -.35;
  let metaX = 0;
  let metaSubida = 0;
  if (explorando) {
    metaDist = Math.max(18.5, n * 3);
    metaY = .35;
    if (foco >= 0) {
      metaY = actual.capas[foco].objeto.position.y * actual.raiz.scale.y;
      metaX = actual.raiz.position.x * .75;
      metaDist = 11;
    }
  }
  if (movil) {
    const techo = explorando ? 75 : 125;
    const pie = altoTexto + 16;
    const hueco = Math.max(.25, (alto - techo - pie) / alto);
    const anchoPara = (r) => r / (.268 * camara.aspect);           // que quepa de lado
    const altoPara = (h) => h / (.536 * hueco);                    // que quepa en el hueco
    metaSubida = (pie - techo) / 2;
    metaY = 0;
    if (!explorando) metaDist = Math.max(anchoPara(2.15), altoPara(3.1));
    else if (foco < 0) metaDist = Math.max(anchoPara(2.75), altoPara((n - 1) * paso + 2));
    else {
      metaY = actual.capas[foco].objeto.position.y * actual.raiz.scale.y;
      metaX = actual.raiz.position.x;
      metaDist = Math.max(anchoPara(1.85), altoPara(2.4));
    }
  }
  subida += (metaSubida - subida) * k;
  camara.setViewOffset(ancho, alto, 0, subida, ancho, alto);
  distancia += (metaDist - distancia) * k;
  mira.x += (metaX - mira.x) * k;
  mira.y += (metaY - mira.y) * k;
  const elev = explorando ? (foco >= 0 ? .42 : .2) : .27;
  camara.position.set(mira.x, mira.y + Math.sin(elev) * distancia, Math.cos(elev) * distancia);
  camara.lookAt(mira);

  // En el despiece, las capas vecinas a la enfocada se apartan para no taparla.
  if (explorando && foco >= 0) actual.capas.forEach((c, m) => { if (m !== foco) c.objeto.position.y += Math.sign(m - foco) * .9 * abierto; });

  render.render(mundo, camara);
  if (explorando) colocarRotulos(actual);
  $('#palabra').style.transform = `translate(-50%, -50%) translateX(${(i - u) * 70}vw)`;
}

function colocarRotulos(p) {
  const botones = $('#rotulos').children;
  p.raiz.updateMatrixWorld();
  p.capas.forEach((c, k) => {
    punto.set(p.raiz.position.x, p.raiz.position.y + c.objeto.position.y * p.raiz.scale.y + .1, 0).project(camara);
    const y = (-punto.y * .5 + .5) * alto;
    const x = (punto.x * .5 + .5) * ancho;
    const borde = movil ? ancho * .62 : Math.min(ancho - 220, x + alto * (foco >= 0 ? .42 : .24));
    const b = botones[k];
    if (!b) return;
    b.style.transform = `translate(${borde}px, ${y}px) translateY(-50%)`;
    // de cerca en el teléfono el nombre ya sale abajo: los rótulos estorban
    const ver = !(movil && foco >= 0) && y > 80 && y < alto - (movil ? 190 : 30);
    b.style.opacity = ver ? limitar(abierto * 1.4 - .4) : 0;
    b.style.pointerEvents = ver ? 'auto' : 'none';
  });
}

let enPantalla = true;
new IntersectionObserver(([e]) => {
  enPantalla = e.intersectionRatio > .02;
  document.body.classList.toggle('abajo', !enPantalla);
}, { threshold: [0, .02, .05] }).observe(escena);
// A toda velocidad solo mientras algo se mueve; en reposo, la mitad de cuadros (o menos batería).
let ultimoMovimiento = performance.now(), ultimoCuadro = 0, saltados = 0;
const despertar = () => { ultimoMovimiento = performance.now(); };
['scroll', 'pointerdown', 'pointermove', 'click', 'keydown', 'resize'].forEach((t) => addEventListener(t, despertar, { passive: true }));
function bucle(ahora) {
  requestAnimationFrame(bucle);
  if (!enPantalla || document.querySelector('dialog[open]')) return;
  const reposo = ahora - ultimoMovimiento > 1500;
  if (reposo && LIGERO && ahora - ultimoCuadro < 30) return;
  // si el teléfono no llega, se baja la nitidez una vez
  if (!reposo && LIGERO && nitidez > 1 && ultimoCuadro && ahora - ultimoCuadro < 200) {
    medidos += 1;
    if (ahora - ultimoCuadro > 28) lentos += 1;
    if (medidos === 90) {
      if (lentos > 35) { nitidez = 1; medir(); }
      medidos = lentos = 0;
    }
  }
  ultimoCuadro = ahora;
  dibujar(ahora);
}
addEventListener('resize', () => { medir(); ajustarPalabra(); dibujar(); });
medir();
u = platoSegunScroll();
mostrarPlato(Math.round(u));
dibujar();
$('#cargando').remove();
document.fonts.ready.then(ajustarPalabra);
requestAnimationFrame(bucle);

// Para revisar la escena cuando la pestaña no anima (pruebas).
window.qdh = { peso: () => { render.render(mundo, camara); return { dibujos: render.info.render.calls, triangulos: render.info.render.triangles, pixeles: render.domElement.width * render.domElement.height }; }, asentar(veces = 60) { for (let n = 0; n < veces; n++) { antes = performance.now() - 50; dibujar(); } }, explorar, cerrar, enfocar, irPlato };
