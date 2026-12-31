// Las vistas de la sala de control, menos el mapa: bots, un bot abierto, proyectos y la línea de tiempo.
import { clave } from './logica.js';
import { dibujarFigura } from './figuras.js';
import { diaDe, sumarDias } from './historial.js';
import { el, svg, corta, hora, inicial, nombreCorto, cronometro, duracionCorta, libreDesde, reparto, escalaDia } from './piezas.js';

const ESTADO = { en_curso: ['En curso', 'celeste'], esperando_aprobacion: ['Te espera', 'morado'], esperando: ['Espera a otro', 'suave'] };
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * `c` trae todo lo que se dibuja: { mapa, v, figuras, bots, tramos, ir }.
 * `bots` es la lista [clave, nombre] en el orden fijo de la pantalla.
 */
export function cara(c, nombre, clase = '') {
  const f = c.figuras.get(clave(nombre));
  return el('span', { clase: `av ${clase}${f ? '' : ' letra'}`, 'aria-hidden': 'true' }, f ? dibujarFigura(f, svg) : nombre ? inicial(nombre) : '');
}
const actividadDe = (c, k) => c.v.actividad.find((a) => a.bot === k);
export const queHace = (c, a) => a.texto || a.etapa || c.mapa.destinos.get(a.destinoId)?.titulo || 'Trabajando';
const abrir = (c, d) => () => c.ir('p=' + encodeURIComponent(d.id));
const deBot = (c, k) => [...c.mapa.destinos.values()].filter((d) => d.situacion === 'activo' && clave(d.bot) === k);

/** Pone al día los relojes y los "hace 5 min" sin redibujar la vista. */
export function latir(raiz) {
  const ahora = Date.now();
  for (const n of raiz.querySelectorAll('[data-corre]')) n.textContent = cronometro(ahora - n.dataset.corre);
  for (const n of raiz.querySelectorAll('[data-libre]')) { const t = libreDesde(Number(n.dataset.libre), ahora); if (n.textContent !== t) n.textContent = t; }
}
export const corre = (t) => { const n = el('span', { clase: 'num' }, cronometro(Date.now() - t)); n.dataset.corre = t; return n; };
const libre = (c, k, tag = 'p') => { const t = c.mapa.ultimoPorBot.get(k) || 0, n = el(tag, {}, libreDesde(t)); n.dataset.libre = t; return n; };

// ---------- Bots ----------
export function vistaBots(c, caja) {
  const chico = innerWidth < 820, n = c.v.aprobar.length;
  const cuadros = c.bots.map(([k, nombre]) => {
    const a = actividadDe(c, k);
    return el('button', { type: 'button', clase: 'cuadro' + (a ? ' trabaja' : ''), title: a ? `${nombre}: ${queHace(c, a)}` : nombre, onclick: () => c.ir('b=' + encodeURIComponent(k)) },
      el('span', { clase: 'dentro' }, cara(c, nombre), el('span', { clase: 'txt' }, el('strong', {}, nombreCorto(nombre)), a ? el('span', { clase: 'que' }, queHace(c, a)) : (() => { const l = libre(c, k, 'span'); l.className = 'que'; return l; })(), a ? corre(a.inicio) : null)));
  });
  const rejilla = el('div', { clase: 'rejilla rueda' }, ...cuadros);
  const esperan = el('aside', { clase: 'esperan' },
    el(chico ? 'button' : 'h2', chico ? { type: 'button', clase: 'h2', onclick: () => c.ir('ver=aprobar') } : {}, 'Te esperan', el('span', { clase: 'num morado' }, String(n))),
    chico ? null : el('div', { clase: 'rueda' }, ...c.v.aprobar.map(({ d, w }) => el('button', { type: 'button', clase: 'espera', onclick: abrir(c, d) }, cara(c, d.bot || ''), el('span', { clase: 'txt' }, el('b', { clase: 'linea' }, d.titulo), el('span', { clase: 'linea suave' }, w.etapa || w.texto || 'Sin detalle')))), n ? null : el('p', { clase: 'suave nada' }, 'Nada por aprobar.')));
  caja.replaceChildren(el('div', { clase: 'v-bots' }, c.bots.length ? rejilla : el('p', { clase: 'suave' }, 'Todavía no hay bots. Aparecen solos con su primer aviso.'), esperan));
  if (!c.bots.length) return;
  const g = reparto(c.bots.length, rejilla.clientWidth, rejilla.clientHeight, chico);
  rejilla.style.gridTemplate = `repeat(${g.f}, minmax(${chico ? 48 : 58}px, 1fr)) / repeat(${g.c}, minmax(0, 1fr))`;
  rejilla.classList.toggle('tres', chico && g.c > 2);
}

// ---------- Un bot ----------
export function vistaBot(c, caja, k) {
  const nombre = c.bots.find(([x]) => x === k)?.[1] || k, a = actividadDe(c, k), todo = deBot(c, k);
  const proyectos = todo.filter((d) => d.clase === 'proyecto'), ideas = todo.filter((d) => d.clase === 'idea');
  const dato = (t, x) => el('div', {}, el('dt', {}, t), el('dd', {}, x));
  const num = (n) => el('span', { clase: 'num' }, String(n));
  caja.replaceChildren(el('div', { clase: 'v-bot rueda' },
    el('aside', {}, cara(c, nombre, 'grande' + (a ? ' prendido' : '')),
      a ? el('p', { clase: 'celeste ahora' }, queHace(c, a), ' ', corre(a.inicio)) : null,
      el('dl', {}, dato('Estado', a ? 'Trabajando' : libre(c, k, 'span')), dato('Proyectos', num(proyectos.length)), dato('Etapas hechas', num(proyectos.reduce((s, d) => s + c.v.porId.get(d.id).hechas, 0))), dato('Ideas guardadas', num(ideas.length)))),
    el('div', { clase: 'suyos' },
      ...proyectos.map((d) => {
        const vivas = etapasVivas(c, d);
        return el('section', {}, el('button', { type: 'button', clase: 'titulo', onclick: abrir(c, d) }, el('strong', {}, d.titulo), d.etapas.length ? el('span', { clase: 'num suave' }, `${c.v.porId.get(d.id).hechas}/${d.etapas.length}`) : el('span', { clase: 'suave' }, 'Sin etapas')),
          d.etapas.length ? el('ol', { clase: 'riel' }, ...d.etapas.map((x) => { const viva = vivas.has(clave(x.nombre)), e = viva ? ['Trabajando ahora', 'celeste'] : ESTADO[x.estado]; return el('li', { clase: x.estado + (viva ? ' viva' : '') }, el('i', {}), el('span', {}, x.nombre, e ? el('small', { clase: e[1] }, e[0]) : null)); })) : null);
      }),
      ...ideas.map((d) => el('section', {}, el('button', { type: 'button', clase: 'titulo', onclick: abrir(c, d) }, el('strong', {}, d.titulo), el('span', { clase: 'suave' }, 'Idea')))),
      todo.length ? null : el('p', { clase: 'suave' }, 'Sin proyectos activos.'))));
}
const etapasVivas = (c, d) => new Set(c.v.actividad.filter((a) => a.destinoId === d.id && a.etapa).map((a) => clave(a.etapa)));

// ---------- Proyectos ----------
export function vistaProyectos(c, caja) {
  const orden = new Map(c.bots.map(([k], i) => [k, i])), puesto = (d) => orden.get(clave(d.bot)) ?? 999;
  const vivo = (d) => c.v.actividad.find((a) => a.destinoId === d.id);
  const lista = [...c.mapa.destinos.values()].filter((d) => d.clase === 'proyecto' && d.situacion === 'activo' && !c.ocultos.has(clave(d.bot)))
    .sort((a, b) => Number(!!vivo(b)) - Number(!!vivo(a)) || puesto(a) - puesto(b));
  const guardados = [...c.mapa.destinos.values()].filter((d) => d.situacion !== 'activo').length;
  const otros = [['estancados', c.v.estancados.length, 'estancado', 'estancados'], ['seguimiento', c.v.seguimiento.length, 'en seguimiento', 'en seguimiento'], ['guardados', guardados, 'archivado', 'archivados']].filter((x) => x[1]);
  caja.replaceChildren(el('div', { clase: 'v-proyectos' },
    el('div', { clase: 'fila cabeza' }, el('span', {}), ...['Proyecto', 'Etapas', 'Ahora', 'Después'].map((t) => el('span', {}, t))),
    el('div', { clase: 'rueda filas' }, ...lista.map((d) => fila(c, d, vivo(d))), lista.length ? null : el('p', { clase: 'suave nada' }, 'Todavía no hay proyectos.')),
    otros.length ? el('div', { clase: 'otros' }, ...otros.map(([id, n, uno, varios]) => el('button', { type: 'button', onclick: () => c.ir('ver=' + id) }, plural(n, uno, varios)))) : null));
}
function fila(c, d, a) {
  const e = c.v.porId.get(d.id), vivas = etapasVivas(c, d), n = d.etapas.length, viva = (x) => vivas.has(clave(x.nombre));
  const en = (...s) => d.etapas.find((x) => s.includes(x.estado)), actual = en('en_curso', 'esperando_aprobacion') || en('esperando');
  const pasa = a ? [queHace(c, { ...a, texto: a.etapa || a.texto })]
    : e.estancado ? [`Estancado, ${plural(e.dias, 'día', 'días')} sin avance`, null, 'rojo']
      : actual ? [actual.nombre, ESTADO[actual.estado]] : d.espera ? [d.espera.texto || 'Sin detalle', ESTADO[d.espera.estado]] : [e.completo ? 'Todo hecho' : 'Nadie trabajando', null, 'suave'];
  const sigue = d.etapas.find((x) => x.estado === 'pendiente' && !viva(x));
  let hasta = d.etapas.findIndex((x) => x.estado !== 'hecha'); if (hasta < 0) hasta = n - 1;
  return el('button', { type: 'button', clase: 'fila' + (a ? ' trabaja' : ''), onclick: abrir(c, d) }, cara(c, d.bot || ''), el('b', { clase: 'linea' }, d.titulo),
    n ? el('span', { clase: 'hilo', role: 'img', 'aria-label': `${e.hechas} de ${n} etapas hechas`, css: { width: Math.min(232, (n - 1) * 31 + 9) } }, el('u', { css: { width: `${n > 1 ? (100 * hasta) / (n - 1) : 0}%` } }), ...d.etapas.map((x) => el('i', { clase: x.estado + (viva(x) ? ' viva' : '') }))) : el('span', { clase: 'suave hilo-no' }, 'Sin etapas'),
    el('span', { clase: `linea ahora ${pasa[2] || ''}` }, pasa[0], pasa[1] ? el('span', { clase: `marca-e ${pasa[1][1]}` }, pasa[1][0]) : null), el('span', { clase: 'linea suave despues' }, sigue ? sigue.nombre : ''));
}

// ---------- Línea de tiempo ----------
export function lineaDelDia(c, caja, dia) {
  const ahora = Date.now(), fin = sumarDias(dia, 1), hoy = diaDe(ahora);
  const tramos = c.tramos.filter((t) => t.hasta >= dia && t.desde < fin && !c.ocultos.has(t.k));
  const filas = [...c.bots].map(([k, nombre]) => ({ nombre, l: tramos.filter((t) => t.k === k).sort((x, y) => x.desde - y.desde) }));
  const { a, b, marcas, esHoy } = escalaDia(tramos, dia, fin, ahora), pct = (t) => (100 * (Math.min(b, Math.max(a, t)) - a)) / (b - a);
  const ancho = Math.max(200, caja.clientWidth - 200), px = (t) => (pct(t) / 100) * ancho;
  const s = caja.querySelector('.rueda')?.scrollTop || 0;
  const guias = el('div', { clase: 'guias' }, ...marcas.filter((t) => !esHoy || px(b) - px(t) > 52).map((t) => el('span', { css: { left: `${pct(t)}%` } }, el('span', { clase: 'num' }, t === fin ? '24:00' : hora(t)))), esHoy ? el('span', { clase: 'ya', css: { left: '100%' } }, el('span', {}, 'Ahora')) : null);
  const barras = new Map(); // cada barra con su trabajo y su bot, para el recuadro
  const dibujada = el('div', { clase: 'rueda pistas' }, ...filas.map(({ nombre, l }) => el('div', { clase: 'pista' }, el('span', { clase: 'quien' }, cara(c, nombre), el('span', { clase: 'linea' }, nombreCorto(nombre))),
    el('div', { clase: 'barra-dia' }, ...l.flatMap((t, i) => {
      const x = px(t.desde), w = Math.max(7, px(t.hasta) - x), libreDer = (l[i + 1] ? px(l[i + 1].desde) : ancho) - x - w;
      const u = el('button', { type: 'button', clase: t.abierto ? 'viva' : '', 'aria-label': `${nombre}, ${t.texto}, ${horario(t)}`, css: { left: Math.min(x, ancho - w), width: w } });
      barras.set(u, { t, nombre });
      return [u, !t.abierto && t.entero && libreDer > 62 ? el('em', { clase: 'num', css: { left: x + w + 8 } }, duracionCorta(t.hasta - t.desde)) : null];
    }).filter(Boolean)))));
  const titulo = dia === hoy ? 'Hoy' : dia === sumarDias(hoy, -1) ? 'Ayer' : new Date(dia).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' });
  const enFoco = barrasDe(caja).find((u) => u === document.activeElement), idFoco = enFoco && caja.barras.get(enFoco).t;
  caja.replaceChildren(el('h2', {}, titulo), el('div', { clase: 'lienzo-dia' }, guias, dibujada));
  dibujada.scrollTop = s;
  caja.barras = barras; caja.datos = c;
  if (!caja.escucha) escuchar(caja);
  // Llegaron datos mientras se miraba una barra: el recuadro sigue en la misma.
  const misma = (id) => id && [...barras].find(([, b]) => b.t.k === id.k && b.t.desde === id.desde && b.t.destinoId === id.destinoId)?.[0];
  misma(idFoco)?.focus({ preventScroll: true });
  mostrarGlobo(caja, misma(caja.mirando));
}
const barrasDe = (caja) => [...(caja.barras?.keys() || [])];
const fechaHora = (t, otra) => (t < diaDe(otra) ? `${corta(t)}, ` : '') + hora(t);
const horario = (t) => (t.fin == null ? `desde ${t.inicio < diaDe(Date.now()) ? 'el ' : 'las '}${fechaHora(t.inicio, Date.now())}` : t.inicio == null ? `terminó a las ${hora(t.fin)}` : hora(t.inicio) === hora(t.fin) && t.fin - t.inicio < 60000 ? `a las ${hora(t.fin)}` : t.inicio < diaDe(t.fin) ? `${corta(t.inicio)}, ${hora(t.inicio)} a ${corta(t.fin)}, ${hora(t.fin)}` : `${hora(t.inicio)} a ${hora(t.fin)}`);

/** Muestra qué trabajo es la barra `u`. Sin barra, lo esconde. */
function mostrarGlobo(caja, u) {
  caja.querySelector('.globo')?.remove(); caja.querySelector('.sobre')?.classList.remove('sobre');
  const b = u && caja.barras.get(u);
  caja.mirando = b ? b.t : null;
  if (!b) return;
  const { t, nombre } = b, proyecto = caja.datos.mapa.destinos.get(t.destinoId)?.titulo, texto = horario(t);
  u.classList.add('sobre');
  const r = u.getBoundingClientRect(), centro = r.width > 60 && caja.puntero ? Math.min(r.right - 8, Math.max(r.left + 8, caja.puntero)) : r.left + Math.min(r.width, 60) / 2;
  globo(caja, r, centro, el('div', { clase: 'bot-globo' }, cara(caja.datos, nombre), el('b', {}, nombre)), el('p', { clase: 'que-globo' }, t.texto), proyecto ? el('p', { clase: 'suave' }, proyecto) : null,
    el('div', { clase: 'num hora-globo' }, el('span', {}, texto.charAt(0).toUpperCase() + texto.slice(1)), t.fin == null ? corre(t.inicio) : t.inicio == null ? null : el('span', {}, duracionCorta(t.fin - t.inicio))));
}
/** Recuadro con `hijos` debajo de lo que se está mirando (`r`); si no cabe, encima. Siempre dentro de la pantalla. */
export function globo(caja, r, centro, ...hijos) {
  const g = el('div', { clase: 'globo', role: 'status' }, ...hijos);
  caja.append(g);
  const izq = Math.max(12, Math.min(centro - 46, innerWidth - g.offsetWidth - 12)), abajo = r.bottom + 13 + g.offsetHeight < innerHeight - 8;
  g.classList.toggle('arriba', !abajo);
  Object.assign(g.style, { left: `${izq}px`, top: `${abajo ? r.bottom + 13 : Math.max(8, r.top - 13 - g.offsetHeight)}px` });
  g.style.setProperty('--x', `${centro - izq - 5}px`);
}
/** Muestra la nota de cada elemento de `caja.notas` (elemento → función que arma el contenido) al pasar el mouse o llegar con el teclado. */
export function escucharGlobo(caja) {
  const quitar = () => { caja.querySelector('.globo')?.remove(); caja.notado = null; };
  const ver = (n) => { if (n === caja.notado) return; quitar(); if (!n) return; caja.notado = n; const r = n.getBoundingClientRect(); globo(caja, r, r.left + Math.min(r.width / 2, 46), ...caja.notas.get(n)()); };
  // Llegaron datos nuevos: si el mouse sigue ahí, el recuadro también.
  const bajo = caja.raton && document.elementFromPoint(caja.raton[0], caja.raton[1]);
  caja.notado = null;
  const de = (t) => { for (let n = t; n && n !== caja; n = n.parentElement) if (caja.notas?.has(n)) return n; return null; };
  if (bajo && caja.contains(bajo)) ver(de(bajo));
  if (caja.escuchaGlobo) return;
  caja.escuchaGlobo = true;
  caja.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { caja.raton = [e.clientX, e.clientY]; if (caja.notas) ver(de(e.target)); } });
  caja.addEventListener('pointerleave', () => { caja.raton = null; if (caja.notas) quitar(); });
  caja.addEventListener('focusin', (e) => { if (caja.notas && e.target.matches(':focus-visible')) ver(de(e.target)); });
  caja.addEventListener('focusout', () => { if (caja.notas && !caja.raton) quitar(); });
  caja.addEventListener('keydown', (e) => { if (caja.notas && e.key === 'Escape') quitar(); });
  caja.addEventListener('scroll', () => { if (caja.notas) quitar(); }, true);
}
function escuchar(caja) {
  caja.escucha = true;
  // Las barras son delgadas: basta con pasar cerca, en la misma fila.
  const cerca = (e) => {
    let mejor = null, d = 9;
    for (const u of barrasDe(caja)) {
      const r = u.getBoundingClientRect();
      if (e.clientY < r.top - 8 || e.clientY > r.bottom + 8) continue;
      const x = Math.max(r.left - e.clientX, e.clientX - r.right, 0);
      if (x < d || (x === d && mejor && caja.barras.get(u).t.abierto)) { mejor = u; d = x; }
    }
    return mejor;
  };
  const mirar = (e) => { const u = cerca(e); caja.puntero = e.clientX; if ((u ? caja.barras.get(u).t : null) !== caja.mirando) mostrarGlobo(caja, u); };
  caja.addEventListener('pointermove', mirar);
  caja.addEventListener('pointerdown', mirar);
  caja.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') mostrarGlobo(caja, null); });
  caja.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible') && caja.barras.has(e.target)) { caja.puntero = 0; mostrarGlobo(caja, e.target); } });
  caja.addEventListener('focusout', () => { if (caja.isConnected && !caja.matches(':hover')) mostrarGlobo(caja, null); });
  caja.addEventListener('keydown', (e) => { if (e.key === 'Escape') mostrarGlobo(caja, null); });
  caja.addEventListener('scroll', () => mostrarGlobo(caja, null), true);
}
