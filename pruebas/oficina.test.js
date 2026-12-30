import test from 'node:test';
import assert from 'node:assert/strict';
import { leerEventos, construirMapa, evaluar } from '../logica.js';
import { leerOficina, estadoOficina, repartirSalas } from '../oficina/estado.js';
import { Plano } from '../oficina/camino.js';
import { oficinaEjemplo, avisosEjemplo } from '../oficina/ejemplo.js';

const T0 = Date.parse('2026-12-30T12:00:00Z');
const cfg = leerOficina('{"nombre":"X","pisos":[{"nombre":"Uno","bots":["Ana","Beto"]},{"bots":["Caro","ana"]}]}');
const ev = (bot, tipo, destinoId, o = {}) => JSON.stringify({ fecha: '2026-12-30T12:00:00Z', bot, tipo, destinoId, titulo: destinoId, etapa: null, texto: '', ...o });
const ver = (l, t = T0) => { const m = construirMapa(leerEventos(l.join('\n')).eventos); return estadoOficina(cfg, m, evaluar(m, t)); };
const de = (r, n) => r.bots.find((b) => b.nombre === n);

test('oficina.json: tres pisos, sin bots repetidos, y errores claros', () => {
  assert.deepEqual(cfg.pisos.map((p) => [p.nombre, p.bots]), [['Uno', ['Ana', 'Beto']], ['Piso 2', ['Caro']], ['Piso 3', []]]);
  assert.throws(() => leerOficina('{')); assert.throws(() => leerOficina('{}'));
});
test('estados: trabajando, por aprobar, libre y sin avisos', () => {
  const r = ver([ev('Ana', 'proyecto_nuevo', 'p'), ev('Ana', 'espera_aprobacion', 'p'), ev('Beto', 'proyecto_nuevo', 'q')]);
  assert.deepEqual(['Ana', 'Beto', 'Caro'].map((n) => de(r, n).estado), ['aprobar', 'libre', 'libre']);
  assert.equal(de(r, 'Caro').texto, 'Sin avisos todavía');
  assert.equal(de(ver([ev('Ana', 'proyecto_nuevo', 'p'), ev('Ana', 'espera_aprobacion', 'p'), ev('Ana', 'trabajo_empezado', 'p')]), 'Ana').estado, 'trabajando');
});
test('avisar un trabajo sin proyecto también cuenta como aviso', () => {
  const b = de(ver([ev('Caro', 'trabajo_empezado', null), ev('Caro', 'trabajo_terminado', null)], T0 + 90000), 'Caro');
  assert.deepEqual([b.estado, b.texto], ['libre', 'Libre']);
});
test('reunión: ayudar a otro lo junta con el dueño; trabajar solo no es reunión', () => {
  const base = [ev('Ana', 'proyecto_nuevo', 'p')];
  assert.equal(ver([...base, ev('Ana', 'trabajo_empezado', 'p')]).reuniones.length, 0);
  const r = ver([...base, ev('Caro', 'trabajo_empezado', 'p')]);
  assert.deepEqual(r.reuniones[0].bots.sort(), ['ana', 'caro']); assert.equal(de(r, 'Ana').estado, 'libre');
  assert.equal(ver([...base, ev('Caro', 'trabajo_empezado', 'p'), ev('Caro', 'trabajo_terminado', 'p')], T0 + 60000).reuniones.length, 0);
  assert.equal(ver([...base, ev('Caro', 'trabajo_empezado', 'p')], T0 + 3600000).reuniones.length, 0);
});
test('un bot puede estar en dos reuniones a la vez y cerrar solo una', () => {
  const l = [ev('Ana', 'proyecto_nuevo', 'p'), ev('Beto', 'proyecto_nuevo', 'q'), ev('Caro', 'trabajo_empezado', 'p'), ev('Caro', 'trabajo_empezado', 'q')];
  assert.equal(ver(l).reuniones.length, 2);
  assert.deepEqual(ver([...l, ev('Caro', 'trabajo_terminado', 'p')], T0 + 60000).reuniones.map((x) => x.id), ['q']);
});
test('salas: prefiere su piso, no se cambia de sala y sobran reuniones si no caben', () => {
  const r = (id, piso) => ({ id, piso });
  const a = repartirSalas([r('a', 1), r('b', 1)]);
  assert.deepEqual([a.get('a'), a.get('b')], [1, 0]);
  assert.equal(repartirSalas([r('b', 1)], a).get('b'), 0);
  assert.equal(repartirSalas([r('a', 0), r('b', 0), r('c', 0), r('d', 0)]).size, 3);
});
test('caminos: rodea muebles y avisa si no hay paso', () => {
  const p = new Plano(12, 10); p.ocupar(0, 0, 1, 6);
  const c = p.ruta([-3, 0], [3, 0]);
  assert.ok(c.length > 2); for (let i = 1; i < c.length; i++) assert.ok(p.despejado(c[i - 1], c[i]));
  p.ocupar(0, 0, 1, 10); assert.equal(p.ruta([-3, 0], [3, 0]), null);
  for (let i = 0; i < 50; i++) assert.ok(p.alAzar([-3, 0])[0] < 0);
});
test('el ejemplo es válido', () => { leerOficina(oficinaEjemplo); for (let i = 0; i < 3; i++) assert.equal(leerEventos(avisosEjemplo(i)).problemas.length, 0); });
