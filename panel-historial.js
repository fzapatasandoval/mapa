// El historial en pantalla. Lo usan el mapa y la oficina.
import { clave } from './logica.js';
import { diaDe, sumarDias, periodo, mover } from './historial.js';
import { dibujarFigura } from './figuras.js';

function el(tag, props = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k === 'clase' ? (n.className = v) : k === 'css' ? Object.assign(n.style, v) : k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...hijos.filter((h) => h != null && h !== ''));
  return n;
}
function svg(tag, attrs) { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; }
const hora = (t) => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
const lista = new Intl.ListFormat('es');
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fecha = (t, o) => new Date(t).toLocaleDateString('es-CL', o).replace(/\./g, '');
const cuantas = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const duracion = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? 'menos de 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };

/** `opciones()` entrega lo que cambia: { datos, figuras, abrir } y, si sirve, `alCambiar` (se llama al elegir otro periodo). */
export function crearHistorial(opciones) {
  const raiz = el('div', { clase: 'historial' }), abiertas = new Set();
  let modo = 'dia', ancla = diaDe(Date.now()), bot = null, hoyVisto = ancla;

  const cara = (nombre, chico) => {
    const f = opciones().figuras.get(clave(nombre));
    return el('span', { clase: `cara${f ? '' : ' letra'}${chico ? ' chica' : ''}`, title: nombre, 'aria-hidden': 'true' }, f ? dibujarFigura(f, svg) : nombre.replace(/^bot\s+(?=\S)/i, '').slice(0, 1).toUpperCase());
  };
  const nombrePeriodo = () => {
    const hoy = diaDe(Date.now()), [a, b] = periodo(modo, ancla), dentro = hoy >= a && hoy < b;
    if (modo === 'dia') return (dentro ? 'Hoy, ' : a === sumarDias(hoy, -1) ? 'Ayer, ' : '') + (dentro || a === sumarDias(hoy, -1) ? fecha(a, { day: 'numeric', month: 'long' }) : mayus(fecha(a, { weekday: 'long', day: 'numeric', month: 'short' })));
    if (modo === 'mes') return mayus(fecha(a, { month: 'long', year: 'numeric' }));
    return `${fecha(a, { day: 'numeric', month: 'short' })} al ${fecha(sumarDias(b, -1), { day: 'numeric', month: 'short' })}`;
  };
  const ir = (f) => () => { f(); pintar(); opciones().alCambiar?.(); };
  // A la vista queda la tarea y su responsable. Lo que hicieron los demás aparece al abrirla.
  function fila(t) {
    const abierta = abiertas.has(t.id), hay = t.pasos.length > 0, otros = t.bots.slice(1), partes = [t.proyecto, t.conInicio && duracion(t.hasta - t.desde)].filter(Boolean).join(' · ');
    const detalle = abierta ? 'Ocultar detalle' : otros.length ? `Ver detalle, con ${lista.format(otros)}` : 'Ver detalle';
    const cab = el(hay ? 'button' : 'div', { clase: 'tarea', ...(hay ? { type: 'button', 'aria-expanded': String(abierta), onclick: ir(() => (abierta ? abiertas.delete(t.id) : abiertas.add(t.id))) } : {}) },
      el('time', {}, hora(t.hasta)), el('span', { clase: 'cuerpo' }, el('span', { clase: 'quien' }, cara(t.bot || '?'), el('b', {}, t.bot || 'Sin bot')), el('span', { clase: abierta ? '' : 'tres' }, t.texto), partes ? el('small', {}, partes) : null, hay ? el('small', { clase: 'mas' }, detalle) : null));
    return el('li', {}, cab, abierta ? el('ol', {}, ...t.pasos.map((p) => el('li', {}, cara(p.bot || '?', true), el('div', {}, el('b', {}, p.bot || 'Sin bot'), el('small', { clase: 'junto' }, [hora(p.t), p.decision ? 'decisión' : p.dura != null ? duracion(p.dura) : ''].filter(Boolean).join(' · ')), el('span', { clase: 'texto' }, p.texto)))), t.proyecto ? el('li', {}, el('button', { type: 'button', clase: 'enlace', onclick: () => opciones().abrir(t.destinoId) }, 'Ver el proyecto')) : null) : null);
  }
  function pintar() {
    const hoy = diaDe(Date.now());
    if (hoy !== hoyVisto) { if (ancla === hoyVisto) ancla = hoy; hoyVisto = hoy; } // al pasar la medianoche, "Hoy" avanza
    const { datos } = opciones(), [a, b] = periodo(modo, ancla), en = (x) => (x.hasta ?? x.t) >= a && (x.hasta ?? x.t) < b, de = (x) => !bot || x.bots.some((n) => clave(n) === bot);
    const delPeriodo = datos.tareas.filter(en), tareas = delPeriodo.filter(de), previas = datos.previas.filter(en).filter(de), sueltos = datos.sinCierre.filter((x) => en(x) && (!bot || clave(x.bot) === bot));
    const porBot = new Map(); for (const t of delPeriodo) for (const n of t.bots) { const k = clave(n); porBot.set(k, { n, c: (porBot.get(k)?.c || 0) + 1 }); }
    if (bot && !porBot.has(bot)) porBot.set(bot, { n: [...datos.tareas].flatMap((t) => t.bots).find((n) => clave(n) === bot) || bot, c: 0 });
    const dias = new Map(); for (const t of tareas) { const d = diaDe(t.hasta); dias.set(d, [...(dias.get(d) || []), t]); }
    const curso = datos.enCurso.filter((x) => en(x) && de(x)).length;
    const modos = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']];
    const foco = raiz.contains(document.activeElement) ? [...raiz.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    raiz.replaceChildren(
      el('div', { clase: 'modos', role: 'group', 'aria-label': 'Periodo' }, ...modos.map(([m, t]) => el('button', { type: 'button', 'aria-pressed': String(m === modo), onclick: ir(() => { modo = m; }) }, t))),
      el('div', { clase: 'nav' }, el('button', { type: 'button', 'aria-label': 'Anterior', onclick: ir(() => { ancla = mover(modo, ancla, -1); }) }, '‹'), el('strong', {}, nombrePeriodo()), el('button', { type: 'button', 'aria-label': 'Siguiente', disabled: b > hoy, onclick: ir(() => { ancla = mover(modo, ancla, 1); }) }, '›'), hoy >= a && hoy < b ? null : el('button', { type: 'button', clase: 'hoy', onclick: ir(() => { ancla = hoy; }) }, 'Hoy')),
      el('p', { clase: 'total', role: 'status' }, el('b', {}, cuantas(tareas.length, 'tarea', 'tareas')), porBot.size ? ` de ${cuantas(bot ? 1 : porBot.size, 'bot', 'bots')}` : '', curso ? ` · ${curso} en curso` : ''),
      ...(porBot.size > 1 || bot ? [el('div', { clase: 'filtro', role: 'group', 'aria-label': 'Filtrar por bot' }, ...[...porBot].sort((x, y) => y[1].c - x[1].c).map(([k, { n, c }]) => el('button', { type: 'button', 'aria-pressed': String(bot === k), 'aria-label': `${n}, ${cuantas(c, 'tarea', 'tareas')}`, title: n, onclick: ir(() => { bot = bot === k ? null : k; }) }, cara(n, true), String(c))))] : []),
      ...(modo === 'dia' ? [] : [barras(a, b, dias, hoy)]),
      ...(modo === 'dia' ? [tareas.length ? el('ul', {}, ...tareas.map(fila)) : el('p', { clase: 'nada' }, 'No hay tareas anotadas este día.')]
        : dias.size ? [...dias].flatMap(([d, l]) => [el('h3', {}, mayus(fecha(d, { weekday: 'long', day: 'numeric', month: 'short' }))), el('ul', {}, ...l.map(fila))]) : [el('p', { clase: 'nada' }, 'No hay tareas anotadas en este periodo.')]),
      ...(sueltos.length ? [el('details', {}, el('summary', {}, cuantas(sueltos.length, 'trabajo sin aviso de término', 'trabajos sin aviso de término')), el('ul', {}, ...sueltos.map((s) => el('li', { clase: 'previa' }, el('b', {}, `${s.bot}, ${hora(s.t)}`), el('span', {}, s.texto)))))] : []),
      ...(previas.length ? [el('details', {}, el('summary', {}, cuantas(previas.length, 'etapa hecha antes del mapa', 'etapas hechas antes del mapa')), el('p', { clase: 'nota' }, 'Se anotaron todas juntas al conectar los bots. No se sabe la hora real.'), el('ul', {}, ...previas.map((p) => el('li', { clase: 'previa' }, el('b', {}, p.texto), el('span', {}, [p.bot, p.proyecto].filter(Boolean).join(' · '))))))] : []));
    if (foco >= 0) raiz.querySelectorAll('button')[foco]?.focus({ preventScroll: true });
  }
  function barras(a, b, dias, hoy) {
    const max = Math.max(1, ...[...dias.values()].map((l) => l.length)), l = [];
    for (let d = a; d < b; d = sumarDias(d, 1)) l.push(d);
    return el('div', { clase: `barras ${modo}` }, ...l.map((d, i) => { const n = dias.get(d)?.length || 0; return el('button', { type: 'button', disabled: d > hoy, clase: d === hoy ? 'es-hoy' : '', 'aria-label': `${fecha(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${cuantas(n, 'tarea', 'tareas')}`, title: cuantas(n, 'tarea', 'tareas'), onclick: ir(() => { modo = 'dia'; ancla = d; }) },
      el('span', { clase: 'num' }, n && modo === 'semana' ? String(n) : ''), el('i', { css: { height: `${n ? Math.max(8, (n / max) * 100) : 0}%` } }), el('span', {}, modo === 'semana' ? fecha(d, { weekday: 'short' }).slice(0, 3) : i % 5 === 0 ? String(i + 1) : '')); }));
  }
  return { raiz, pintar, dia: () => ancla };
}
