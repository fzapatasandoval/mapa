// Dibujos de los bots. Qué dibujo usa cada uno se lee de figuras.json, en el repositorio privado.
const FONDO = '#F5F7FA';
const COLORES = { azul: '#4184F4', cafe: '#996E42', rosado: '#E54896', naranjo: '#EC7332', rojo: '#E74347', verde: '#59BE77', negro: '#000000', ambar: '#E8983A', gris: '#959595' };
const circulos = (...l) => l.map(([cx, cy, r]) => ['circle', { cx, cy, r }]);
const NUBE = circulos([385, 278, 205], [512, 220, 148], [605, 325, 152], [320, 426, 147], [460, 440, 132]);
const OJOS_NUBE = [['M460 218L498 292', 58], ['M582 186L617 260', 58]];
const FORMAS = {
  cuadrado: { caja: '18 26 350 330', cuerpo: [['path', { d: 'M208 36C256 36 280 72 304 118C330 168 356 200 356 236C354 270 322 300 284 318C250 334 205 346 170 346C122 346 96 306 74 262C48 212 28 180 28 148C30 114 62 84 98 66C134 48 175 36 208 36Z' }]], ojos: [['M169 176L194 220', 27], ['M238 157L263 200', 27]] },
  triangulo: { caja: '60 45 350 355', cuerpo: [['path', { d: 'M150 55C190 55 225 90 270 118C330 152 398 188 398 230C396 276 330 316 268 345C220 366 170 390 120 390C86 390 72 360 72 325C74 270 84 190 92 130C98 84 112 55 150 55Z' }]], ojos: [['M207 155L246 181', 25], ['M268 131L314 165', 14]] },
  circulo: { caja: '31 30 322 322', cuerpo: circulos([192, 191, 151]), ojos: [['M190 120L222 165', 31], ['M256 84Q284 102 297 137', 17]] },
  flor: { caja: '20 24 345 334', cuerpo: circulos([156, 98, 64], [248, 122, 63], [284, 208, 70], [228, 282, 67], [134, 262, 62], [100, 172, 70], [190, 190, 95]), ojos: [['M188 170L209 208', 28], ['M244 155L265 193', 28]] },
  hexagono: { caja: '22 26 340 330', cuerpo: [['path', { d: 'M150 67L268 98L320 211L232 316L118 284L63 171Z', 'stroke-width': 60, 'stroke-linejoin': 'round' }]], ojos: [['M168 170L194 218', 31], ['M252 147L278 195', 31]] },
  ovalo: { caja: '36 34 334 316', cuerpo: [['ellipse', { cx: 203, cy: 192, rx: 160, ry: 137, transform: 'rotate(-30 203 192)' }]], ojos: [['M221 131L244 176', 30], ['M288 105L313 164', 18]] },
  pastilla: { caja: '24 34 356 314', cuerpo: [['path', { d: 'M153 202L250 180', 'stroke-width': 236, 'stroke-linecap': 'round' }]], ojos: [['M192 133L216 181', 27], ['M277 109L303 158', 27]] },
  nube: { caja: '165 47 600 550', cuerpo: NUBE, ojos: OJOS_NUBE },
  coordinador: { caja: '165 62 600 560', cuerpo: NUBE, ojos: OJOS_NUBE, estrella: true },
};

/** Lee {"Nombre del bot": ["forma", "color"]}. Lo que no se entiende se ignora y ese bot usa su inicial. */
export function leerFiguras(texto, clave) {
  const r = new Map([['adan', ['coordinador', 'azul']]]);
  let datos;
  try { datos = JSON.parse(texto); } catch { return r; }
  if (!datos || typeof datos !== 'object') return r;
  for (const [bot, v] of Object.entries(datos)) {
    if (Array.isArray(v) && Object.hasOwn(FORMAS, v[0]) && Object.hasOwn(COLORES, v[1])) r.set(clave(bot), [v[0], v[1]]);
  }
  return r;
}

/** Bots que se muestran siempre, en el orden del archivo, y los marcados como "oculto". */
export function leerElenco(texto, clave) {
  const visibles = [], ocultos = new Set();
  let datos;
  try { datos = JSON.parse(texto); } catch { return { visibles, ocultos }; }
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return { visibles, ocultos };
  for (const [bot, v] of Object.entries(datos)) v === 'oculto' ? ocultos.add(clave(bot)) : visibles.push(bot.trim());
  return { visibles, ocultos };
}

export function dibujarFigura([forma, color], svg) {
  const f = FORMAS[forma], c = COLORES[color], s = svg('svg', { viewBox: f.caja, 'aria-hidden': 'true', class: `f-${color}` });
  for (const [t, a] of f.cuerpo) s.append(svg(t, { fill: c, stroke: a['stroke-width'] ? c : 'none', ...a }));
  for (const [d, w] of f.ojos) s.append(svg('path', { d, fill: 'none', stroke: FONDO, 'stroke-width': w, 'stroke-linecap': 'round' }));
  if (f.estrella) {
    s.append(svg('circle', { cx: 660, cy: 540, r: 107, fill: FONDO }), svg('circle', { cx: 660, cy: 540, r: 81, fill: '#E8983A' }),
      svg('path', { d: 'M660 504l11.8 23.8 26.3 3.8-19 18.5 4.5 26.2L660 564l-23.6 12.3 4.5-26.2-19-18.5 26.3-3.8z', fill: '#fff', stroke: '#fff', 'stroke-width': 6, 'stroke-linejoin': 'round' }));
  }
  return s;
}
