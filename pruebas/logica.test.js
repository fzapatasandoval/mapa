import test from 'node:test';
import assert from 'node:assert/strict';
import { leerEventos, construirMapa, evaluar, conexiones, resumirEtapas } from '../logica.js';
import { eventosEjemplo } from '../ejemplo.js';

const T0 = Date.parse('2026-12-29T12:00:00-03:00'), DIA = 86400000;
const ev = (tipo, o = {}) => JSON.stringify({ fecha: '2026-12-29T12:00:00-03:00', bot: 'Uno', tipo, destinoId: 'p', titulo: 'P', etapa: null, texto: 't', ...o });
const armar = (...l) => construirMapa(leerEventos(l.join('\n')).eventos);

test('lee la línea real de la prueba', () => {
  const m = armar('{"id":"ev-0001","fecha":"2026-12-29T21:24:35-03:00","bot":"Bot base de datos","tipo":"idea_nueva","destinoId":"idea-prueba-del-mapa","titulo":"Prueba del mapa","etapa":null,"texto":"Prueba del mapa"}');
  assert.equal(m.destinos.get('idea-prueba-del-mapa').clase, 'idea');
});
test('una línea mala no bota las demás y se informa', () => {
  const r = leerEventos(['{roto', ev('idea_nueva'), ev('otro'), ev('decision', { fecha: 'x' }), 'null', ev('etapa_nueva'), ''].join('\n'));
  assert.equal(r.eventos.length, 1);
  assert.deepEqual(r.problemas.map((p) => p.linea), [1, 3, 4, 5, 6]);
});
test('línea repetida se cuenta una vez', () => assert.equal(leerEventos(ev('idea_nueva') + '\n' + ev('idea_nueva')).eventos.length, 1));
test('idea pasa a proyecto y conserva texto, ramas e historial', () => {
  const d = armar(ev('idea_nueva', { texto: 'original' }), ev('etapa_nueva', { etapa: 'Rama' }), ev('proyecto_nuevo', { bot: 'Dos' })).destinos.get('p');
  assert.deepEqual([d.clase, d.textoOriginal, d.etapas.length, d.historial.length, d.bot], ['proyecto', 'original', 1, 3, 'Dos']);
});
test('aprobación: aparece y se cierra solo con decisión de esa etapa', () => {
  const base = [ev('proyecto_nuevo'), ev('espera_aprobacion', { etapa: 'Diseño' })];
  assert.equal(evaluar(armar(...base), T0).aprobar.length, 1);
  assert.equal(evaluar(armar(...base, ev('decision', { texto: 'otra cosa' })), T0).aprobar.length, 1);
  assert.equal(evaluar(armar(...base, ev('decision', { etapa: 'diseno' })), T0).aprobar.length, 0);
});
test('estancado con más de 5 días, no con 5; pausado no alerta; el trabajo no reinicia', () => {
  const m = armar(ev('proyecto_nuevo'), ev('trabajo_empezado', { fecha: '2027-01-03T12:00:00-03:00' }));
  assert.equal(evaluar(m, T0 + 5 * DIA).estancados.length, 0);
  assert.equal(evaluar(m, T0 + 6 * DIA).estancados.length, 1);
  assert.equal(evaluar(m, T0 + 6 * DIA, { diasEstancado: 9 }).estancados.length, 0);
  assert.equal(evaluar(armar(ev('proyecto_nuevo'), ev('proyecto_pausado')), T0 + 9 * DIA).estancados.length, 0);
});
test('seguimiento a los 2 días', () => {
  const m = armar(ev('proyecto_nuevo'), ev('espera_a_alguien', { etapa: 'X' }));
  assert.equal(evaluar(m, T0 + 2 * DIA - 1).seguimiento.length, 0);
  assert.equal(evaluar(m, T0 + 2 * DIA).seguimiento.length, 1);
});
test('brillo: empieza, termina, vence en una hora y puede no tener destino', () => {
  const a = ev('trabajo_empezado', { destinoId: null });
  assert.equal(evaluar(armar(a), T0 + 1000).actividad[0].destinoId, null);
  assert.equal(evaluar(armar(a), T0 + 3600000).actividad.length, 0);
  assert.equal(evaluar(armar(a, ev('trabajo_terminado', { bot: '@uno' })), T0 + 60000).actividad.length, 0);
  assert.equal(evaluar(armar(a, ev('trabajo_terminado')), T0 + 40000).actividad.length, 1, 'uno corto se alcanza a ver');
  assert.equal(evaluar(armar(a, ev('trabajo_terminado', { fecha: '2026-12-29T12:05:00-03:00' })), T0 + 300000).actividad.length, 0, 'uno largo se apaga al terminar');
  assert.equal(armar(a).destinos.size, 0);
});
test('etapas: cadena, paralelas y ciclo ignorado', () => {
  const e = (etapa, dependeDe) => ev('etapa_nueva', { etapa, ...(dependeDe ? { dependeDe } : {}) });
  assert.deepEqual(conexiones(armar(ev('proyecto_nuevo'), e('a'), e('b'), e('c')).destinos.get('p')), [[], [0], [1]]);
  assert.deepEqual(conexiones(armar(ev('proyecto_nuevo'), e('a'), e('b', ['a']), e('c', ['a']), e('d', ['b', 'c'])).destinos.get('p')), [[], [0], [0], [1, 2]]);
  assert.deepEqual(conexiones(armar(ev('proyecto_nuevo'), e('a', ['b']), e('b', ['a'])).destinos.get('p')), [[1], []]);
});
test('rama larga se resume: hechas juntas y pendientes lejanas juntas', () => {
  const l = [ev('proyecto_nuevo')];
  for (let i = 0; i < 10; i++) l.push(ev(i < 4 ? 'etapa_terminada' : i === 4 ? 'etapa_empezada' : 'etapa_nueva', { etapa: 'e' + i }));
  const n = resumirEtapas(armar(...l).destinos.get('p'));
  assert.deepEqual(n.map((x) => [x.nombre, x.nivel]), [['4 etapas', 0], ['e4', 1], ['e5', 2], ['4 etapas más', 3]]);
});
test('resumir nunca pierde etapas ni se cuelga con grafos al azar', () => {
  let s = 7; const az = (n) => (s = (s * 48271) % 2147483647) % n;
  const tipos = ['etapa_nueva', 'etapa_empezada', 'etapa_terminada', 'espera_aprobacion'];
  for (let r = 0; r < 400; r++) {
    const n = 1 + az(9), l = [ev('proyecto_nuevo')];
    for (let i = 0; i < n; i++) l.push(ev(tipos[az(4)], { etapa: 'e' + i, ...(az(2) ? { dependeDe: ['e' + az(n), 'e' + az(n)] } : {}) }));
    const nodos = resumirEtapas(armar(...l).destinos.get('p'));
    assert.deepEqual(nodos.flatMap((x) => x.miembros).sort((a, b) => a - b), [...Array(n).keys()]);
    nodos.forEach((x) => x.deps.forEach((p) => assert.ok(nodos[p].nivel < x.nivel)));
  }
});
test('el ejemplo es válido en todos sus pasos', () => { for (let i = 0; i < 4; i++) assert.equal(leerEventos(eventosEjemplo(i)).problemas.length, 0); });
