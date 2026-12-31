// Convierte los avisos en una lista de tareas hechas. Sin pantalla ni red: se prueba solo.
import { clave, MINUTOS_BRILLO } from './logica.js';

// Avisos con la misma hora exacta que cuentan como carga inicial, y cuánto puede tardar un bot en partir tras un encargo.
const CARGA = 5, MARGEN = 60000, ESPERA = 600000, DOS_DIAS = 172800000, PAUSA = 10800000;
export const diaDe = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export const sumarDias = (dia, n) => { const d = new Date(dia); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };

/**
 * Una tarea es un trabajo que empezó y terminó, o una etapa o proyecto que se dio por terminado.
 * Lo que hicieron otros bots para esa tarea queda adentro, no como tarea aparte. Se sabe por `pedidoPor`;
 * si no viene, por haber trabajado a la vez en el mismo proyecto.
 * Los avisos cargados juntos con la misma hora son trabajo de antes del mapa: su fecha real no se conoce y van aparte.
 */
export function armarHistorial(eventos, destinos, ahora = Date.now()) {
  const juntos = new Map();
  for (const e of eventos) juntos.set(e.fecha, (juntos.get(e.fecha) || 0) + 1);
  const deCarga = (e) => juntos.get(e.fecha) >= CARGA;
  const abiertos = new Map(), trabajos = [], logros = [], previas = [], sinCierre = [];
  const trabajo = (ini, fin) => ({ desde: Math.min(ini?.fecha ?? fin.fecha, fin?.fecha ?? ini.fecha), hasta: fin?.fecha ?? ahora, abierto: !fin, conInicio: !!ini, bot: (fin || ini).bot, k: clave((fin || ini).bot), pedidoPor: clave(ini?.pedidoPor || fin?.pedidoPor || ''), destinoId: fin?.destinoId || ini?.destinoId || null, texto: fin?.texto || ini?.texto || (fin ? 'Trabajo terminado' : 'Trabajando'), padre: null });
  const sinAviso = (a) => sinCierre.push({ t: a.fecha, bot: a.bot, texto: a.texto, destinoId: a.destinoId });
  for (const e of eventos) {
    const de = `${clave(e.bot)}|`, k = de + e.destinoId;
    if (e.tipo === 'trabajo_empezado') {
      if (abiertos.has(k)) sinAviso(abiertos.get(k));
      abiertos.set(k, e);
    } else if (e.tipo === 'trabajo_terminado') {
      const previo = abiertos.has(k) ? k : [...abiertos.keys()].reverse().find((x) => x.startsWith(de) && (!e.destinoId || x === `${de}null`));
      trabajos.push(trabajo(previo && abiertos.get(previo), e)); abiertos.delete(previo);
    } else if (['etapa_terminada', 'proyecto_terminado'].includes(e.tipo)) (deCarga(e) ? previas : logros).push(e);
    else if (e.tipo === 'decision' && !deCarga(e)) logros.push(e);
  }
  for (const a of abiertos.values()) (ahora - a.fecha > MINUTOS_BRILLO * 60000 ? sinAviso(a) : trabajos.push(trabajo(a, null)));

  // ¿De qué trabajo mayor forma parte cada uno?
  trabajos.sort((a, b) => a.desde - b.desde || b.hasta - a.hasta);
  const raiz = (j) => { while (j.padre) j = j.padre; return j; };
  trabajos.forEach((j, n) => {
    const sirve = (i) => i !== j && raiz(i) !== j && (j.pedidoPor
      ? i.k === j.pedidoPor && i.k !== j.k && i.desde <= j.desde + MARGEN && i.hasta >= j.desde - ESPERA
      : j.destinoId && i.destinoId === j.destinoId && i.desde <= j.desde && i.hasta >= j.desde);
    let m = n; while (m + 1 < trabajos.length && trabajos[m + 1].desde <= j.desde + MARGEN) m++;
    for (; m >= 0 && trabajos[m].desde > j.desde - DOS_DIAS; m--) if (sirve(trabajos[m])) { j.padre = trabajos[m]; break; }
  });
  const grupos = new Map();
  for (const j of trabajos) { const r = raiz(j); grupos.set(r, [...(grupos.get(r) || []), j]); }

  const paso = (p) => ({ t: p.hasta, bot: p.bot, texto: p.texto, dura: p.conInicio ? p.hasta - p.desde : null });
  const tareas = [], enCurso = [], porDestino = new Map();
  for (const [r, l] of grupos) {
    const t = { destinoId: r.destinoId, desde: r.desde, hasta: Math.max(...l.map((x) => x.hasta)), conInicio: r.conInicio, texto: r.texto, bot: r.bot, pasos: l.filter((x) => x !== r && !x.abierto).map(paso) };
    (l.some((x) => x.abierto) ? enCurso : tareas).push(t);
    for (const d of new Set(l.map((x) => x.destinoId))) porDestino.set(d, [...(porDestino.get(d) || []), t]);
  }
  for (const e of logros) {
    const t = (porDestino.get(e.destinoId) || []).find((x) => e.fecha >= x.desde - MARGEN && e.fecha <= x.hasta + MARGEN);
    const texto = e.tipo === 'decision' ? e.texto : `${e.tipo === 'proyecto_terminado' ? 'Proyecto terminado' : `Etapa terminada: ${e.etapa}`}${e.texto ? `. ${e.texto}` : ''}`;
    if (t) t.pasos.push({ t: e.fecha, bot: e.bot, texto, decision: e.tipo === 'decision', dura: null });
    else if (e.tipo !== 'decision') tareas.push({ destinoId: e.destinoId, desde: e.fecha, hasta: e.fecha, conInicio: false, texto, bot: e.bot, pasos: [] });
  }
  for (const t of tareas) {
    t.pasos.sort((a, b) => a.t - b.t);
    t.bots = [...new Map([t.bot, ...t.pasos.map((p) => p.bot)].filter(Boolean).map((b) => [clave(b), b])).values()]; // primero el responsable
    t.proyecto = destinos.get(t.destinoId)?.titulo || null;
    t.id = `${t.desde}|${t.destinoId}|${clave(t.bot)}`;
  }
  return {
    tareas: tareas.sort((a, b) => b.hasta - a.hasta), enCurso: enCurso.map((t) => ({ t: t.desde, bot: t.bot, bots: t.bot ? [t.bot] : [] })), sinCierre,
    tramos: tramosDe(trabajos, eventos),
    previas: previas.map((e) => ({ t: e.fecha, bot: e.bot, bots: e.bot ? [e.bot] : [], destinoId: e.destinoId, proyecto: destinos.get(e.destinoId)?.titulo || null, texto: e.etapa || 'Proyecto terminado' })),
  };
}

/** Los trabajos para la línea de tiempo. Si el bot pasó más de 3 horas sin avisar nada, ese hueco es una pausa y no se dibuja. */
function tramosDe(trabajos, eventos) {
  const avisos = new Map();
  for (const e of eventos) if (e.bot) { const k = clave(e.bot); avisos.has(k) ? avisos.get(k).push(e.fecha) : avisos.set(k, [e.fecha]); }
  return trabajos.flatMap((j) => {
    const partes = [[j.desde, j.desde]];
    for (const t of [...(avisos.get(j.k) || []).filter((t) => t > j.desde && t < j.hasta).sort((a, b) => a - b), j.hasta]) t - partes.at(-1)[1] > PAUSA ? partes.push([t, t]) : (partes.at(-1)[1] = t);
    return partes.map(([desde, hasta], i) => ({ k: j.k, desde, hasta, abierto: j.abierto && i === partes.length - 1, inicio: j.conInicio ? j.desde : null, fin: j.abierto ? null : j.hasta, entero: partes.length === 1 && j.conInicio, texto: j.texto, destinoId: j.destinoId }));
  });
}

/** Primer día y último (sin incluir) del periodo que contiene a `ancla`. La semana parte el lunes. */
export function periodo(modo, ancla) {
  const d = new Date(ancla);
  if (modo === 'mes') return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()];
  if (modo === 'semana') { const l = sumarDias(ancla, -((d.getDay() + 6) % 7)); return [l, sumarDias(l, 7)]; }
  return [diaDe(ancla), sumarDias(ancla, 1)];
}
export function mover(modo, ancla, n) {
  const [a] = periodo(modo, ancla), d = new Date(a);
  return modo === 'mes' ? new Date(d.getFullYear(), d.getMonth() + n, 1).getTime() : sumarDias(a, modo === 'semana' ? 7 * n : n);
}
