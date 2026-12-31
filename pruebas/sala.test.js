import test from 'node:test';
import assert from 'node:assert/strict';
import { leerEventos, construirMapa } from '../logica.js';
import { armarHistorial } from '../historial.js';
import { reparto, cronometro, libreDesde, escalaDia, nombreCorto } from '../piezas.js';

const MIN = 60000, AHORA = new Date(2026, 11, 31, 10, 41, 32).getTime(), DIA = new Date(2026, 11, 31).getTime(), FIN = new Date(2027, 0, 1).getTime();

test('"pendiente" como proyecto es trabajo sin proyecto', () => {
  const l = (tipo, destinoId) => JSON.stringify({ fecha: new Date(AHORA).toISOString(), bot: 'Uno', tipo, destinoId, texto: 't' });
  const r = leerEventos([l('trabajo_empezado', 'Pendiente'), l('trabajo_terminado', null)].join('\n'));
  assert.deepEqual([r.problemas.length, r.eventos[0].destinoId], [0, null]);
  const m = construirMapa(r.eventos);
  assert.equal(m.destinos.size, 0); assert.ok(m.actividad[0].fin);
});
test('los cuadros siempre alcanzan para todos los bots, sin filas de más', () => {
  for (const [w, h, chico] of [[948, 702], [690, 520], [1400, 900], [362, 560, true], [292, 410, true], [780, 200, true]]) for (let n = 1; n <= 60; n++) {
    const { c, f } = reparto(n, w, h, chico);
    assert.ok(c * f >= n && c * (f - 1) < n, `${n} en ${w}x${h}: ${c}x${f}`);
  }
  assert.deepEqual(reparto(11, 948, 702), { c: 3, f: 4 });
});
test('cronómetro y tiempo libre', () => {
  assert.deepEqual([cronometro(252000), cronometro(3872000), cronometro(-5)], ['04:12', '1:04:32', '00:00']);
  assert.deepEqual([0, .5, 19, 125, 60 * 20].map((m) => libreDesde(m && AHORA - m * MIN, AHORA)), ['Libre', 'Libre, recién', 'Libre, hace 19 min', 'Libre, hace 2 h', 'Libre, desde ayer']);
  assert.equal(nombreCorto('Uno · Apellido'), 'Uno');
});
test('línea de tiempo: hoy termina ahora; otro día no se sale de sus 24 horas', () => {
  const t = (a, b) => ({ desde: a, hasta: b });
  const hoy = escalaDia([t(AHORA - 90 * MIN, AHORA)], DIA, FIN, AHORA);
  assert.equal(hoy.b, AHORA); assert.ok(hoy.a <= AHORA - 90 * MIN && hoy.marcas.length <= 8);
  for (const l of [[], [t(DIA - 30 * MIN, DIA + 5 * MIN)], [t(FIN - 5 * MIN, FIN + 30 * MIN)], [t(DIA + MIN, FIN - MIN)]]) for (const ahora of [FIN + MIN, DIA + 3 * MIN]) {
    const e = escalaDia(l, DIA, FIN, ahora);
    assert.ok(e.a >= DIA && e.b <= FIN && e.b > e.a && e.marcas.length <= 8, JSON.stringify(e));
  }
});
test('el historial entrega cada tramo de trabajo con su bot', () => {
  const l = (m, bot, tipo) => ({ fecha: AHORA - m * MIN, bot, tipo, destinoId: null, texto: 't' });
  const h = armarHistorial([l(20, 'Uno', 'trabajo_empezado'), l(15, 'Uno', 'trabajo_terminado'), l(3, 'Dos', 'trabajo_empezado')], new Map(), AHORA);
  assert.deepEqual(h.tramos.map((t) => [t.k, (t.hasta - t.desde) / MIN, t.abierto, t.texto]), [['uno', 5, false, 't'], ['dos', 3, true, 't']]);
});
test('una pausa larga no se dibuja como trabajo seguido', () => {
  const l = (m, tipo) => ({ fecha: AHORA - m * MIN, bot: 'Uno', tipo, destinoId: 'p', texto: 't' });
  const de = (...e) => armarHistorial(e, new Map(), AHORA).tramos.map((t) => [(AHORA - t.desde) / MIN, (AHORA - t.hasta) / MIN, t.entero, (t.fin - t.inicio) / MIN]);
  assert.deepEqual(de(l(1400, 'trabajo_empezado'), l(1380, 'etapa_nueva'), l(60, 'trabajo_terminado')), [[1400, 1380, false, 1340], [60, 60, false, 1340]]);
  assert.deepEqual(de(l(200, 'trabajo_empezado'), l(60, 'trabajo_terminado')), [[200, 60, true, 140]]);
});
