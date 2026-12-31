import test from 'node:test';
import assert from 'node:assert/strict';
import { leerFiguras, leerElenco } from '../figuras.js';
import { clave } from '../logica.js';

test('asigna dibujos sin importar mayúsculas y descarta lo que no existe', () => {
  const f = leerFiguras('{"Bot Uno":["flor","verde"],"Dos":["dragon","verde"],"Tres":["flor","__proto__"],"Cuatro":null}', clave);
  assert.deepEqual([...f.keys()], ['adan', 'bot uno']);
});
test('un archivo malo no rompe nada', () => { for (const t of ['', '{', 'null', '[]', '3']) assert.equal(leerFiguras(t, clave).size, 1); });
test('elenco: orden del archivo, ocultos aparte, y sin caerse con basura', () => {
  const e = leerElenco('{"B":["flor","verde"],"A":["x"],"Zeta Úno":"oculto"}', clave);
  assert.deepEqual([e.visibles, [...e.ocultos]], [['B', 'A'], ['zeta uno']]);
  for (const x of ['', '{', 'null', '[1]', '3']) assert.equal(leerElenco(x, clave).visibles.length, 0);
});
