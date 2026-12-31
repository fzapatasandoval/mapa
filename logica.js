// Convierte el registro de avisos (eventos.jsonl) en el mapa. Sin pantalla ni red: se prueba solo.
const DIA = 86400000;
export const MINUTOS_BRILLO = 60;
// Un trabajo muy corto sigue a la vista este tiempo desde que empezó; si no, nadie alcanza a verlo.
const BRILLO_MINIMO = 60000;

const TIPOS = new Set(['idea_nueva', 'proyecto_nuevo', 'etapa_nueva', 'etapa_empezada', 'etapa_terminada',
  'decision', 'espera_aprobacion', 'espera_a_alguien', 'trabajo_empezado', 'trabajo_terminado',
  'idea_aparcada', 'idea_descartada', 'proyecto_pausado', 'proyecto_terminado']);

const esTexto = (v) => typeof v === 'string' && v.trim() !== '';
/** Compara nombres sin importar mayúsculas, tildes, @ ni espacios. */
export const clave = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/^\s*@/, '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Lee el archivo línea por línea. Una línea mala no detiene a las demás. */
export function leerEventos(contenido) {
  const eventos = [], problemas = [], vistas = new Set();
  contenido.replace(/^\ufeff/, '').split(/\r?\n/).forEach((linea, i) => {
    const l = linea.trim();
    if (!l || vistas.has(l)) return;
    vistas.add(l);
    const mal = (motivo) => problemas.push({ linea: i + 1, motivo });
    let e;
    try { e = JSON.parse(l); } catch { return mal('no se pudo leer'); }
    if (!e || typeof e !== 'object' || Array.isArray(e)) return mal('no se pudo leer');
    if (!TIPOS.has(e.tipo)) return mal(`tipo desconocido: ${String(e.tipo).slice(0, 40)}`);
    const fecha = Date.parse(e.fecha);
    if (Number.isNaN(fecha)) return mal('fecha no válida');
    // Algunos bots escriben "pendiente" cuando el trabajo no tiene proyecto.
    const destinoId = esTexto(e.destinoId) && clave(e.destinoId) !== 'pendiente' ? e.destinoId.trim() : null;
    if (!destinoId && !e.tipo.startsWith('trabajo_')) return mal('falta destinoId');
    if (e.tipo.startsWith('etapa_') && !esTexto(e.etapa)) return mal('falta el nombre de la etapa');
    const bot = esTexto(e.bot) && clave(e.bot) !== 'pendiente' ? e.bot.trim().replace(/^@/, '') : null;
    eventos.push({
      fecha, tipo: e.tipo, bot,
      destinoId,
      titulo: esTexto(e.titulo) ? e.titulo.trim() : null,
      etapa: esTexto(e.etapa) ? e.etapa.trim() : null,
      texto: esTexto(e.texto) ? e.texto.trim() : '',
      pedidoPor: esTexto(e.pedidoPor) ? e.pedidoPor.trim().replace(/^@/, '') : null,
      dependeDe: Array.isArray(e.dependeDe) ? e.dependeDe.filter(esTexto).map((d) => d.trim()) : null,
    });
  });
  return { eventos, problemas };
}

function crearDestino(e, clase) {
  return {
    id: e.destinoId, clase, titulo: e.titulo || e.destinoId, bot: e.bot, colaboradores: [], situacion: 'activo',
    textoOriginal: clase === 'idea' ? e.texto : '', dependeDe: [], etapas: [], espera: null,
    ultimaDecision: null, ultimoAvance: e.fecha, historial: [],
  };
}

/** Aplica los avisos en el orden del archivo. */
export function construirMapa(eventos) {
  const destinos = new Map(), bots = new Map(), actividad = new Map(), paralelas = new Map(), ultimoPorBot = new Map();
  let ultimoAviso = null;
  for (const e of eventos) {
    ultimoAviso = Math.max(ultimoAviso ?? e.fecha, e.fecha);
    const cb = e.bot ? clave(e.bot) : null;
    if (cb && !bots.has(cb)) bots.set(cb, e.bot);
    if (cb) ultimoPorBot.set(cb, Math.max(ultimoPorBot.get(cb) ?? 0, e.fecha));

    // Todo lo que cada bot tiene abierto a la vez (la oficina lo muestra con fantasmas).
    const par = `${cb}|${e.destinoId}`;
    if (e.tipo === 'trabajo_empezado' && cb) paralelas.set(par, { bot: cb, destinoId: e.destinoId, etapa: e.etapa, inicio: e.fecha, fecha: e.fecha, fin: null, texto: e.texto });
    else if (e.tipo === 'trabajo_terminado' && cb) { for (const a of paralelas.values()) if (!a.fin && a.bot === cb && (!e.destinoId || !a.destinoId || a.destinoId === e.destinoId)) a.fin = e.fecha; }
    else if (cb && paralelas.has(par)) paralelas.get(par).fecha = e.fecha;

    if (e.tipo === 'trabajo_empezado' && cb) {
      actividad.set(cb, { bot: cb, destinoId: e.destinoId, etapa: e.etapa, inicio: e.fecha, fecha: e.fecha, fin: null, texto: e.texto });
    } else if (e.tipo === 'trabajo_terminado' && cb) {
      const a = actividad.get(cb);
      if (a && !a.fin && (!e.destinoId || !a.destinoId || a.destinoId === e.destinoId)) a.fin = e.fecha;
    } else if (cb && actividad.get(cb)?.destinoId === e.destinoId) {
      actividad.get(cb).fecha = e.fecha;
    }
    if (!e.destinoId) continue;

    let d = destinos.get(e.destinoId);
    if (!d) {
      if (e.tipo.startsWith('trabajo_')) continue; // la actividad no crea ramas
      d = crearDestino(e, e.tipo.startsWith('idea_') ? 'idea' : 'proyecto');
      destinos.set(d.id, d);
    }
    d.historial.push(e);
    if (cb && d.bot && clave(d.bot) !== cb && !d.colaboradores.some((c) => clave(c) === cb)) d.colaboradores.push(e.bot);
    if (e.tipo.startsWith('trabajo_')) continue;
    d.ultimoAvance = Math.max(d.ultimoAvance, e.fecha);

    let etapa = null;
    if (e.etapa) {
      etapa = d.etapas.find((x) => clave(x.nombre) === clave(e.etapa));
      if (!etapa) {
        etapa = { nombre: e.etapa, estado: 'pendiente', dependeDe: null, espera: null };
        d.etapas.push(etapa);
      }
      if (e.dependeDe) etapa.dependeDe = e.dependeDe;
    }
    const espera = { desde: e.fecha, texto: e.texto, etapa: etapa?.nombre ?? null };
    switch (e.tipo) {
      case 'idea_nueva':
        if (d.clase === 'idea') {
          d.situacion = 'activo';
          if (e.titulo) d.titulo = e.titulo;
          if (!d.textoOriginal) d.textoOriginal = e.texto;
        }
        break;
      case 'proyecto_nuevo':
        d.clase = 'proyecto'; d.situacion = 'activo';
        if (e.titulo) d.titulo = e.titulo;
        if (e.bot) { d.bot = e.bot; d.colaboradores = d.colaboradores.filter((c) => clave(c) !== cb); }
        if (e.dependeDe) d.dependeDe = e.dependeDe.filter((x) => x !== d.id);
        break;
      case 'etapa_empezada': etapa.estado = 'en_curso'; etapa.espera = null; break;
      case 'etapa_terminada': etapa.estado = 'hecha'; etapa.espera = null; break;
      case 'espera_aprobacion':
      case 'espera_a_alguien': {
        const estado = e.tipo === 'espera_aprobacion' ? 'esperando_aprobacion' : 'esperando';
        if (etapa) { etapa.estado = estado; etapa.espera = espera; } else d.espera = { ...espera, estado };
        break;
      }
      case 'decision':
        d.ultimaDecision = e;
        if (!etapa) d.espera = null;
        else if (etapa.espera) { etapa.estado = 'en_curso'; etapa.espera = null; }
        break;
      case 'idea_aparcada': d.situacion = 'aparcada'; break;
      case 'idea_descartada': d.situacion = 'descartada'; break;
      case 'proyecto_pausado': d.situacion = 'pausado'; break;
      case 'proyecto_terminado': d.situacion = 'terminado'; break;
    }
    if (/^(etapa_|decision|espera_)/.test(e.tipo) && ['pausado', 'aparcada'].includes(d.situacion)) d.situacion = 'activo';
  }
  return { destinos, bots, actividad: [...actividad.values()], paralelas: [...paralelas.values()], ultimoPorBot, ultimoAviso };
}

/** Lo que depende de la hora: días, estancados, seguimientos y brillo. */
export function evaluar(mapa, ahora, { diasEstancado = 5, diasSeguimiento = 2 } = {}) {
  const porId = new Map(), aprobar = [], estancados = [], seguimiento = [];
  for (const d of mapa.destinos.values()) {
    const hechas = d.etapas.filter((x) => x.estado === 'hecha').length;
    const completo = d.etapas.length > 0 && hechas === d.etapas.length;
    const vigente = d.situacion === 'activo';
    const dias = Math.max(0, Math.floor((ahora - d.ultimoAvance) / DIA));
    const esperas = [...(d.espera ? [d.espera] : []),
      ...d.etapas.filter((x) => x.espera).map((x) => ({ ...x.espera, estado: x.estado }))]
      .map((w) => ({ ...w, dias: Math.max(0, Math.floor((ahora - w.desde) / DIA)) }));
    const proyecto = d.clase === 'proyecto';
    const v = {
      hechas, completo, dias, esperas,
      estancado: proyecto && vigente && !completo && dias > diasEstancado,
      siguiente: proyecto ? siguientePaso(d, esperas, completo) : '',
    };
    porId.set(d.id, v);
    if (!vigente) continue;
    for (const w of esperas) {
      if (w.estado === 'esperando_aprobacion') aprobar.push({ d, w });
      else if (w.dias >= diasSeguimiento) seguimiento.push({ d, w });
    }
    if (v.estancado) estancados.push({ d, w: null });
  }
  const vigente = (a) => ahora < (a.fin ? Math.max(a.fin, a.inicio + BRILLO_MINIMO) : a.fecha + MINUTOS_BRILLO * 60000);
  return { porId, aprobar, estancados, seguimiento, actividad: mapa.actividad.filter(vigente), paralelas: mapa.paralelas.filter(vigente) };
}

function siguientePaso(d, esperas, completo) {
  const ap = esperas.find((w) => w.estado === 'esperando_aprobacion');
  if (ap) return `Aprobar: ${ap.etapa || ap.texto || 'pendiente'}`;
  const e = d.etapas.find((x) => x.estado === 'en_curso') || d.etapas.find((x) => x.estado === 'pendiente');
  if (e) return e.nombre;
  if (esperas.length) return `Esperar: ${esperas[0].etapa || esperas[0].texto || 'respuesta'}`;
  return completo ? 'Todo hecho' : 'Pendiente de definir';
}

/** Conexiones entre etapas. Sin dependeDe: cadena en proyectos, ramas sueltas en ideas. Ignora ciclos. */
export function conexiones(d) {
  const idx = new Map(d.etapas.map((x, i) => [clave(x.nombre), i]));
  const deps = d.etapas.map(() => /** @type {number[]} */ ([]));
  const alcanza = (desde, meta) => desde === meta || deps[desde].some((p) => alcanza(p, meta));
  d.etapas.forEach((x, i) => {
    const pedidas = x.dependeDe
      ? x.dependeDe.map((n) => idx.get(clave(n))).filter((n) => n !== undefined)
      : (d.clase === 'proyecto' && i > 0 ? [i - 1] : []);
    for (const p of new Set(pedidas)) if (!alcanza(p, i)) deps[i].push(p);
  });
  return deps;
}

/** Junta lo ya hecho y lo lejano para que cada rama quepa en una mirada. */
export function resumirEtapas(d) {
  const deps = conexiones(d), n = d.etapas.length;
  const hijos = d.etapas.map((_, i) => d.etapas.map((_, j) => j).filter((j) => deps[j].includes(i)));
  const est = (i) => d.etapas[i].estado;
  const cerrar = (grupo, vecinos) => {
    for (let cambio = true; cambio;) {
      cambio = false;
      for (const i of [...grupo]) if (vecinos[i].some((v) => !grupo.has(v))) { grupo.delete(i); cambio = true; }
    }
    return grupo;
  };
  const todas = [...Array(n).keys()];
  const hechas = cerrar(new Set(todas.filter((i) => est(i) === 'hecha')), deps);
  const lejanas = cerrar(new Set(todas.filter((i) => est(i) === 'pendiente' && deps[i].length
    && deps[i].every((p) => est(p) === 'pendiente'))), hijos);
  const nodos = [], de = new Map();
  const agrupar = (grupo, nombre, estado) => {
    if (grupo.size < 2) return;
    nodos.push({ nombre, estado, miembros: [...grupo], deps: [], nivel: 0 });
    grupo.forEach((i) => de.set(i, nodos.length - 1));
  };
  agrupar(hechas, `${hechas.size} etapas`, 'hecha');
  todas.forEach((i) => {
    if (de.has(i) || (lejanas.size > 1 && lejanas.has(i))) return;
    nodos.push({ nombre: d.etapas[i].nombre, estado: est(i), miembros: [i], deps: [], nivel: 0 });
    de.set(i, nodos.length - 1);
  });
  agrupar(lejanas, `${lejanas.size} etapas más`, 'pendiente');
  nodos.forEach((x, k) => {
    x.deps = [...new Set(x.miembros.flatMap((i) => deps[i].map((p) => de.get(p))))].filter((p) => p !== k);
  });
  const nivel = (k) => nodos[k].deps.reduce((m, p) => Math.max(m, nivel(p) + 1), 0);
  nodos.forEach((x, k) => { x.nivel = nivel(k); });
  return nodos;
}
