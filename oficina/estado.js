// Traduce los avisos a lo que se ve en la oficina. Sin pantalla: se prueba solo.
import { clave } from '../logica.js';

export const PISOS = 3;

/** Lee oficina.json: {"nombre", "jefe", "pisos": [{"nombre", "bots": []}]}, del piso 1 hacia arriba. */
export function leerOficina(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { throw new Error('oficina.json no se pudo leer.'); }
  const esTexto = (v) => typeof v === 'string' && v.trim() !== '';
  if (!d || !Array.isArray(d.pisos) || !d.pisos.length) throw new Error('A oficina.json le faltan los pisos.');
  const vistos = new Set();
  const pisos = Array.from({ length: PISOS }, (_, i) => ({
    nombre: esTexto(d.pisos[i]?.nombre) ? d.pisos[i].nombre.trim() : `Piso ${i + 1}`,
    bots: (Array.isArray(d.pisos[i]?.bots) ? d.pisos[i].bots : []).filter((b) => esTexto(b) && !vistos.has(clave(b)) && vistos.add(clave(b))).map((b) => b.trim()),
  }));
  return { nombre: esTexto(d.nombre) ? d.nombre.trim() : 'Oficina', jefe: esTexto(d.jefe) ? clave(d.jefe) : '', pisos };
}

/**
 * Qué hace cada bot y qué reuniones hay.
 * Hay reunión cuando en un proyecto coinciden dos o más bots, contando al dueño si otro lo está ayudando.
 */
export function estadoOficina(cfg, mapa, v) {
  const bots = new Map();
  cfg.pisos.forEach((p, piso) => p.bots.forEach((nombre, puesto) => bots.set(clave(nombre), { k: clave(nombre), nombre, piso, puesto, estado: 'libre', texto: 'Sin avisos todavía', destinoId: null, ultimo: null })));
  const titulo = (id) => mapa.destinos.get(id)?.titulo || 'un proyecto sin nombre';
  for (const d of mapa.destinos.values()) for (const e of d.historial) {
    const b = e.bot && bots.get(clave(e.bot));
    if (b) b.ultimo = Math.max(b.ultimo ?? 0, e.fecha);
  }
  const porProyecto = new Map();
  for (const a of v.paralelas) {
    const b = bots.get(a.bot);
    if (!b) continue;
    if (b.estado !== 'trabajando' || a.fecha > b.desde) {
      Object.assign(b, { estado: 'trabajando', desde: a.fecha, destinoId: mapa.destinos.has(a.destinoId) ? a.destinoId : null, texto: a.destinoId ? `${titulo(a.destinoId)}${a.etapa ? `: ${a.etapa}` : ''}` : 'Trabajando, sin proyecto indicado' });
    }
    if (mapa.destinos.has(a.destinoId)) porProyecto.set(a.destinoId, (porProyecto.get(a.destinoId) || new Set()).add(a.bot));
  }
  for (const { d, w } of v.aprobar) {
    const b = d.bot && bots.get(clave(d.bot));
    if (!b || b.estado === 'trabajando') continue;
    b.pendientes = (b.pendientes || 0) + 1;
    if (b.estado !== 'aprobar') Object.assign(b, { estado: 'aprobar', destinoId: d.id, texto: `Espera tu aprobación: ${d.titulo}${w.etapa ? `, ${w.etapa}` : ''}` });
  }
  for (const b of bots.values()) if (b.estado === 'libre' && b.ultimo) b.texto = 'Libre';
  const reuniones = [];
  for (const [id, quienes] of porProyecto) {
    const dueno = clave(mapa.destinos.get(id).bot);
    if (bots.has(dueno)) quienes.add(dueno);
    if (quienes.size > 1) reuniones.push({ id, titulo: titulo(id), bots: [...quienes], piso: bots.get(bots.has(dueno) ? dueno : [...quienes][0]).piso });
  }
  return { bots: [...bots.values()], reuniones };
}

/** Una sala por piso. Quien ya tiene sala la conserva; si no, la de su piso y después la que esté libre. */
export function repartirSalas(reuniones, antes = new Map()) {
  const salas = new Map(), libres = new Set(Array.from({ length: PISOS }, (_, i) => i));
  for (const r of reuniones) if (libres.has(antes.get(r.id))) { salas.set(r.id, antes.get(r.id)); libres.delete(antes.get(r.id)); }
  for (const r of reuniones) if (!salas.has(r.id) && libres.size) {
    const s = libres.has(r.piso) ? r.piso : [...libres][0];
    salas.set(r.id, s); libres.delete(s);
  }
  return salas;
}
