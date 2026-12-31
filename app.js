import { leerEventos, construirMapa, evaluar, resumirEtapas, conexiones, clave } from './logica.js';
import { eventosEjemplo } from './ejemplo.js';
import { leerFiguras, leerElenco, dibujarFigura } from './figuras.js';
import { guardado, dueno, pedir, vigilarVersion } from './comun.js';
import { armarHistorial, diaDe } from './historial.js';
import { crearHistorial } from './panel-historial.js';
import { el, svg, corta, hora, inicial } from './piezas.js';
import { vistaBots, vistaBot, vistaProyectos, lineaDelDia, latir } from './vistas.js';

const LECTURA_MS = 10000, SIN_LECTURA_MS = 180000;
const $ = (id) => document.getElementById(id);
let conexion = { repo: guardado.leer('repo') || (dueno ? `${dueno}/mapa-datos` : ''), llave: guardado.leer('llave') };
let diasEstancado = Number(guardado.leer('dias') ?? 5);
if (!Number.isInteger(diasEstancado) || diasEstancado < 0) diasEstancado = 5;
let plegados = new Set();
try { plegados = new Set(JSON.parse(guardado.leer('plegados') || '[]')); } catch { /* se parte sin plegar */ }

let datosHistorial = null, eventosLeidos = [], versionHistorial = 0, mapa = null, problemas = [], etag = null, ultimaLectura = 0, error = '', ejemplo = false, paso = 0;
let conocidos = null, turno = 0, figuras = leerFiguras('', clave), elenco = leerElenco('', clave), faltanFiguras = true;

const ESTADOS = { hecha: 'Hecha', en_curso: 'En curso', esperando: 'Espera a otro', esperando_aprobacion: 'Por aprobar', pendiente: 'Pendiente' };
const DIBUJO = { hecha: 'M4 10l4 5 8-10', en_curso: 'M7 5l8 5-8 5z', esperando: 'M10 3v7l5 3', esperando_aprobacion: 'M10 3v9M10 15v2.5', pendiente: '' };
const ACCION = { idea_nueva: 'Idea', proyecto_nuevo: 'Proyecto abierto', etapa_nueva: 'Etapa nueva', etapa_empezada: 'Empezó', etapa_terminada: 'Terminó', decision: 'Decisión', espera_aprobacion: 'Por aprobar', espera_a_alguien: 'Espera', trabajo_empezado: 'Trabajo iniciado', trabajo_terminado: 'Trabajo detenido', idea_aparcada: 'Idea aparcada', idea_descartada: 'Idea descartada', proyecto_pausado: 'Proyecto en pausa', proyecto_terminado: 'Proyecto terminado' };
const SITUACION = { aparcada: 'Aparcada', descartada: 'Descartada', pausado: 'En pausa', terminado: 'Terminado' };

const cuando = (t) => (new Date(t).toDateString() === new Date().toDateString() ? hora(t) : `${corta(t)}, ${hora(t)}`);
const enDias = (n) => (n === 0 ? 'hoy' : n === 1 ? '1 día' : `${n} días`);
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
  if (!conectado) { $('titulo').textContent = TITULOS.bots; $('cifras').replaceChildren(); $('aviso').hidden = true; mostrarMapa(false); document.body.dataset.vista = 'inicio'; if (!$('sala').querySelector('form')) $('sala').replaceChildren(inicio()); firma = firmaPanel = ''; panel(null); return; }
  $('aviso').hidden = !problemas.length;
  $('aviso').textContent = problemas.length ? `${problemas.length === 1 ? 'Un aviso no se pudo leer' : `${problemas.length} avisos no se pudieron leer`}: línea ${problemas.slice(0, 3).map((p) => `${p.linea} (${p.motivo})`).join(', ')}${problemas.length > 3 ? '…' : ''}` : '';
  if (!mapa) { mostrarMapa(false); $('sala').replaceChildren(); firma = ''; panel(null); return; }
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
    mostrarMapa(vista === 'mapa');
    vista === 'mapa' ? dibujar(v) : dibujarSala({ mapa, v, figuras, bots, ocultos: elenco.ocultos, tramos: datosHistorial.tramos, ir }, misma);
    if (!misma) $('vista').scrollTop = 0;
  }
  if (firmaPanel !== datos + h) { firmaPanel = datos + h; panel(v); }
}
function mostrarMapa(si) { $('mapa').hidden = !si; $('sala').hidden = si; if (!si) document.body.classList.remove('libre'); }
function cifras(v) {
  const hoy = diaDe(Date.now()), tareas = datosHistorial.tareas.filter((t) => t.hasta >= hoy).length;
  const una = (n, texto, color, destino) => el('button', { type: 'button', clase: color, onclick: () => ir(destino) }, el('span', { clase: 'num' }, String(n)), texto);
  $('cifras').replaceChildren(una(v.actividad.length, 'trabajando', 'celeste', ''), una(v.aprobar.length, 'por aprobar', 'morado', 'ver=aprobar'), una(tareas, tareas === 1 ? 'tarea hoy' : 'tareas hoy', '', 'historial'));
}
function dibujarSala(c, misma) {
  const caja = $('sala');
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
  if (vista === 'proyectos') vistaProyectos(c, caja); else if (vista.startsWith('b=')) vistaBot(c, caja, vista.slice(2)); else vistaBots(c, caja);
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

function dibujar(v) {
  const cont = $('mapa');
  const visibles = [...mapa.destinos.values()].filter((d) => d.situacion === 'activo');
  const todos = [...mapa.bots].filter(([k]) => !elenco.ocultos.has(k)).map(([k, nombre]) => ({ k, nombre, items: visibles.filter((d) => d.bot && clave(d.bot) === k) }));
  const grupos = todos.filter((g) => g.items.length);
  // Los bots sin proyectos ni ideas van juntos al final.
  const banca = new Map(listaBots());
  for (const g of grupos) banca.delete(g.k);
  const sueltas = visibles.filter((d) => !d.bot);
  if (sueltas.length) grupos.push({ k: '', nombre: sueltas.every((d) => d.clase === 'idea') ? 'Ideas sin bot' : 'Sin bot', items: sueltas });
  if (!grupos.length && !banca.size) { document.body.classList.remove('libre'); cont.replaceChildren(el('p', { clase: 'rotulo vacio' }, 'Todavía no hay nada. Cuéntale una idea a un bot y aparecerá aquí.')); return; }
  grupos.forEach((g) => g.items.sort((a, b) => (a.clase === 'idea') - (b.clase === 'idea')));

  const movil = innerWidth < 820, W = cont.clientWidth, S = svg('svg', { 'aria-hidden': 'true' });
  const lienzo = el('div', { clase: 'lienzo' }, S);
  const abierto = decodeURIComponent(location.hash.slice(1)).replace(/^p=/, '');
  const sitios = new Map();
  let y = 14, ancho = W;
  const trazo = (d, color, w = 2, dash = '') => S.append(svg('path', { d, fill: 'none', stroke: color, 'stroke-width': w, ...(dash ? { 'stroke-dasharray': dash } : {}) }));
  const luz = (d) => { S.append(svg('path', { d, fill: 'none', stroke: '#7FA8FF', 'stroke-width': 11, opacity: .38 })); trazo(d, '#2563EB', 3.5); };
  const curva = (a, b, vertical) => {
    if (vertical) { const m = (a[1] + b[1]) / 2; return `M${a} C${a[0]} ${m} ${b[0]} ${m} ${b}`; }
    const m = (a[0] + b[0]) / 2; return `M${a} C${m} ${a[1]} ${m} ${b[1]} ${b}`;
  };
  const cx = movil ? 38 : 86, cardX = movil ? 66 : 290, cardW = movil ? Math.min(W - cardX - 16, 330) : 240, cardH = 116;

  const altoDe = (d) => {
    if (d.clase === 'idea') return Math.max(56, movil ? 0 : d.etapas.length * 30);
    if (movil) return cardH;
    const porNivel = {};
    resumirEtapas(d).forEach((n) => { porNivel[n.nivel] = (porNivel[n.nivel] || 0) + 1; });
    return Math.max(cardH, ...Object.values(porNivel).map((n) => n * 122));
  };

  grupos.forEach((g) => {
    const act = v.actividad.find((a) => a.bot === g.k);
    const plegado = plegados.has(g.k) && g.items.length > 0;
    const top = y, figura = figuras.get(g.k), r = movil ? 22 : figura ? 43 : 32;
    const foco = act && mapa.destinos.get(act.destinoId);
    const sub = act ? `Trabajando${foco ? ' en ' + (act.etapa || foco.titulo) : ' (sin proyecto indicado)'}` : plegado ? `${g.items.length} ${g.items.length === 1 ? 'rama oculta' : 'ramas ocultas'}` : '';
    // En el computador el bot queda a media altura de sus ramas.
    let cy = movil ? top + r : top + 58;
    if (!movil && g.items.length && !plegado) {
      const altos = g.items.map((d) => altoDe(d) + (d.clase === 'idea' ? 14 : 20));
      const total = altos.reduce((a, b) => a + b, 0), fin = g.items.at(-1);
      cy = Math.max(top + r, top + (altoDe(g.items[0]) / 2 + total - altos.at(-1) + altoDe(fin) / 2) / 2);
    }
    const b = el('button', { type: 'button', clase: 'bot' + (act ? ' activo' : '') + (g.k ? '' : ' suelto') + (figura ? ' figura' : ''), 'aria-expanded': String(!plegado), title: plegado ? 'Mostrar ramas' : 'Ocultar ramas', css: movil ? { left: cx - r, top, right: 12 } : { left: cx - 80, top: cy - r },
      onclick: () => { plegado ? plegados.delete(g.k) : plegados.add(g.k); guardado.poner('plegados', JSON.stringify([...plegados])); pintar(); } },
      el('span', { clase: 'circulo', 'aria-hidden': 'true' }, figura ? dibujarFigura(figura, svg) : g.k ? inicial(g.nombre) : ''), el('span', {}, el('span', { clase: 'dos' }, g.nombre), el('span', { clase: 'sub dos' }, sub)));
    lienzo.append(b);
    if (movil) y += r * 2 + 18;
    if (plegado) { y = Math.max(y, movil ? 0 : cy + 92); return; }

    for (const d of g.items) {
      const e = v.porId.get(d.id), idea = d.clase === 'idea', alto = idea ? 56 : cardH;
      const enEl = v.actividad.filter((a) => a.destinoId === d.id);
      const propia = enEl.some((a) => a.bot === g.k);
      const nodos = idea ? [] : resumirEtapas(d);
      const activas = enEl.map((a) => d.etapas.findIndex((x) => a.etapa && clave(x.nombre) === clave(a.etapa)));
      const brilla = (n) => n.miembros.some((i) => activas.includes(i));
      const niveles = [];
      nodos.forEach((n) => (niveles[n.nivel] ||= []).push(n));
      const altoFila = altoDe(d);
      const my = y + (movil ? alto / 2 : altoFila / 2);
      sitios.set(d.id, { y: my });
      const rama = movil ? `M${cx} ${cy + r} V${my - 10} Q${cx} ${my} ${cx + 10} ${my} H${cardX}` : curva([cx + r, cy], [cardX, my]);
      propia ? luz(rama) : trazo(rama, idea ? '#2FA99B' : '#C3CBD6', 2, idea ? '5 5' : '');
      const cls = (enEl.length && (idea || !nodos.some(brilla)) ? ' activo' : '') + (abierto === d.id ? ' elegido' : '') + (conocidos && !conocidos.has(d.id) ? ' nuevo' : '');
      const caja = { left: cardX, top: my - alto / 2, width: cardW, height: alto };
      if (idea) {
        lienzo.append(el('button', { type: 'button', clase: 'idea' + cls, css: caja, onclick: () => ir('p=' + encodeURIComponent(d.id)) }, el('span', { clase: 'linea' }, d.titulo), el('small', {}, 'Idea')));
        y += altoFila + 14;
        const fin = hojas(d, movil ? cardX + 26 : cardX + cardW + 40, movil ? y + 8 : my - (d.etapas.length - 1) * 15, movil, [cardX + cardW, my]);
        if (movil && d.etapas.length) y = fin + 10;
        continue;
      }
      const falta = d.dependeDe.map((i) => mapa.destinos.get(i)?.titulo).filter(Boolean);
      lienzo.append(el('button', { type: 'button', clase: 'tarjeta' + (e.estancado ? ' estancado' : '') + cls, css: caja, onclick: () => ir('p=' + encodeURIComponent(d.id)) },
        el('b', { clase: 'dos' }, d.titulo),
        d.etapas.length ? el('span', { clase: 'barra' }, el('i', { css: { '--p': `${(100 * e.hechas) / d.etapas.length}%` } }), `${e.hechas} de ${d.etapas.length}`) : el('span', { clase: 'm' }, 'Sin etapas'),
        el('span', { clase: 'linea' }, /^(Aprobar|Esperar|Todo)\b/.test(e.siguiente) ? e.siguiente : `Sigue: ${e.siguiente}`),
        falta.length && movil ? el('span', { clase: 'linea m' }, `Depende de ${falta.join(', ')}`) : null,
        el('span', { clase: e.estancado ? 'rojo' : 'm' }, e.estancado ? `Estancado: ${enDias(e.dias)}` : e.dias ? `${enDias(e.dias)} sin avance` : 'Avanzó hoy')));

      // Bots que ayudan: pequeños y transparentes, en fila a la derecha del proyecto. Primero los que trabajan ahora.
      const ayudan = d.colaboradores.map((nombre) => ({ nombre, k: clave(nombre), ahora: enEl.some((a) => a.bot === clave(nombre)) })).sort((a, b) => b.ahora - a.ahora);
      if (ayudan.length) {
        const tam = movil ? 34 : 38, cabe = 3, fila = ayudan.slice(0, ayudan.length > cabe ? cabe - 1 : cabe);
        const cola = el('div', { clase: 'cola', title: `Ayudan: ${ayudan.map((x) => x.nombre).join(', ')}`, css: movil ? { right: 22, top: my - alto / 2 - 20 } : { left: cardX + cardW + 7, top: my - tam - 12 } },
          ...fila.map((x) => { const f = figuras.get(x.k); return el('span', { clase: 'ayuda' + (x.ahora ? ' ahora' : '') + (f ? '' : ' letra'), css: { width: tam, height: tam } }, f ? dibujarFigura(f, svg) : inicial(x.nombre)); }),
          ayudan.length > cabe ? el('span', { clase: 'ayuda mas', css: { height: tam } }, `+${ayudan.length - fila.length}`) : null);
        lienzo.append(cola);
      }

      // Etapas
      const entrada = new Map(), salida = new Map();
      let yy = movil ? my + alto / 2 + 34 : 0;
      niveles.forEach((lista, ni) => {
        const filas = movil ? Array.from({ length: Math.ceil(lista.length / 3) }, (_, i) => lista.slice(i * 3, i * 3 + 3)) : [lista];
        for (const fila of filas) {
          const k = fila.length;
          fila.forEach((n, i) => {
            let x, py, lado = false, w;
            if (movil && k === 1) { x = cardX + 46; py = yy + 17; lado = true; w = W - x - 4; }
            else if (movil) { const zona = W - 56 - 4; w = zona / k - 6; x = 56 + (zona * (i + .5)) / k; py = yy + 17; }
            else { w = 172; x = cardX + cardW + 95 + ni * 188; py = my + (i - (k - 1) / 2) * 122; ancho = Math.max(ancho, x + 100); }
            entrada.set(n, movil ? [x, py - 17] : [x - 17, py]);
            salida.set(n, movil ? [x, lado ? py + 17 : py + 76] : [x + 17, py]);
            const icono = svg('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' });
            icono.append(svg('path', { d: DIBUJO[n.estado], ...(n.estado === 'en_curso' ? { fill: '#fff', stroke: 'none' } : {}) }));
            lienzo.append(el('button', { type: 'button', clase: `etapa ${lado ? 'lado' : 'abajo'} ${n.estado}${brilla(n) ? ' activo' : ''}`, onclick: () => ir('p=' + encodeURIComponent(d.id)),
              css: { '--c': `var(--${n.estado})`, left: lado ? x - 17 : x - w / 2, top: py - 17, width: w } },
              el('span', { clase: 'punto' }, icono), el('span', { clase: 'txt' }, el('span', { clase: 'dos' }, n.nombre), el('small', {}, n.miembros.length > 1 && n.estado === 'hecha' ? 'Hechas' : ESTADOS[n.estado]))));
          });
          yy += k === 1 ? 74 : 124;
        }
      });
      const origen = movil ? [cardX + 46, my + alto / 2] : [cardX + cardW, my];
      const camino = new Set(); // ramas hasta cada etapa donde se está trabajando
      for (const meta of nodos.filter(brilla)) for (let n = meta; n; n = nodos[n.deps[0]]) camino.add(n);
      nodos.forEach((n) => (n.deps.length ? n.deps.map((p) => nodos[p]) : [null]).forEach((p) => {
        const c = curva(p ? salida.get(p) : origen, entrada.get(n), movil);
        const listo = p ? p.estado === 'hecha' : n.estado !== 'pendiente';
        camino.has(n) && (!p || camino.has(p)) ? luz(c) : trazo(c, listo ? '#23804F' : '#C3CBD6', listo ? 3 : 2);
      }));
      y = movil && nodos.length ? yy + 6 : y + altoFila + 20;
    }
    y = Math.max(y, movil ? 0 : cy + 92) + (movil ? 16 : 24);
  });

  function hojas(d, x, y0, enMovil, desde) {
    if (!d.etapas.length) return y0;
    const deps = conexiones(d), orden = [], puesto = new Set();
    const poner = (i, nivel) => { if (puesto.has(i)) return; puesto.add(i); orden.push([i, nivel]); deps.forEach((p, j) => { if (p.includes(i)) poner(j, nivel + 1); }); };
    deps.forEach((p, i) => { if (!p.length) poner(i, 0); });
    const pos = new Map();
    orden.forEach(([i, nivel], fila) => {
      const px = x + nivel * 28, py = y0 + fila * 30, padre = deps[i].map((p) => pos.get(p)).find(Boolean);
      pos.set(i, [px, py]);
      if (padre) trazo(`M${padre[0]} ${padre[1] + 7} V${py} H${px - 7}`, '#2FA99B', 2, '5 5');
      else if (enMovil) S.prepend(svg('path', { d: `M${x} ${y0 - 22} V${py - 7}`, stroke: '#2FA99B', 'stroke-width': 2, 'stroke-dasharray': '5 5' }));
      else trazo(curva(desde, [px - 7, py]), '#2FA99B', 2, '5 5');
      S.append(svg('path', { d: `M${px} ${py - 7}l7 7-7 7-7-7z`, fill: d.etapas[i].estado === 'hecha' ? '#2FA99B' : '#080808', stroke: '#2FA99B', 'stroke-width': 2 }));
      lienzo.append(el('button', { type: 'button', clase: 'hoja linea', css: { left: px + 15, top: py - 11, maxWidth: enMovil ? W - px - 24 : 340 }, onclick: () => ir('p=' + encodeURIComponent(d.id)) }, d.etapas[i].nombre));
    });
    return y0 + orden.length * 30;
  }

  if (banca.size) {
    const x0 = movil ? 8 : 6, celda = movil ? (W - 16) / 3 : 160, porFila = movil ? 3 : 6;
    lienzo.append(el('span', { clase: 'rotulo banca-titulo', css: { left: movil ? 16 : 28, top: y } }, 'Sin proyectos activos'));
    y += 38;
    [...banca].forEach(([k, nombre], i) => {
      const act = v.actividad.find((a) => a.bot === k), foco = act && mapa.destinos.get(act.destinoId), figura = figuras.get(k);
      lienzo.append(el('div', { clase: `rotulo bot banca${figura ? ' figura' : ''}${act ? ' activo' : ''}`, css: { left: x0 + (i % porFila) * celda, top: y + Math.floor(i / porFila) * 142, width: celda } },
        el('span', { clase: 'circulo', 'aria-hidden': 'true' }, figura ? dibujarFigura(figura, svg) : inicial(nombre)), el('span', { clase: 'dos' }, nombre), act ? el('span', { clase: 'sub dos' }, `Trabajando${foco ? ` en ${foco.titulo}` : ''}`) : null));
    });
    y += Math.ceil(banca.size / porFila) * 142 + 10;
    if (!movil) ancho = Math.max(ancho, x0 + Math.min(banca.size, porFila) * celda + 20);
  }
  if (!movil) for (const d of visibles) for (const id of d.dependeDe) {
    const a = sitios.get(d.id), b = sitios.get(id);
    if (!a || !b) continue;
    const x = cardX + 30, s = b.y < a.y ? 1 : -1;
    trazo(`M${x} ${a.y - (s * cardH) / 2} V${b.y + s * (cardH / 2 + 8)}`, '#8793A4', 2, '6 6');
    S.append(svg('path', { d: `M${x - 6} ${b.y + s * (cardH / 2 + 12)} h12 l-6 ${-s * 10}z`, fill: '#8793A4' }));
    lienzo.append(el('span', { clase: 'rotulo m', css: { left: x + 12, top: a.y - (s * cardH) / 2 - (s > 0 ? 24 : -4) } }, 'depende de'));
  }
  lienzo.style.width = `${ancho}px`; lienzo.style.height = `${y}px`;
  cont.replaceChildren(lienzo);
  document.body.classList.toggle('libre', !movil);
  if (!movil) { cont.append(controles()); mover(); }
  conocidos = new Set(mapa.destinos.keys());
}

// ---------- Mover y acercar (computador) ----------
const ZOOM_MIN = 0.1, ZOOM_MAX = 2.5;
let encuadre = { x: 28, y: 0, z: 1 };
try { const g = JSON.parse(guardado.leer('vista')); if (g && [g.x, g.y, g.z].every(Number.isFinite) && g.z >= ZOOM_MIN && g.z <= ZOOM_MAX) encuadre = g; } catch { /* encuadre inicial */ }
const libre = () => document.body.classList.contains('libre');
let guardarVista;
function mover() {
  const l = $('mapa').querySelector('.lienzo');
  if (!l) return;
  l.style.transform = `translate(${encuadre.x}px, ${encuadre.y}px) scale(${encuadre.z})`;
  const n = $('nivel'); if (n) n.textContent = `${Math.round(encuadre.z * 100)}%`;
  clearTimeout(guardarVista); guardarVista = setTimeout(() => guardado.poner('vista', JSON.stringify(encuadre)), 300);
}
/** Cambia el zoom dejando quieto el punto (px, py) del recuadro. */
function acercar(factor, px, py) {
  const c = $('mapa'); px ??= c.clientWidth / 2; py ??= c.clientHeight / 2;
  const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, encuadre.z * factor)), f = z / encuadre.z;
  encuadre = { x: px - (px - encuadre.x) * f, y: py - (py - encuadre.y) * f, z };
  mover();
}
function verTodo() {
  const c = $('mapa'), l = c.querySelector('.lienzo');
  const z = Math.min(1, Math.max(ZOOM_MIN, Math.min((c.clientWidth - 56) / l.offsetWidth, (c.clientHeight - 40) / l.offsetHeight)));
  encuadre = { x: (c.clientWidth - l.offsetWidth * z) / 2, y: Math.max(10, (c.clientHeight - l.offsetHeight * z) / 2), z };
  mover();
}
function controles() {
  const b = (t, titulo, f) => el('button', { type: 'button', title: titulo, 'aria-label': titulo, onclick: f }, t);
  return el('div', { clase: 'controles' }, b('−', 'Alejar', () => acercar(1 / 1.25)), el('span', { id: 'nivel' }), b('+', 'Acercar', () => acercar(1.25)), b('Ver todo', 'Ver todo el mapa', verTodo));
}
{
  const c = $('mapa'), dedos = new Map();
  let arrastro = false, inicioX = 0, inicioY = 0, giro = 1;
  const local = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener('wheel', (e) => {
    if (!libre()) return;
    e.preventDefault();
    const paso = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? c.clientHeight : 1;
    if (e.ctrlKey || e.metaKey) acercar(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * paso)) * 0.01), ...local(e));
    else {
      const lado = e.shiftKey && !e.deltaX;
      encuadre.x -= (lado ? e.deltaY : e.deltaX) * paso; encuadre.y -= (lado ? 0 : e.deltaY) * paso; mover();
    }
  }, { passive: false });
  // Safari avisa el pellizco del trackpad de otra forma.
  c.addEventListener('gesturestart', (e) => { if (libre()) { e.preventDefault(); giro = 1; } });
  c.addEventListener('gesturechange', (e) => { if (libre() && dedos.size < 2) { e.preventDefault(); acercar(e.scale / giro, ...local(e)); giro = e.scale; } });
  c.addEventListener('pointerdown', (e) => {
    if (!libre() || e.button > 1 || e.target.closest('.controles')) return;
    if (e.button === 1) e.preventDefault();
    if (!dedos.size) { arrastro = false; [inicioX, inicioY] = [e.clientX, e.clientY]; }
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
  });
  addEventListener('pointermove', (e) => {
    const antes = dedos.get(e.pointerId);
    if (!antes) return;
    if (e.pointerType === 'mouse' && !e.buttons) { soltar(e); return; }
    if (!arrastro && dedos.size < 2 && Math.hypot(e.clientX - inicioX, e.clientY - inicioY) < 5) return;
    arrastro = true; c.classList.add('arrastrando');
    if (dedos.size === 2) {
      const otro = [...dedos].find(([id]) => id !== e.pointerId)[1], r = c.getBoundingClientRect();
      const d0 = Math.hypot(antes[0] - otro[0], antes[1] - otro[1]) || 1, d1 = Math.hypot(e.clientX - otro[0], e.clientY - otro[1]) || 1;
      acercar(d1 / d0, otro[0] - r.left, otro[1] - r.top);
    } else { encuadre.x += e.clientX - antes[0]; encuadre.y += e.clientY - antes[1]; mover(); }
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
  });
  const soltar = (e) => { dedos.delete(e.pointerId); if (!dedos.size) c.classList.remove('arrastrando'); };
  addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
  // Al soltar después de arrastrar no se abre lo que quedó debajo.
  c.addEventListener('click', (e) => { if (arrastro && e.detail) { e.preventDefault(); e.stopPropagation(); } arrastro = false; }, true);
  // Con teclado, el mapa sigue al elemento elegido.
  c.addEventListener('focusin', (e) => {
    if (!libre()) return;
    c.scrollTop = c.scrollLeft = 0;
    if (!e.target.matches(':focus-visible') || e.target.closest('.controles')) return;
    const r = c.getBoundingClientRect(), n = e.target.getBoundingClientRect();
    if (n.left < r.left || n.right > r.right) encuadre.x += r.left + r.width / 2 - (n.left + n.width / 2);
    if (n.top < r.top || n.bottom > r.bottom) encuadre.y += r.top + r.height / 2 - (n.top + n.height / 2);
    mover();
  });
}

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
      ejemplo = false; conocidos = null; faltanFiguras = true; etag = datos.etag; ultimaLectura = Date.now(); error = '';
      cargar(datos.texto); firma = '';
      if (!quedo) alert('Este navegador no deja guardar la clave. Te la pedirá cada vez.');
      ir(''); ciclo();
    } catch (e) { msg.textContent = e.message; b.disabled = false; }
  } }, el('label', {}, 'Repositorio de datos', repo), el('label', {}, 'Clave de solo lectura', llave), msg, b);
}
function inicio() {
  return el('div', { clase: 'inicio' }, el('h2', {}, 'Conecta tus datos'), el('p', { clase: 'm' }, 'La clave queda solo en este equipo.'), formulario('Conectar'),
    el('button', { type: 'button', clase: 'boton claro', onclick: () => { ejemplo = true; paso = 0; conocidos = null; ciclo(); } }, 'Ver un ejemplo'));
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
