import test from 'node:test';
import assert from 'node:assert/strict';
import { leerEventos, construirMapa } from '../logica.js';
import { armarHistorial, periodo, mover, diaDe } from '../historial.js';

const T0 = Date.parse('2026-12-30T12:00:00Z'), MIN = 60000;
const ev = (min, bot, tipo, destinoId = null, o = {}) => JSON.stringify({ fecha: new Date(T0 + min * MIN).toISOString(), bot, tipo, destinoId, titulo: destinoId, etapa: null, texto: `${bot} ${tipo}`, ...o });
const I = 'trabajo_empezado', F = 'trabajo_terminado';
const ver = (l, min = 600) => { const { eventos } = leerEventos(l.join('\n')); return armarHistorial(eventos, construirMapa(eventos).destinos, T0 + min * MIN); };
const corto = (r) => r.tareas.map((t) => [t.bot, t.pasos.map((p) => p.bot)]);

test('mismo proyecto a la vez: una tarea del que partió, con el otro adentro', () => {
  const r = ver([ev(0, 'A', I, 'p'), ev(1, 'B', I, 'p'), ev(2, 'B', F, 'p'), ev(3, 'A', F, 'p')]);
  assert.deepEqual(corto(r), [['A', ['B']]]); assert.equal(r.tareas[0].texto, `A ${F}`); assert.deepEqual(r.tareas[0].bots, ['A', 'B']);
});
test('el ayudante que termina después sigue adentro y la tarea principal no cambia', () => {
  const r = ver([ev(0, 'A', I, 'p'), ev(1, 'B', I, 'p'), ev(3, 'A', F, 'p'), ev(9, 'B', F, 'p')]);
  assert.deepEqual(corto(r), [['A', ['B']]]); assert.equal(r.tareas[0].texto, `A ${F}`); assert.equal(r.tareas[0].hasta, T0 + 9 * MIN);
});
test('pedidoPor junta aunque sea otro proyecto, sin proyecto, o parta poco después; y en cadena', () => {
  const r = ver([ev(0, 'A', I, 'p'), ev(1, 'B', I, null, { pedidoPor: '@a' }), ev(2, 'C', I, 'q', { pedidoPor: 'B' }), ev(3, 'C', F, 'q'), ev(4, 'B', F), ev(5, 'A', F, 'p'), ev(9, 'D', I, 'z', { pedidoPor: 'A' }), ev(10, 'D', F, 'z')]);
  assert.deepEqual(corto(r), [['A', ['C', 'B', 'D']]]);
});
test('una tarea sin proyecto no toma prestado el del ayudante', () => {
  const t = ver([ev(0, 'A', I), ev(1, 'B', I, 'q', { pedidoPor: 'A' }), ev(2, 'B', F, 'q'), ev(3, 'A', F)]).tareas[0];
  assert.deepEqual([t.bot, t.destinoId, t.proyecto, t.bots.length], ['A', null, null, 2]);
});
test('dos tareas distintas no se mezclan', () => {
  assert.equal(ver([ev(0, 'A', I, 'p'), ev(1, 'B', I, 'q'), ev(2, 'B', F, 'q'), ev(3, 'A', F, 'p')]).tareas.length, 2);
  assert.equal(ver([ev(0, 'A', I, 'p'), ev(1, 'A', F, 'p'), ev(5, 'A', I, 'p'), ev(6, 'A', F, 'p')]).tareas.length, 2);
  assert.equal(ver([ev(0, 'A', I, 'p'), ev(1, 'B', I, 'p', { pedidoPor: 'Persona' }), ev(2, 'B', F, 'p'), ev(3, 'A', F, 'p')]).tareas.length, 2);
  assert.equal(ver([ev(0, 'A', I), ev(1, 'B', I), ev(2, 'B', F), ev(3, 'A', F)]).tareas.length, 2);
});
test('encargos cruzados no se cuelgan ni pierden trabajos', () => {
  const r = ver([ev(0, 'A', I, 'p', { pedidoPor: 'B' }), ev(0, 'B', I, 'q', { pedidoPor: 'A' }), ev(2, 'B', F, 'q'), ev(3, 'A', F, 'p')]);
  assert.equal(r.tareas.length, 1); assert.equal(r.tareas[0].pasos.length, 1);
});
test('mientras la principal sigue abierta no sale; si nunca cierra, el ayudante no se pierde', () => {
  const l = [ev(0, 'A', I, 'p'), ev(1, 'B', I, 'p'), ev(2, 'B', F, 'p')];
  let r = ver(l, 5); assert.deepEqual([r.tareas.length, r.enCurso.length, r.sinCierre.length], [0, 1, 0]);
  r = ver(l, 90); assert.deepEqual([corto(r), r.enCurso.length, r.sinCierre.length], [[['B', []]], 0, 1]);
});
test('etapas y decisiones: adentro si ocurren durante la tarea; la etapa suelta es tarea y la decisión suelta no', () => {
  const r = ver([ev(0, 'A', I, 'p'), ev(1, 'A', 'etapa_terminada', 'p', { etapa: 'E' }), ev(2, 'A', 'decision', 'p'), ev(3, 'A', F, 'p'), ev(60, 'A', 'etapa_terminada', 'p', { etapa: 'G' }), ev(99, 'A', 'decision', 'p')]);
  assert.equal(r.tareas.length, 2); assert.equal(r.tareas[1].pasos.length, 2); assert.match(r.tareas[0].texto, /^Etapa terminada: G/);
});
test('la carga inicial va aparte', () => {
  const r = ver([...Array(6).keys()].map((i) => ev(0, 'A', 'etapa_terminada', 'p', { etapa: `e${i}` })));
  assert.deepEqual([r.tareas.length, r.previas.length], [0, 6]);
});
test('término sin inicio cuenta, sin inventar duración', () => { const r = ver([ev(5, 'A', F, 'p')]); assert.deepEqual([r.tareas.length, r.tareas[0].conInicio], [1, false]); });
test('periodos: semana de lunes a domingo, meses y cambio de hora de Chile', () => {
  const d = (a, m, x) => new Date(a, m, x).getTime();
  assert.deepEqual(periodo('semana', d(2026, 11, 30)), [d(2026, 11, 28), d(2027, 0, 4)]); assert.equal(periodo('semana', d(2027, 0, 3))[0], d(2026, 11, 28));
  assert.deepEqual(periodo('mes', d(2026, 11, 30)), [d(2026, 11, 1), d(2027, 0, 1)]); assert.equal(mover('mes', d(2026, 2, 31), -1), d(2026, 1, 1));
  for (let x = d(2026, 0, 1), n = 0; n < 730; n++) { const y = mover('dia', x, 1); assert.equal(new Date(y).getDate(), new Date(x + 36 * 3600000).getDate()); assert.equal(diaDe(y), y); assert.equal(mover('dia', y, -1), x); x = y; }
});
test('ningún trabajo terminado se pierde ni se repite, y aguanta un archivo grande', () => {
  let s = 11; const az = (n) => (s = (s * 48271) % 2147483647) % n; const l = [], ab = []; let cierres = 0;
  for (let m = 0; m < 30000; m++) { const b = 'B' + az(12), d = [null, 'p' + az(20)][az(4) ? 1 : 0]; if (az(2) || !ab.length) { l.push(ev(m / 4, b, I, d, az(3) ? {} : { pedidoPor: 'B' + az(12) })); ab.push([b, d]); } else { const [x, y] = ab.splice(az(ab.length), 1)[0]; l.push(ev(m / 4, x, F, y, { texto: `c${m}` })); cierres++; } }
  const t = Date.now(), r = ver(l, 30000); const textos = r.tareas.flatMap((x) => [x.texto, ...x.pasos.map((p) => p.texto)]);
  assert.equal(textos.length, cierres); assert.equal(new Set(textos).size, cierres); assert.ok(Date.now() - t < 6000, `tardó ${Date.now() - t} ms`);
});
