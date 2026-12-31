import { leerEventos, construirMapa, evaluar, clave } from './logica.js';
import { eventosEjemplo } from './ejemplo.js';
import { leerFiguras, leerElenco } from './figuras.js';
import { guardado, dueno, pedir, vigilarVersion } from './comun.js';
import { armarHistorial, diaDe } from './historial.js';
import { crearHistorial } from './panel-historial.js';
import { ESTADOS, enDias, el, corta, hora } from './piezas.js';
import { vistaBots, vistaBot, vistaProyectos, lineaDelDia, latir } from './vistas.js';
import { vistaMapa, vistaMapaCelular } from './mapa.js';

const LECTURA_MS = 10000, SIN_LECTURA_MS = 180000;
const $ = (id) => document.getElementById(id);
let conexion = { repo: guardado.leer('repo') || (dueno ? `${dueno}/mapa-datos` : ''), llave: guardado.leer('llave') };
let diasEstancado = Number(guardado.leer('dias') ?? 5);
if (!Number.isInteger(diasEstancado) || diasEstancado < 0) diasEstancado = 5;
let plegados = new Set();
try { plegados = new Set(JSON.parse(guardado.leer('plegados') || '[]')); } catch { /* se parte sin plegar */ }

let datosHistorial = null, eventosLeidos = [], versionHistorial = 0, mapa = null, problemas = [], etag = null, ultimaLectura = 0, error = '', ejemplo = false, paso = 0;
let turno = 0, figuras = leerFiguras('', clave), elenco = leerElenco('', clave), faltanFiguras = true;

const ACCION = { idea_nueva: 'Idea', proyecto_nuevo: 'Proyecto abierto', etapa_nueva: 'Etapa nueva', etapa_empezada: 'Empezó', etapa_terminada: 'Terminó', decision: 'Decisión', espera_aprobacion: 'Por aprobar', espera_a_alguien: 'Espera', trabajo_empezado: 'Trabajo iniciado', trabajo_terminado: 'Trabajo detenido', idea_aparcada: 'Idea aparcada', idea_descartada: 'Idea descartada', proyecto_pausado: 'Proyecto en pausa', proyecto_terminado: 'Proyecto terminado' };
const SITUACION = { aparcada: 'Aparcada', descartada: 'Descartada', pausado: 'En pausa', terminado: 'Terminado' };

const cuando = (t) => (new Date(t).toDateString() === new Date().toDateString() ? hora(t) : `${corta(t)}, ${hora(t)}`);
const ir = (h) => { location.hash = h; };

// ---------- Lectura ----------
function cargar(texto) {
  const r = leerEventos(texto);
  problemas = r.problemas;
  mapa = construirMapa(r.eventos);
  eventosLeidos = r.eventos; renovarHistorial();
}
function renovarHistorial() { datosHistorial = armarHistorial(eventosLeidos, mapa.destinos); versionHistorial++; }
async function ciclo() {
  const mio = ++turno;
  if (ejemplo) cargar(eventosEjemplo(paso++));
  else if (conexion.llave && !document.hidden) {
    try {
      const r = await pedir(conexion.repo, conexion.llave, etag);
      if (mio !== turno) return;
      if (r) { cargar(r.texto); etag = r.etag; }
      if (r || faltanFiguras) {
        // Los dibujos son opcionales: si fallan, el mapa sigue con los que ya tenía.
        const f = await pedir(conexion.repo, conexion.llave, null, 'figuras.json').catch(() => null);
        if (mio !== turno) return;
        if (f) { figuras = leerFiguras(f.texto, clave); elenco = leerElenco(f.texto, clave); }
        faltanFiguras = false;
      }
      ultimaLectura = Date.now(); error = '';
    } catch (e) { if (mio !== turno) return; error = e.message; }
  }
  pintar();
  setTimeout(() => { if (mio === turno) ciclo(); }, ejemplo ? 5000 : LECTURA_MS);
}

// ---------- Versión nueva de la página ----------
const buscarVersion = vigilarVersion('version', () => ejemplo || document.activeElement?.matches('input'));
setInterval(buscarVersion, 60000);

// ---------- Pantalla ----------
const TITULOS = { bots: 'Sala de control', proyectos: 'Proyectos', mapa: 'Mapa', historial: 'Historial' };
// La vista de fondo. Los paneles (un proyecto, una lista, ajustes) se abren encima y al cerrarlos se vuelve a ella.
let vista = null;
function leerRuta() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (/^(p=|ver=)/.test(h) || h === 'ajustes') vista ||= h.startsWith('p=') ? 'mapa' : 'bots'; // un enlace directo a un proyecto, como los de la oficina, cae en el mapa
  else vista = h.startsWith('b=') || h in TITULOS ? h : 'bots';
  return h;
}
const volver = () => ir(vista === 'bots' ? '' : encodeURIComponent(vista).replace('%3D', '='));

/** Los bots en su orden fijo: el coordinador, los de figuras.json y después los nuevos que van avisando. */
function listaBots() {
  const l = new Map((ejemplo ? [] : elenco.visibles).map((nombre) => [clave(nombre), nombre]));
  for (const [k, nombre] of mapa.bots) if (!l.has(k) && !elenco.ocultos.has(k)) l.set(k, nombre);
  const primero = ([k]) => (figuras.get(k)?.[0] === 'coordinador' ? 0 : 1);
  return [...l].sort((a, b) => primero(a) - primero(b));
}

let firma = '', firmaPanel = '';
function pintar() {
  const conectado = !!(ejemplo || conexion.llave), h = leerRuta(), base = vista.startsWith('b=') ? 'bots' : vista;
  $('menu').hidden = !conectado;
  for (const a of $('menu').children) { const id = a.getAttribute('href').slice(1) || 'bots'; id === (h === 'ajustes' ? h : base) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
  // Si todo va bien no se dice nada; el detalle de la última lectura está en Ajustes.
  const vieja = !ejemplo && ultimaLectura && Date.now() - ultimaLectura > SIN_LECTURA_MS;
  const texto = ejemplo ? 'Ejemplo: datos inventados' : !conectado ? '' : error ? error + (ultimaLectura ? ` Último dato: ${hora(ultimaLectura)}.` : '') : vieja ? `Sin datos nuevos desde las ${hora(ultimaLectura)}.` : ultimaLectura ? '' : 'Cargando…';
  $('estado').hidden = !texto; $('estado').className = error || vieja ? 'mal' : ''; if ($('estado').textContent !== texto) $('estado').textContent = texto;
  if (!conectado) { $('titulo').textContent = TITULOS.bots; $('cifras').replaceChildren(); $('aviso').hidden = true; document.body.dataset.vista = 'inicio'; if (!$('sala').querySelector('form')) $('sala').replaceChildren(inicio()); firma = firmaPanel = ''; panel(null); return; }
  $('aviso').hidden = !problemas.length;
  $('aviso').textContent = problemas.length ? `${problemas.length === 1 ? 'Un aviso no se pudo leer' : `${problemas.length} avisos no se pudieron leer`}: línea ${problemas.slice(0, 3).map((p) => `${p.linea} (${p.motivo})`).join(', ')}${problemas.length > 3 ? '…' : ''}` : '';
  if (!mapa) { $('sala').replaceChildren(); firma = ''; panel(null); return; }
  if (datosHistorial.enCurso.length && vista === 'historial') renovarHistorial();
  const v = evaluar(mapa, Date.now(), { diasEstancado });
  if (vieja) v.actividad = [];
  v.actividad = v.actividad.filter((a) => !elenco.ocultos.has(a.bot));
  const bots = listaBots(), dia = historial.dia();
  // Solo se redibuja si algo cambió: así no salta la pantalla ni se pierde el foco.
  const datos = JSON.stringify([[...mapa.destinos.values()], [...v.porId.values()], v.actividad, [...mapa.ultimoPorBot], diasEstancado, [...figuras], bots, versionHistorial, new Date().toDateString()]);
  const nueva = JSON.stringify([datos, vista, [...plegados], vista === 'mapa' ? h : '', innerWidth, innerHeight, vista === 'historial' ? dia : '']);
  if (nueva !== firma) {
    const misma = document.body.dataset.vista === vista;
    firma = nueva;
    document.body.dataset.vista = vista;
    $('titulo').textContent = TITULOS[vista] || bots.find(([k]) => `b=${k}` === vista)?.[1] || vista.slice(2);
    cifras(v);
    dibujarSala({ mapa, v, figuras, bots, ocultos: elenco.ocultos, tramos: datosHistorial.tramos, abierto: h.replace(/^p=/, ''), plegados, plegar, ir }, misma);
    if (!misma) $('vista').scrollTop = 0;
  }
  if (firmaPanel !== datos + h) { firmaPanel = datos + h; panel(v); }
}
function plegar(k) { plegados.has(k) ? plegados.delete(k) : plegados.add(k); guardado.poner('plegados', JSON.stringify([...plegados])); pintar(); }
function cifras(v) {
  const hoy = diaDe(Date.now()), tareas = datosHistorial.tareas.filter((t) => t.hasta >= hoy).length;
  const una = (n, texto, color, destino) => el('button', { type: 'button', clase: color, onclick: () => ir(destino) }, el('span', { clase: 'num' }, String(n)), texto);
  $('cifras').replaceChildren(una(v.actividad.length, 'trabajando', 'celeste', ''), una(v.aprobar.length, 'por aprobar', 'morado', 'ver=aprobar'), una(tareas, tareas === 1 ? 'tarea hoy' : 'tareas hoy', '', 'historial'));
}
function dibujarSala(c, misma) {
  const caja = $('sala');
  caja.notas = null; // los recuadros del mapa; cada vista pone los suyos
  if (vista === 'historial') {
    // La lista conserva lo que está abierto; solo se rehace la línea de tiempo.
    if (historial.raiz.parentNode?.parentNode !== caja.firstChild || !historial.raiz.parentNode) caja.replaceChildren(el('div', { clase: 'v-historial' }, el('div', { id: 'dia' }), el('div', { clase: 'rueda' }, historial.raiz)));
    const lista = historial.raiz.parentNode, s = misma ? lista.scrollTop : 0;
    historial.pintar(); lista.scrollTop = s;
    if ($('dia').clientWidth) lineaDelDia(c, $('dia'), historial.dia());
    return;
  }
  const ruedas = () => [...caja.querySelectorAll('.rueda')], antes = misma ? ruedas().map((n) => n.scrollTop) : [];
  const foco = misma && caja.contains(document.activeElement) ? [...caja.querySelectorAll('button')].indexOf(document.activeElement) : -1;
  if (vista === 'mapa') (innerWidth < 820 ? vistaMapaCelular : vistaMapa)(c, caja); else if (vista === 'proyectos') vistaProyectos(c, caja); else if (vista.startsWith('b=')) vistaBot(c, caja, vista.slice(2)); else vistaBots(c, caja);
  ruedas().forEach((n, i) => { n.scrollTop = antes[i] || 0; });
  if (foco >= 0) caja.querySelectorAll('button')[foco]?.focus({ preventScroll: true });
}
function reloj() {
  const t = new Date();
  $('hora').textContent = t.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const f = t.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  if ($('fecha').textContent !== f) $('fecha').textContent = f;
  latir($('sala'));
}
reloj(); setInterval(reloj, 1000);

// ---------- Panel ----------
function abrirPanel(...hijos) {
  const p = $('panel'), antes = p.dataset.de === location.hash ? p.scrollTop : 0, estaba = !p.hidden && p.dataset.de === location.hash;
  p.dataset.de = location.hash;
  p.hidden = false;
  p.replaceChildren(el('button', { type: 'button', clase: 'enlace', onclick: volver }, 'Cerrar'), ...hijos.filter(Boolean));
  p.scrollTop = antes;
  if (!estaba) { const h = p.querySelector('h2'); if (h) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); } }
}
const bloque = (t, color, ...hijos) => [el('h3', color ? { css: { '--c': `var(${color})` } } : {}, t), ...hijos];
function panel(v) {
  const h = decodeURIComponent(location.hash.slice(1));
  const d = v && h.startsWith('p=') ? mapa.destinos.get(h.slice(2)) : null;
  const lista = v && h.startsWith('ver=') ? h.slice(4) : null;
  if (d) detalle(d, v.porId.get(d.id)); else if (lista) listado(lista, v);
  else if (h === 'ajustes' && (ejemplo || conexion.llave)) { if ($('panel').dataset.de !== location.hash) ajustes(); } else { $('panel').hidden = true; $('panel').dataset.de = ''; }
}
const historial = crearHistorial(() => ({ datos: datosHistorial, figuras, abrir: (id) => ir('p=' + encodeURIComponent(id)), alCambiar: pintar }));
function detalle(d, e) {
  const ultimo = d.historial.filter((x) => !x.tipo.startsWith('trabajo_') && x.texto).at(-1);
  const linea = (x) => [ACCION[x.tipo], x.etapa].filter(Boolean).join(': ');
  abrirPanel(
    el('h2', {}, d.titulo),
    el('p', { clase: 'm' }, [d.clase === 'idea' ? 'Idea' : 'Proyecto', SITUACION[d.situacion], d.bot || 'Sin bot', d.colaboradores.length ? `con ayuda de ${d.colaboradores.join(', ')}` : ''].filter(Boolean).join(' · ')),
    ...(d.textoOriginal ? bloque('Lo que dijiste', '--idea', el('p', {}, d.textoOriginal)) : []),
    ...(ultimo && d.clase === 'proyecto' ? bloque('Dónde quedamos', '', el('p', {}, ultimo.texto), el('p', { clase: 'm' }, cuando(ultimo.fecha))) : []),
    ...(d.clase === 'proyecto' && d.situacion === 'activo' ? bloque('Siguiente paso', '', el('p', {}, el('b', {}, e.siguiente))) : []),
    ...(e.estancado ? bloque('Estancado', '--rojo', el('p', {}, `${enDias(e.dias)} sin avance.`)) : []),
    ...e.esperas.flatMap((w) => bloque(w.estado === 'esperando_aprobacion' ? 'Espera tu aprobación' : w.dias >= 2 ? 'Requiere seguimiento' : 'Espera a otro', `--${w.estado}`,
      el('p', {}, w.texto || w.etapa || 'Sin detalle'), el('p', { clase: 'm' }, [w.texto && w.etapa, `desde el ${corta(w.desde)}`].filter(Boolean).join(', ')))),
    ...(d.ultimaDecision ? bloque('Última decisión', '', el('p', {}, d.ultimaDecision.texto || 'Sin detalle'), el('p', { clase: 'm' }, [d.ultimaDecision.bot && `Anotada por ${d.ultimaDecision.bot}`, cuando(d.ultimaDecision.fecha)].filter(Boolean).join(', '))) : []),
    ...(d.dependeDe.length ? bloque('Depende de', '', el('p', {}, d.dependeDe.map((i) => mapa.destinos.get(i)?.titulo || i).join(', '))) : []),
    ...(d.etapas.length ? bloque(d.clase === 'idea' ? 'Ramas' : `Etapas: ${e.hechas} de ${d.etapas.length}`, '', el('ul', {}, ...d.etapas.map((x) => el('li', {}, el('div', {}, x.nombre, d.clase === 'idea' && x.estado === 'pendiente' ? null : el('span', { clase: 'marca', css: { '--c': `var(--${x.estado})` } }, ESTADOS[x.estado])))))) : []),
    ...bloque('Historial', '', el('ul', {}, ...d.historial.slice(-60).reverse().map((x) => el('li', {}, el('span', { clase: 'm' }, corta(x.fecha)), el('div', {}, linea(x), x.texto ? el('div', { clase: 'm' , css: { width: 'auto' } }, x.texto) : null))))),
    d.historial.length > 60 ? el('p', { clase: 'm' }, `Se muestran los últimos 60 de ${d.historial.length}.`) : null,
  );
}
function listado(cual, v) {
  const titulos = { aprobar: 'Por aprobar', estancados: 'Estancados', seguimiento: 'En seguimiento', guardados: 'Archivados' };
  const filas = cual === 'guardados' ? [...mapa.destinos.values()].filter((d) => d.situacion !== 'activo').map((d) => [d, SITUACION[d.situacion]])
    : cual === 'estancados' ? v.estancados.map(({ d }) => [d, `${enDias(v.porId.get(d.id).dias)} sin avance`])
      : (v[cual] || []).map(({ d, w }) => [d, [w.etapa, w.texto].filter(Boolean).join(': ') || 'Sin detalle', `desde el ${corta(w.desde)}`]);
  abrirPanel(el('h2', {}, titulos[cual] || 'Lista'), filas.length ? el('ul', {}, ...filas.map(([d, t, m]) => el('li', {}, el('button', { type: 'button', onclick: () => ir('p=' + encodeURIComponent(d.id)) }, d.titulo, el('span', {}, t), m ? el('span', { clase: 'm', css: { width: 'auto' } }, m) : null)))) : el('p', { clase: 'm' }, 'Nada por ahora.'));
}
function formulario(boton) {
  const repo = el('input', { name: 'repo', value: conexion.repo, placeholder: 'usuario/mapa-datos', required: true, autocapitalize: 'none', autocomplete: 'off', spellcheck: false });
  const llave = el('input', { name: 'llave', type: 'password', required: true, autocomplete: 'off', placeholder: 'github_pat_…' });
  const msg = el('p', { clase: 'rojo', role: 'alert' }), b = el('button', { type: 'submit', clase: 'boton' }, boton);
  return el('form', { onsubmit: async (ev) => {
    ev.preventDefault();
    const r = repo.value.trim(), k = llave.value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(r)) { msg.textContent = 'Escribe el repositorio así: usuario/mapa-datos'; return; }
    if (!/^[\x21-\x7e]+$/.test(k)) { msg.textContent = 'La clave tiene espacios o letras raras. Cópiala de nuevo.'; return; }
    b.disabled = true; msg.textContent = '';
    try {
      const datos = await pedir(r, k, null);
      conexion = { repo: r, llave: k };
      const quedo = guardado.poner('repo', r) && guardado.poner('llave', k);
      ejemplo = false; faltanFiguras = true; etag = datos.etag; ultimaLectura = Date.now(); error = '';
      cargar(datos.texto); firma = '';
      if (!quedo) alert('Este navegador no deja guardar la clave. Te la pedirá cada vez.');
      ir(''); ciclo();
    } catch (e) { msg.textContent = e.message; b.disabled = false; }
  } }, el('label', {}, 'Repositorio de datos', repo), el('label', {}, 'Clave de solo lectura', llave), msg, b);
}
function inicio() {
  return el('div', { clase: 'inicio' }, el('h2', {}, 'Conecta tus datos'), el('p', { clase: 'm' }, 'La clave queda solo en este equipo.'), formulario('Conectar'),
    el('button', { type: 'button', clase: 'boton claro', onclick: () => { ejemplo = true; paso = 0; ciclo(); } }, 'Ver un ejemplo'));
}
function ajustes() {
  const dias = el('input', { type: 'number', min: 0, max: 365, value: diasEstancado, inputMode: 'numeric', oninput: () => {
    const n = Number(dias.value);
    if (dias.value !== '' && Number.isInteger(n) && n >= 0) { diasEstancado = n; guardado.poner('dias', n); pintar(); }
  } });
  abrirPanel(el('h2', {}, 'Ajustes'), ejemplo || !ultimaLectura ? null : el('p', { clase: 'm' }, `Revisado ${hora(ultimaLectura)}` + (mapa?.ultimoAviso ? `. Último aviso ${cuando(mapa.ultimoAviso)}` : '')), el('form', { onsubmit: (e) => e.preventDefault() }, el('label', {}, 'Marcar como estancado después de estos días sin avance', dias)),
    ...bloque(ejemplo ? 'Conectar tus datos' : 'Cambiar la clave', '', formulario('Guardar clave')),
    el('p', { css: { marginTop: 24 } }, el('button', { type: 'button', clase: 'enlace', onclick: () => {
      if (!ejemplo) { conexion.llave = null; guardado.poner('llave', null); }
      ejemplo = false; mapa = null; etag = null; problemas = []; error = ''; ultimaLectura = 0; turno++; ir(''); pintar();
    } }, ejemplo ? 'Salir del ejemplo' : 'Borrar la clave de este equipo')));
}

addEventListener('hashchange', pintar);
let espera; addEventListener('resize', () => { clearTimeout(espera); espera = setTimeout(pintar, 150); });
document.addEventListener('visibilitychange', buscarVersion);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !ejemplo && conexion.llave) ciclo(); });
ciclo();
buscarVersion();
