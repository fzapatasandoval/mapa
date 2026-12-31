// Piezas chicas que comparten las vistas: crear elementos, fechas y el reparto de los cuadros.

export const ESTADOS = { hecha: 'Hecha', en_curso: 'En curso', esperando: 'Espera a otro', esperando_aprobacion: 'Por aprobar', pendiente: 'Pendiente' };
export const enDias = (n) => (n === 0 ? 'hoy' : n === 1 ? '1 día' : `${n} días`);

/** Crea un elemento. El contenido entra siempre como texto, nunca como HTML. */
export function el(tag, props = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'css') for (const [p, x] of Object.entries(v)) p.startsWith('--') ? n.style.setProperty(p, x) : (n.style[p] = typeof x === 'number' ? x + 'px' : x);
    else if (k === 'clase') n.className = v;
    else if (k in n) n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...hijos.filter((h) => h != null && h !== ''));
  return n;
}
export function svg(tag, attrs) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

export const corta = (t) => new Date(t).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }).replace('.', '');
export const hora = (t) => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
export const inicial = (nombre) => nombre.replace(/^bot\s+(?=\S)/i, '').slice(0, 1).toUpperCase();
/** "Nombre · Apellido largo" se muestra como "Nombre" donde hay poco espacio. */
export const nombreCorto = (nombre) => nombre.split(' · ')[0].trim() || nombre;

/** 252000 → "04:12". Pasada la hora, "1:04:12". */
export function cronometro(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), dos = (n) => String(n).padStart(2, '0');
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`;
}
export function duracionCorta(ms) {
  const s = Math.round(ms / 1000), m = Math.round(s / 60);
  return s < 60 ? `${s} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
/** Desde cuándo está libre un bot, según su último aviso. */
export function libreDesde(t, ahora = Date.now()) {
  if (!t) return 'Libre';
  const min = Math.floor((ahora - t) / 60000), dia = (x) => new Date(x).setHours(0, 0, 0, 0), dias = Math.round((dia(ahora) - dia(t)) / 86400000);
  if (min < 1) return 'Libre, recién';
  if (min < 60) return `Libre, hace ${min} min`;
  if (dias <= 0) return `Libre, hace ${Math.floor(min / 60)} h`;
  return dias === 1 ? 'Libre, desde ayer' : `Libre, desde el ${corta(t)}`;
}

/** Columnas y filas que dejan los cuadros más grandes para `n` bots en un espacio de `w` por `h`. */
export function reparto(n, w, h, chico = false) {
  if (n < 1) return { c: 1, f: 1 };
  if (chico) { const c = w > h * 1.3 || (h + 7) / Math.ceil(n / 2) < 55 ? 3 : 2; return { c, f: Math.ceil(n / c) }; }
  let mejor = { c: 1, f: n, nota: 0 };
  for (let c = 1; c <= n; c++) {
    const f = Math.ceil(n / c), a = (w - 12 * (c - 1)) / c, b = (h - 12 * (f - 1)) / f;
    const nota = Math.min(a / 1.7, b) * (a / b < .8 ? .6 : 1) * (1 - (.12 * (c * f - n)) / n);
    if (nota > mejor.nota) mejor = { c, f, nota };
  }
  return { c: mejor.c, f: mejor.f };
}

const MIN = 60000;
/** Rango y marcas de hora de la línea de tiempo de un día. */
export function escalaDia(tramos, dia, finDia, ahora) {
  const esHoy = ahora >= dia && ahora < finDia, tope = esHoy ? ahora : finDia;
  let a = Math.min(...tramos.map((t) => Math.max(t.desde, dia)), tope - 60 * MIN), b = esHoy ? ahora : Math.max(...tramos.map((t) => Math.min(t.hasta, finDia)), a + 60 * MIN);
  if (!tramos.length && !esHoy) { a = dia; b = finDia; }
  a = Math.max(dia, a);
  const paso = [10, 15, 30, 60, 120, 180, 240].find((p) => (b - a) / (p * MIN) <= 6) || 240;
  a = Math.max(dia, dia + Math.floor((a - dia) / (paso * MIN)) * paso * MIN);
  if (!esHoy) b = Math.min(finDia, dia + Math.ceil((b - dia) / (paso * MIN)) * paso * MIN);
  const marcas = [];
  for (let t = a; t <= b; t += paso * MIN) marcas.push(t);
  return { a, b, marcas, esHoy };
}
