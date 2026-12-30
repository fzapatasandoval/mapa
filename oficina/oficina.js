import { leerEventos, construirMapa, evaluar, clave } from '../logica.js';
import { leerFiguras } from '../figuras.js';
import { guardado, dueno, pedir, vigilarVersion } from '../comun.js';
import { leerOficina, estadoOficina, repartirSalas } from './estado.js';
import { armarHistorial } from '../historial.js';
import { crearHistorial } from '../panel-historial.js';
import { crearEscena, crearBot, soltarBot, punto, LUZ } from './escena.js';
import { oficinaEjemplo, figurasEjemplo, avisosEjemplo } from './ejemplo.js';

const LECTURA_MS = 10000, SIN_LECTURA_MS = 180000, CUADRO_MS = 1000 / 30, VELOCIDAD = 1.35, FRENTE = Math.PI / 4;
const $ = (id) => document.getElementById(id);
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const conexion = { repo: guardado.leer('repo') || (dueno ? `${dueno}/mapa-datos` : ''), llave: guardado.leer('llave') };
let datosHistorial = null, versionHistorial = 0, verHistorial = false, ejemplo = false, paso = 0, cfg = null, figuras = new Map(), mapa = null, etag = null, ultima = 0, error = '', escena = null, ahora = null, salas = new Map(), turno = 0;
const actores = new Map(), fantasmas = new Map();

function el(tag, props = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k === 'clase' ? (n.className = v) : k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...hijos.filter((h) => h != null && h !== ''));
  return n;
}
const hora = (t) => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });

// ---------- Datos ----------
let eventos = [], leido = null;
function recibir(texto) {
  if (texto === leido) return;
  leido = texto;
  eventos = leerEventos(texto).eventos;
  mapa = construirMapa(eventos);
  renovarHistorial();
}
function renovarHistorial() {
  // Aquí solo cuenta lo que hizo alguien de la oficina.
  const h = armarHistorial(eventos, mapa.destinos), suyos = new Set(cfg.pisos.flatMap((p) => p.bots.map(clave))), es = (b) => b && suyos.has(clave(b));
  versionHistorial++;
  datosHistorial = { tareas: h.tareas.filter((t) => t.bots.some(es)), previas: h.previas.filter((p) => es(p.bot)), sinCierre: h.sinCierre.filter((s) => es(s.bot)), enCurso: h.enCurso.filter((s) => es(s.bot)) };
}
async function ciclo() {
  const mio = ++turno;
  try {
    if (ejemplo) {
      if (!cfg) { cfg = leerOficina(oficinaEjemplo); figuras = leerFiguras(figurasEjemplo, clave); }
      recibir(avisosEjemplo(paso++)); ultima = Date.now(); error = '';
    } else if (!document.hidden) {
      if (!cfg) {
        const [o, f] = await Promise.all([pedir(conexion.repo, conexion.llave, null, 'oficina.json'), pedir(conexion.repo, conexion.llave, null, 'figuras.json').catch(() => null)]);
        if (mio !== turno) return;
        cfg = leerOficina(o.texto); figuras = leerFiguras(f?.texto || '', clave);
      }
      const r = await pedir(conexion.repo, conexion.llave, etag);
      if (mio !== turno) return;
      if (r) { recibir(r.texto); etag = r.etag; }
      ultima = Date.now(); error = '';
    }
  } catch (e) {
    if (mio !== turno) return;
    error = !cfg && e.message.startsWith('No encuentro') ? 'Falta el archivo oficina.json en tu repositorio de datos.' : e.message;
  }
  actualizar();
  setTimeout(() => { if (mio === turno) ciclo(); }, ejemplo ? 14000 : LECTURA_MS);
}

function actualizar() {
  $('estado').className = error ? 'mal' : '';
  $('estado').textContent = error ? error + (ultima ? ` Último dato: ${hora(ultima)}.` : '') : ejemplo ? 'Ejemplo: datos inventados' : ultima ? `Revisado ${hora(ultima)}` : 'Cargando…';
  if (!cfg || !mapa) return;
  if (!escena) { try { abrir(); } catch (e) { console.error(e); aviso('Tu navegador no pudo mostrar el 3D', 'Prueba con Chrome actualizado y la aceleración gráfica activada.'); turno++; return; } }
  const v = evaluar(mapa, Date.now());
  if (Date.now() - ultima > SIN_LECTURA_MS) v.paralelas = [];
  ahora = estadoOficina(cfg, mapa, v);
  if (verHistorial && datosHistorial.enCurso.length) renovarHistorial();
  salas = repartirSalas(ahora.reuniones, salas);
  ahora.bots.forEach((b, i) => {
    let a = actores.get(b.k);
    if (!a) actores.set(b.k, (a = nuevoActor(b, i)));
    const antes = a.estado; a.estado = b.estado; a.punto.className = b.estado;
    // Al escritorio va solo quien trabaja. Los libres y los que esperan una aprobación pasean.
    if (!antes || (antes === 'trabajando') !== (b.estado === 'trabajando')) { a.sentado = false; a.ruta = null; a.espera = antes ? 1 : 0; if (b.estado === 'trabajando') irA(a, a.puesto); }
  });
  const deben = new Set();
  for (const r of ahora.reuniones) {
    const s = salas.get(r.id); if (s === undefined) continue;
    r.bots.slice(0, 6).forEach((k, i) => {
      const id = `${r.id}|${k}`; deben.add(id);
      const f = fantasmas.get(id); if (f) { f.sale = false; if (f.sala === s) return; quitarFantasma(id); }
      ponerFantasma(id, k, s, i);
    });
  }
  for (const [id, f] of fantasmas) if (!deben.has(id)) f.sale = true;
  for (let s = 0; s < 3; s++) escena.letrero(s, ahora.reuniones.find((r) => salas.get(r.id) === s)?.titulo || '');
  panel();
}

// ---------- Bots ----------
function etiqueta(nombre, clase = '') { const p = el('i'), e = el('div', { clase: `et ${clase}` }, p, nombre); $('etiquetas').append(e); return { e, p }; }
function nuevoActor(b, i) {
  const piso = escena.pisos[b.piso], cuerpo = crearBot({ figura: figuras.get(b.k), provisorio: i, jefe: cfg.jefe === b.k }), { e, p } = etiqueta(b.nombre);
  // Si hay más bots que escritorios, los demás trabajan de pie en un lugar libre.
  const puesto = piso.puestos[b.puesto] || piso.plano.alAzar(piso.puestos[0]);
  const a = { ...cuerpo, k: b.k, piso: b.piso, plano: piso.plano, puesto, conSilla: !!piso.puestos[b.puesto], x: puesto[0], z: puesto[1], y: 0, giro: FRENTE, meta: FRENTE, ruta: null, espera: 0, fase: i * 1.7, etiqueta: e, punto: p, estado: '' };
  if (b.estado !== 'trabajando') [a.x, a.z] = piso.plano.alAzar(puesto);
  piso.grupo.add(a.raiz);
  return a;
}
function irA(a, meta) {
  const c = a.plano.ruta([a.x, a.z], meta);
  a.ruta = c ? [...c, ...(meta === a.puesto ? [meta] : [])] : [meta];
  if (quieto.matches) { [a.x, a.z] = meta; a.ruta = []; }
}
function moverActor(a, dt, t) {
  const trabaja = a.estado === 'trabajando';
  let paso = 0;
  if (a.ruta?.length) {
    const [x, z] = a.ruta[0], dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), q = VELOCIDAD * (trabaja ? 1.7 : 1) * dt;
    if (d <= q) { a.x = x; a.z = z; a.ruta.shift(); } else { a.x += (dx / d) * q; a.z += (dz / d) * q; a.meta = Math.atan2(dx, dz); }
    paso = 1;
    if (!a.ruta.length) { a.espera = 2 + Math.random() * 5; a.sentado = trabaja && a.conSilla; }
  } else {
    a.meta = FRENTE;
    if (!trabaja && !quieto.matches && (a.espera -= dt) <= 0) irA(a, a.plano.alAzar([a.x, a.z]));
  }
  const giro = Math.atan2(Math.sin(a.meta - a.giro), Math.cos(a.meta - a.giro)); a.giro += giro * Math.min(1, dt * 7);
  a.y += ((a.sentado && trabaja ? .35 : 0) - a.y) * Math.min(1, dt * 6);
  a.fase += dt * (paso ? 9 : 2.4);
  const viva = quieto.matches ? 0 : 1;
  a.raiz.position.set(a.x, 0, a.z); a.cuerpo.rotation.y = a.giro;
  a.cuerpo.position.y = a.y + viva * (paso ? Math.abs(Math.sin(a.fase)) * .13 : 0);
  a.cuerpo.scale.set(1, 1 + viva * Math.sin(a.fase) * (paso ? .03 : .014), 1);
  const cierra = viva && (t + a.fase * .1) % 4.3 < .12; a.ojos.forEach((o) => { o.scale.y = cierra ? .15 : 1; });
  const brillo = a.estado === 'aprobar' || a.sentado || (trabaja && !a.ruta?.length) ? .72 + viva * Math.sin(t * 2.6) * .12 : 0; a.luz.material.opacity += (brillo - a.luz.material.opacity) * Math.min(1, dt * 5);
  if (LUZ[a.estado]) a.luz.material.color.set(LUZ[a.estado]);
}
function ponerFantasma(id, k, sala, i) {
  const b = ahora.bots.find((x) => x.k === k), f = crearBot({ figura: figuras.get(k), provisorio: ahora.bots.indexOf(b), jefe: cfg.jefe === k, fantasma: true }), [x, z] = escena.pisos[sala].sala.puestos[i], { e, p } = etiqueta(b.nombre, 'fantasma');
  p.className = 'trabajando'; f.raiz.position.set(x, 0, z); f.cuerpo.rotation.y = FRENTE; escena.pisos[sala].grupo.add(f.raiz);
  fantasmas.set(id, { ...f, sala, etiqueta: e, ver: 0, sale: false, fase: i * 2.1 });
}
function quitarFantasma(id) { const f = fantasmas.get(id); soltarBot(f); f.etiqueta.remove(); fantasmas.delete(id); }
function moverFantasma(id, f, dt, t) {
  f.ver += ((f.sale ? 0 : 1) - f.ver) * Math.min(1, dt * 3.2);
  if (f.sale && f.ver < .03) return quitarFantasma(id);
  f.piel.opacity = .62 * f.ver; f.ojo.opacity = .95 * f.ver; f.luz.material.opacity = .45 * f.ver;
  f.cuerpo.position.y = .3 + (quieto.matches ? 0 : Math.sin(t * 1.8 + f.fase) * .09);
}

// ---------- Pantalla ----------
const etPisos = [];
function reloj() { const b = el('b'); b.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.7V8l2.3 1.6"/></svg>'; return b; }
function abrir() {
  $('mensaje').hidden = true;
  escena = crearEscena($('escena'), cfg); document.title = cfg.nombre;
  cfg.pisos.forEach((p, i) => { const { e, p: pt } = etiqueta('', 'piso'); e.onclick = () => verPiso(i + 1); const t = el('span'); e.append(t); etPisos.push({ e, pt, t }); });
  try { escena.ponerVistas(JSON.parse(guardado.leer('oficina.vistas'))); } catch { /* vista inicial */ }
  const n = Number(guardado.leer('piso')); verPiso(Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0);
  let antes = performance.now(), junta = 0;
  const cuadro = (t) => {
    requestAnimationFrame(cuadro);
    junta += t - antes; antes = t;
    if (junta < CUADRO_MS - 2) return;
    const dt = Math.min(.1, junta / 1000); junta = 0;
    for (const a of actores.values()) moverActor(a, dt, t / 1000);
    for (const [id, f] of [...fantasmas]) moverFantasma(id, f, dt, t / 1000);
    escena.pintar(dt); etiquetas();
  };
  requestAnimationFrame(cuadro);
}
const v3 = punto();
function poner(e, visible, x, y, ancla = '-50%,-100%') { if (e.hidden === visible) e.hidden = !visible; if (visible) e.style.transform = `translate(${x}px,${y}px) translate(${ancla})`; }
const dentro = (e, [x, y]) => [Math.max(8, x - 14 - e.offsetWidth), y];
function etiquetas() {
  const piso = escena.cam.vista - 1, encima = (o, alto) => { o.raiz.getWorldPosition(v3); v3.y += alto + o.cuerpo.position.y; return escena.aPantalla(v3); };
  for (const a of actores.values()) poner(a.etiqueta, a.piso === piso, ...(a.piso === piso ? encima(a, 1.75) : []));
  for (const f of fantasmas.values()) { poner(f.etiqueta, f.sala === piso && f.ver > .5, ...(f.sala === piso ? encima(f, 1.6) : [])); }
  etPisos.forEach(({ e }, i) => { v3.set(-11.6, i * 3.7 + 1.6, 7.9); poner(e, piso < 0, ...(piso < 0 ? dentro(e, escena.aPantalla(v3)) : [0, 0]), '0,-50%'); });
}
let guardarVista;
function recordarVista() { $('centrar').hidden = escena.centrada(); clearTimeout(guardarVista); guardarVista = setTimeout(() => guardado.poner('oficina.vistas', JSON.stringify(escena.vistas())), 400); }
function verPiso(n) { escena.verPiso(n); $('centrar').hidden = escena.centrada(); guardado.poner('piso', n); if (ahora) panel(); }
const verEnMapa = (id) => { if (!ejemplo) open(`../#p=${encodeURIComponent(id)}`, 'mapa'); };
const historial = crearHistorial(() => ({ datos: datosHistorial, figuras, abrir: verEnMapa }));
let firma = '';
function panel() {
  // Solo se rehace si algo cambió: así un clic no se pierde cuando justo llegan datos.
  const nueva = JSON.stringify([ahora, [...salas], escena.cam.vista, verHistorial, versionHistorial, new Date().toDateString()]);
  if (nueva === firma) return;
  firma = nueva;
  const n = escena.cam.vista, casa = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M2 7.5L8 2.5l6 5V14H2z"/></svg>';
  $('menu').hidden = $('lista').hidden = $('cuenta').hidden = false;
  const boton = (i, nombre) => { const b = el('b', {}, i ? String(i) : ''); if (!i) b.innerHTML = casa; return el('button', { type: 'button', 'aria-current': String(i === n), onclick: () => verPiso(i) }, b, nombre); };
  const foco = document.activeElement?.closest('#menu') && [...$('menu').querySelectorAll('button')].indexOf(document.activeElement);
  $('menu').replaceChildren(el('h1', {}, cfg.nombre), boton(0, 'Edificio'), ...[3, 2, 1].map((i) => boton(i, cfg.pisos[i - 1].nombre)), el('button', { type: 'button', clase: 'historia', 'aria-pressed': String(verHistorial), onclick: () => { verHistorial = !verHistorial; panel(); } }, reloj(), 'Historial'));
  if (foco >= 0 && foco !== null && foco !== false) $('menu').querySelectorAll('button')[foco]?.focus();
  const cuantos = (e, l = ahora.bots) => l.filter((b) => b.estado === e).length;
  $('cuenta').replaceChildren(...[['trabajando', 'trabajando'], ['aprobar', 'por aprobar'], ['libre', cuantos('libre') === 1 ? 'libre' : 'libres']].map(([e, t]) => el('span', {}, el('i', { clase: e }), `${cuantos(e)} ${t}`)));
  etPisos.forEach(({ pt, t }, i) => { const l = ahora.bots.filter((b) => b.piso === i), c = cuantos('trabajando', l); pt.className = c ? 'trabajando' : ''; t.textContent = `${cfg.pisos[i].nombre}: ${c ? `${c} trabajando` : 'nadie trabajando'}`; });
  $('lista').classList.toggle('ancha', verHistorial);
  if (verHistorial) { const s = $('lista').scrollTop; historial.pintar(); if (historial.raiz.parentNode !== $('lista')) $('lista').replaceChildren(el('h2', {}, 'Historial'), historial.raiz); else $('lista').scrollTop = s; return; }
  // Cada fila abre el proyecto en el mapa, siempre en la misma pestaña.
  const fila = (nombre, texto, clase, id) => el(id && !ejemplo ? 'a' : 'div', { clase: 'fila', ...(id && !ejemplo ? { href: `../#p=${encodeURIComponent(id)}`, target: 'mapa' } : {}) }, el('i', { clase }), el('b', {}, nombre, el('span', {}, texto)));
  const nombres = (r) => r.bots.map((k) => ahora.bots.find((b) => b.k === k).nombre).join(', ');
  const bots = n ? ahora.bots.filter((b) => b.piso === n - 1) : ahora.bots.filter((b) => b.estado !== 'libre'), reu = ahora.reuniones.filter((r) => !n || salas.get(r.id) === n - 1);
  $('lista').replaceChildren(el('h2', {}, n ? cfg.pisos[n - 1].nombre : 'Ahora'),
    ...bots.map((b) => fila(b.nombre, b.texto + (b.pendientes > 1 ? ` (y ${b.pendientes - 1} más)` : ''), b.estado, b.destinoId)),
    ...(bots.length ? [] : [el('p', { clase: 'fila' }, n ? 'Este piso está vacío.' : 'Todos libres.')]),
    ...(reu.length ? [el('h3', {}, reu.length === 1 ? 'En reunión' : 'En reuniones'), ...reu.map((r) => fila(r.titulo, nombres(r) + (salas.has(r.id) ? '' : '. Sin sala libre'), 'trabajando', r.id))] : []));
}
function aviso(titulo, texto, ...botones) { const m = $('mensaje'); m.hidden = false; m.replaceChildren(el('h2', {}, titulo), el('p', {}, texto), ...botones); }

// ---------- Mover y acercar ----------
{
  const c = $('escena'), dedos = new Map(); let escala = 1;
  c.addEventListener('wheel', (e) => { if (!escena) return; e.preventDefault(); const k = e.deltaMode === 1 ? 16 : 1; e.ctrlKey || e.metaKey ? escena.acercar(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * k)) * .01), e.clientX, e.clientY) : escena.mover(-e.deltaX * k, -e.deltaY * k); recordarVista(); }, { passive: false });
  c.addEventListener('gesturestart', (e) => { e.preventDefault(); escala = 1; });
  c.addEventListener('gesturechange', (e) => { e.preventDefault(); if (escena && dedos.size < 2) { escena.acercar(e.scale / escala, e.clientX, e.clientY); escala = e.scale; recordarVista(); } });
  c.addEventListener('pointerdown', (e) => { dedos.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId); c.classList.add('arrastrando'); });
  c.addEventListener('pointermove', (e) => {
    const a = dedos.get(e.pointerId); if (!a || !escena) return;
    if (dedos.size === 2) { const o = [...dedos].find(([i]) => i !== e.pointerId)[1]; escena.acercar((Math.hypot(e.clientX - o[0], e.clientY - o[1]) || 1) / (Math.hypot(a[0] - o[0], a[1] - o[1]) || 1), o[0], o[1]); }
    else escena.mover(e.clientX - a[0], e.clientY - a[1]);
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
  });
  const soltar = (e) => { dedos.delete(e.pointerId); if (escena) recordarVista(); if (!dedos.size) c.classList.remove('arrastrando'); };
  c.addEventListener('pointerup', soltar); c.addEventListener('pointercancel', soltar);
}
addEventListener('resize', () => escena?.tam());
$('centrar').onclick = () => { escena.centrar(); recordarVista(); };
const buscarVersion = vigilarVersion('version.oficina', () => ejemplo);
setInterval(buscarVersion, 60000);
document.addEventListener('visibilitychange', () => { buscarVersion(); if (!document.hidden && !ejemplo && conexion.llave) ciclo(); });
const verEjemplo = () => { ejemplo = true; ciclo(); };
if (new URLSearchParams(location.search).has('ejemplo')) verEjemplo();
else if (conexion.llave) ciclo();
else aviso('Conecta tus datos', 'La oficina usa la misma clave que el mapa. Conéctala allá y vuelve a esta página.', el('a', { clase: 'boton', href: '../' }, 'Ir al mapa'), el('button', { type: 'button', clase: 'boton claro', onclick: verEjemplo }, 'Ver un ejemplo'));
buscarVersion();
