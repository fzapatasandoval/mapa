import test from 'node:test';
import assert from 'node:assert/strict';
import { leerFiguras } from '../figuras.js';
import { clave } from '../logica.js';

test('asigna dibujos sin importar mayúsculas y descarta lo que no existe', () => {
  const f = leerFiguras('{"Bot Uno":["flor","verde"],"Dos":["dragon","verde"],"Tres":["flor","__proto__"],"Cuatro":null}', clave);
  assert.deepEqual([...f.keys()], ['adan', 'bot uno']);
});
test('un archivo malo no rompe nada', () => { for (const t of ['', '{', 'null', '[]', '3']) assert.equal(leerFiguras(t, clave).size, 1); });
