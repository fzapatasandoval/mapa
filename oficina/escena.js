// Dibuja el edificio, sus tres pisos y los bots en 3D. No sabe de avisos: solo muestra lo que se le pide.
import * as T from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { Plano } from './camino.js';

export const W = 22, D = 15, H = 3.7;
let G, P = null; // grupo y plano donde se está dibujando
const LETRA = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
const mats = new Map();
const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new T.MeshStandardMaterial({ color: c, roughness: .75, ...o })); return mats.get(k); };
const basico = (c) => { const k = 'b' + c; if (!mats.has(k)) mats.set(k, new T.MeshBasicMaterial({ color: c })); return mats.get(k); };
const vidrio = (op = .2, c = '#BCD9EA') => mat(c, { transparent: true, opacity: op, roughness: .1, depthWrite: false });
const malla = (g, m, x, y, z) => { const o = new T.Mesh(g, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.castShadow = !o.material.transparent; o.receiveShadow = true; G.add(o); return o; };
const caja = (w, h, d, x, y, z, m, r = 0) => malla(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d), m, x, y + h / 2, z);
const cil = (r1, r2, h, x, y, z, m, s = 28) => malla(new T.CylinderGeometry(r1, r2, h, s), m, x, y + h / 2, z);
const lienzo = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = Math.round(h); f(c.getContext('2d'), c.width, c.height); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const texto = (txt, w, h, color, fondo, peso) => lienzo(1024, 1024 * h / w, (g, a, b) => {
  if (fondo) { g.fillStyle = fondo; g.fillRect(0, 0, a, b); }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = b * .8, t = txt; const poner = () => { g.font = `${peso} ${s}px ${LETRA}`; };
  for (poner(); g.measureText(t).width > a * .92 && s > b * .45; poner()) s *= .95;
  while (g.measureText(t).width > a * .92 && t.length > 2) t = t.replace(/…$/, '').slice(0, -1).trimEnd() + '…';
  g.fillText(t, a / 2, b * .53);
});
const cartel = (txt, w, h, x, y, z, ry, color = '#18212F', fondo = null, peso = 800) => {
  const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: texto(txt, w, h, color, fondo, peso), transparent: true })); o.position.set(x, y, z); o.rotation.y = ry; G.add(o); return o;
};

// ---------- Muebles ----------
const MADERA = '#E3C79C', NEGRO = '#232B38', GRIS = '#AEB8C6';
function pantallaTex(tipo) {
  return lienzo(512, 256, (g, w, h) => {
    g.fillStyle = '#121A2B'; g.fillRect(0, 0, w, h);
    const az = ['#4184F4', '#7FA8FF', '#59BE77', '#E8983A'];
    if (tipo === 0) for (let i = 0; i < 9; i++) { g.fillStyle = az[i % 4]; g.globalAlpha = .9; g.fillRect(30 + (i % 3) * 14, 24 + i * 24, 90 + (i * 67) % 250, 9); }
    if (tipo === 1) { for (let i = 0; i < 11; i++) { g.fillStyle = i % 4 ? '#4184F4' : '#59BE77'; const a = 40 + (i * 47) % 130; g.fillRect(34 + i * 41, h - 30 - a, 26, a); } }
    if (tipo === 2) { // red de nodos, como el mapa
      g.lineWidth = 5; g.strokeStyle = '#4184F4'; const p = [[70, 128], [210, 60], [210, 128], [210, 196], [350, 60], [350, 196], [450, 128]];
      [[0, 1], [0, 2], [0, 3], [1, 4], [3, 5], [4, 6], [2, 6]].forEach(([a, b]) => { g.beginPath(); g.moveTo(...p[a]); g.bezierCurveTo((p[a][0] + p[b][0]) / 2, p[a][1], (p[a][0] + p[b][0]) / 2, p[b][1], ...p[b]); g.stroke(); });
      p.forEach((q, i) => { g.fillStyle = ['#fff', '#59BE77', '#E8983A', '#59BE77', '#B06CE8', '#4184F4', '#C3CBD6'][i]; g.beginPath(); g.arc(...q, i ? 17 : 26, 0, 7); g.fill(); });
    }
  });
}
const PANT = [0, 1, 2].map((i) => new T.MeshBasicMaterial({ map: pantallaTex(i) }));
const pantalla = (w, h, x, y, z, ry, tipo) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; const m = new T.Mesh(new RoundedBoxGeometry(w + .12, h + .12, .09, 2, .03), mat(NEGRO)); m.castShadow = true; const p = new T.Mesh(new T.PlaneGeometry(w, h), PANT[tipo]); p.position.z = .051; g.add(m, p); G.add(g); };
function silla(x, z, ry = 0, c = NEGRO) { const g = new T.Group(), a = G; G.add(g); G = g; caja(.75, .12, .7, 0, .52, 0, c, .05); caja(.7, .75, .1, 0, .7, -.34, c, .05); cil(.05, .05, .45, 0, .08, 0, GRIS); cil(.34, .38, .06, 0, .02, 0, GRIS); G = a; g.position.set(x, 0, z); g.rotation.y = ry; }
function escritorio(x, z, { w = 2.7, n = 2, c = MADERA, t = 0 } = {}) { // el bot se sienta atrás y mira hacia acá
  P.ocupar(x, z, w, 1.15); silla(x, z - 1.4);
  caja(w, .1, 1.15, x, 1, z, c, .04); for (const s of [-1, 1]) caja(.09, 1, 1, x + s * (w / 2 - .15), 0, z, NEGRO);
  for (let i = 0; i < n; i++) { const px = x - w / 2 + .62 + i * .98; cil(.13, .16, .05, px, 1.1, z + .28, NEGRO); caja(.06, .25, .06, px, 1.1, z + .28, NEGRO); pantalla(.84, .5, px, 1.56, z + .28, Math.PI, (t + i) % 3); }
  caja(.6, .03, .22, x - w / 2 + .75, 1.1, z - .3, '#F5F7FA'); cil(.08, .07, .17, x + w / 2 - .3, 1.1, z - .2, '#fff');
}
function planta(x, z, e = 1) { P?.ocupar(x, z, .5, .5); cil(.34 * e, .25 * e, .55 * e, x, 0, z, '#F5F7FA'); for (let i = 0; i < 15; i++) { const a = i * 2.4, r = .1 + .035 * i; const h = malla(new T.SphereGeometry(.24 * e, 12, 8), i % 3 ? '#4E9A5E' : '#6DB57A', x + Math.cos(a) * r * e * .75, (1.65 - i * .055) * e, z + Math.sin(a) * r * e * .75); h.scale.set(1, .75, 1); } }
function sofa(x, z, ry, w = 2.6, c = '#5B7DB8') { const g = new T.Group(), a = G; G.add(g); G = g; caja(w, .42, 1, 0, .12, 0, c, .12); caja(w, .8, .3, 0, .2, -.42, c, .12); for (const s of [-1, 1]) caja(.28, .62, 1, s * (w / 2 - .1), .12, 0, c, .1); G = a; g.position.set(x, 0, z); g.rotation.y = ry; const v = Math.abs(Math.sin(ry)) > .5; P.ocupar(x, z, v ? 1 : w, v ? w : 1); }
const alfombra = (w, d, x, z, c, r = .3) => { const o = caja(w, .035, d, x, 0, z, c, .015); o.castShadow = false; };
function muroVidrio(x1, z1, x2, z2, h = 2.5) { const l = Math.hypot(x2 - x1, z2 - z1), v = x1 === x2, x = (x1 + x2) / 2, z = (z1 + z2) / 2; caja(v ? .05 : l, h, v ? l : .05, x, 0, z, vidrio(.2)); caja(v ? .08 : l, .07, v ? l : .08, x, h, z, NEGRO); caja(v ? .08 : l, .07, v ? l : .08, x, 0, z, NEGRO); for (const [a, b] of [[x1, z1], [x2, z2]]) caja(.08, h, .08, a, 0, b, NEGRO); }
function sala(x, z, w, d, tipo = 2) { // sala de reunión con mesa ovalada
  P.ocupar(x, z, w, d);
  alfombra(w, d, x, z, '#B9CBE6'); const m = cil(1, 1, .1, x, 1, z, '#F8FAFC', 48); m.scale.set(w * .27, 1, d * .2); cil(.35, .5, 1, x, 0, z, NEGRO);
  muroVidrio(x - w / 2, z - d / 2, x + w / 2, z - d / 2); muroVidrio(x - w / 2, z - d / 2, x - w / 2, z + d / 2); muroVidrio(x + w / 2, z - d / 2, x + w / 2, z + d / 2, 1.1); muroVidrio(x - w / 2, z + d / 2, x + w / 2 - 1.7, z + d / 2, 1.1);
  pantalla(2.4, 1.2, x, 1.65, z - d / 2 + .1, 0, tipo);
  for (const s of [-1, 0, 1]) { silla(x + s * w * .25, z - d * .3, 0, '#5D7190'); silla(x + s * w * .25, z + d * .3, Math.PI, '#5D7190'); }
  const letrero = new T.Mesh(new T.PlaneGeometry(w * .8, .5), new T.MeshBasicMaterial({ transparent: true })); letrero.position.set(x, 2.85, z - d / 2 + .06);
  // Primero los puestos de atrás, que miran hacia la cámara.
  return { letrero, w: w * .8, puestos: [[-1, -1], [1, -1], [0, -1], [-1, 1], [1, 1], [0, 1]].map(([a, b]) => [x + a * w * .25, z + b * d * .3]) };
}
// ---------- Bots ----------
const COL = { azul: '#3F82F2', cafe: '#9A6E42', rosado: '#E8489A', naranjo: '#EE7331', rojo: '#E64146', verde: '#57BE76', negro: '#23262E', gris: '#8E8E90', ambar: '#E8983A', marino: '#2B4279', violeta: '#8B6CF0', turquesa: '#1FA3B3' };
const esf = (l) => l.map(([x, y, z, r]) => { const g = new T.SphereGeometry(r, 40, 28); g.translate(x, y, z); return g; });
const FORMA = {
  nube: () => esf([[-.12, .98, 0, .55], [.27, 1.12, 0, .42], [.48, .78, 0, .42], [-.35, .55, 0, .43], [.1, .5, 0, .42]]),
  cuadrado: () => { const g = new RoundedBoxGeometry(1.25, 1.2, 1, 8, .34); g.rotateZ(.2); g.translate(0, .74, 0); return [g]; },
  triangulo: () => { const p = [[0, .02], [.42, .03], [.66, .14], [.72, .34], [.6, .62], [.42, .95], [.28, 1.24], [.16, 1.38], [0, 1.43]].map((q) => new T.Vector2(...q)); return [new T.LatheGeometry(new T.SplineCurve(p).getPoints(50), 48)]; },
  circulo: () => esf([[0, .7, 0, .68]]),
  flor: () => esf([[0, .74, 0, .48], ...[0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * Math.PI / 3 + .3) * .45, .74 + Math.sin(i * Math.PI / 3 + .3) * .45, 0, .3])]),
  hexagono: () => { const s = new T.Shape(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .28; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * .58, Math.sin(a) * .58); } const g = new T.ExtrudeGeometry(s, { depth: .5, bevelSize: .16, bevelThickness: .2, bevelSegments: 8 }); g.translate(0, .76, -.25); return [g]; },
  ovalo: () => { const g = new T.SphereGeometry(.68, 40, 28); g.scale(1.08, .93, .98); g.rotateZ(.5); g.translate(0, .68, 0); return [g]; },
  pastilla: () => { const g = new T.CapsuleGeometry(.5, .45, 12, 32); g.rotateZ(Math.PI / 2 + .23); g.translate(0, .64, 0); return [g]; },
  capsula: () => { const g = new T.CapsuleGeometry(.5, .5, 12, 32); g.translate(0, .77, 0); return [g]; },
};
const FRENTE = { nube: [.27, .98, .43], cuadrado: [.08, .84, .51], triangulo: [0, .62, .6], circulo: [.08, .84, .67], ovalo: [.1, .82, .66], pastilla: [.12, .76, .5], flor: [.05, .84, .49], hexagono: [.06, .84, .46], capsula: [.04, 1, .5] };
const FORMAS_LISTAS = new Map();
const halo = lienzo(256, 256, (g) => { const q = g.createRadialGradient(128, 128, 20, 128, 128, 128); q.addColorStop(0, '#fff'); q.addColorStop(.45, '#ffffffaa'); q.addColorStop(1, '#ffffff00'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });
export const LUZ = { trabajando: '#2563EB', aprobar: '#8B2FC9' };
const suelo = (tam, color, op) => { const h = new T.Mesh(new T.PlaneGeometry(tam, tam), new T.MeshBasicMaterial({ map: halo, color, transparent: true, opacity: op, depthWrite: false })); h.rotation.x = -Math.PI / 2; h.position.y = .05; h.renderOrder = 2; return h; };

/** Un bot, o su fantasma. `figura` es [forma, color] de figuras.json; sin ella se usa una cápsula provisoria. */
export function crearBot({ figura, provisorio = 0, fantasma = false, jefe = false }) {
  const raiz = new T.Group(), cuerpo = new T.Group(); raiz.add(cuerpo);
  let [forma, color] = figura || ['capsula', jefe ? 'marino' : ['violeta', 'turquesa', 'gris'][provisorio % 3]];
  const estrella = forma === 'coordinador'; if (estrella) forma = 'nube';
  if (!FORMA[forma]) forma = 'capsula';
  if (!FORMAS_LISTAS.has(forma)) FORMAS_LISTAS.set(forma, FORMA[forma]());
  const piel = new T.MeshStandardMaterial({ color: COL[color], roughness: .42, transparent: fantasma, opacity: 1 });
  const tapa = new T.MeshBasicMaterial({ colorWrite: false }), ojo = new T.MeshBasicMaterial({ color: '#fff', transparent: fantasma });
  for (const q of FORMAS_LISTAS.get(forma)) {
    if (fantasma) { const p = new T.Mesh(q, tapa); p.renderOrder = 5; cuerpo.add(p); } // evita ver las esferas de adentro
    const o = new T.Mesh(q, piel); o.renderOrder = fantasma ? 6 : 0; cuerpo.add(o);
  }
  const [fx, fy, fz] = FRENTE[forma];
  const ojos = [-1, 1].map((s) => { const o = new T.Mesh(new T.CapsuleGeometry(.062, .15, 6, 12), ojo); o.position.set(fx + s * .15, fy, fz); o.rotation.z = .3; o.scale.z = .6; o.renderOrder = 7; cuerpo.add(o); return o; });
  if (estrella) { const o = new T.Mesh(new T.CylinderGeometry(.2, .2, .1, 24), new T.MeshStandardMaterial({ color: '#E8983A', transparent: fantasma })); o.rotation.x = Math.PI / 2; o.position.set(.62, .42, .42); o.renderOrder = 7; cuerpo.add(o); }
  if (jefe) { const s = new T.Shape(); [[-.07, 0], [.07, 0], [.04, -.09], [.1, -.4], [0, -.5], [-.1, -.4], [-.04, -.09]].forEach((p, i) => s[i ? 'lineTo' : 'moveTo'](...p)); const o = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .04, bevelEnabled: false }), new T.MeshStandardMaterial({ color: '#C2333A', transparent: fantasma })); o.position.set(fx, fy - .2, fz + .01); o.renderOrder = 7; cuerpo.add(o); }
  const sombra = suelo(1.9, '#18212F', fantasma ? 0 : .3), luz = suelo(3.6, LUZ.trabajando, 0); raiz.add(sombra, luz);
  return { raiz, cuerpo, ojos, luz, piel, ojo, fantasma };
}
export function soltarBot(b) { b.raiz.removeFromParent(); b.raiz.traverse((o) => { if (o.isMesh) o.material.dispose(); }); }

// ---------- Edificio ----------
/** Une todo lo quieto que comparte material: de cientos de piezas a unas pocas, para que no se caliente el computador. */
function unir(grupo) {
  grupo.updateMatrixWorld(true);
  const inv = grupo.matrixWorld.clone().invert(), lotes = new Map();
  grupo.traverse((o) => { if (!o.isMesh || (o.material.map && o.material.transparent)) return; const k = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`; if (!lotes.has(k)) lotes.set(k, []); lotes.get(k).push(o); });
  for (const l of lotes.values()) {
    const g = mergeGeometries(l.map((o) => { const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inv.clone().multiply(o.matrixWorld)); for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a); q.clearGroups(); return q; }));
    const m = new T.Mesh(g, l[0].material); m.castShadow = l[0].castShadow; m.receiveShadow = l[0].receiveShadow;
    l.forEach((o) => { o.removeFromParent(); o.geometry.dispose(); }); grupo.add(m);
  }
}
function losa(n, color) {
  G = new T.Group(); G.position.y = n * H; P = new Plano(W, D);
  caja(W + .7, .3, D + .7, 0, -.3, 0, '#F8FAFC'); caja(W, .02, D, 0, -.005, 0, color).castShadow = false;
  caja(W + .25, H - .3, .2, 0, 0, -D / 2 - .1, '#FFFFFF'); caja(.2, H - .3, D, -W / 2 - .1, 0, 0, '#F1F4F8');
}
const FONDO = -D / 2 + .03, LADO = -W / 2 + .03, MARCA = '#1E4FB8';
const PLANTAS = [
  (cfg) => { // atención: el primer puesto es la recepción
    losa(0, '#D5DCE6'); for (let i = -5; i < 6; i++) caja(.015, .003, D, i * 2, .012, 0, '#C6CFDB');
    cartel(cfg.nombre.toUpperCase(), 5.4, 1.15, LADO, 2.1, 1.5, Math.PI / 2, MARCA);
    alfombra(5, 3.6, -7.4, 1.6, '#D5E1F6'); caja(4.2, 1.1, .8, -7.2, 0, 2.3, '#FFFFFF', .12); caja(4.4, .1, 1.05, -7.2, 1.1, 2.3, MADERA, .04); pantalla(.84, .5, -8.3, 1.56, 2.3, Math.PI, 0); P.ocupar(-7.2, 2.3, 4.4, 1);
    planta(-10.1, 3.9); planta(-10.1, -.9);
    [-7.4, -2.4, 2.6].forEach((x, i) => escritorio(x, -4.4, { t: [1, 0, 2][i] }));
    for (const x of [-4.9, .1]) { caja(1.6, 1.9, .5, x, 0, -7.1, MADERA, .03); P.ocupar(x, -7.1, 1.6, .5); }
    caja(3.6, 1.05, .9, 8.3, 0, -6.7, '#FFFFFF', .05); caja(3.7, .08, 1, 8.3, 1.05, -6.7, MADERA, .03); caja(.6, .6, .5, 7.4, 1.13, -6.8, NEGRO, .06); for (let i = 0; i < 4; i++) cil(.09, .07, .18, 8.4 + i * .3, 1.13, -6.6, '#fff'); P.ocupar(8.3, -6.7, 3.7, 1); planta(10.3, -4.6, .95);
    cartel('Café', 1.5, .5, 8.3, 2.5, FONDO, 0, '#5D6878', null, 700);
    alfombra(5.6, 3.6, -1.6, 4.9, '#F3E9DA'); sofa(-3.6, 5, Math.PI / 2); sofa(-1.3, 3.6, 0); cil(.62, .62, .4, -1.4, 0, 5.1, MADERA); P.ocupar(-1.4, 5.1, 1.2, 1.2);
    return { puestos: [[-7.2, .9], [-7.4, -5.75], [-2.4, -5.75], [2.6, -5.75]], sala: sala(7.2, 3.6, 6.4, 5.4, 1) };
  },
  (cfg) => { // tecnología
    losa(1, '#C9D3E1'); alfombra(11.4, 6.2, -2.6, -4.1, '#A9BDDB');
    pantalla(6, 2, -2.4, 1.75, -D / 2 + .1, 0, 2); cartel(cfg.pisos[1].nombre.toUpperCase(), 5, .75, LADO, 2.3, -3.6, Math.PI / 2, MARCA);
    escritorio(-5.2, -3.4, { w: 3.6, n: 3, t: 0 }); escritorio(.6, -3.4, { w: 3.6, n: 3, t: 1 });
    for (let i = 0; i < 4; i++) { const x = 5.6 + i * 1.35; caja(1.15, 2.5, 1.1, x, 0, -6.6, '#1C2432', .05); for (let j = 0; j < 9; j++) { caja(.95, .16, .02, x, .25 + j * .25, -6.03, '#2C3750'); caja(.07, .07, .03, x - .36 + ((i * 3 + j * 5) % 4) * .12, .3 + j * .25, -6.01, basico((i + j) % 4 ? '#5C97FF' : '#59E08A')); } }
    muroVidrio(4.7, -5.1, 10.6, -5.1, 2.6); muroVidrio(4.7, -7.4, 4.7, -5.1, 2.6); P.ocupar(7.8, -6.3, 6.3, 2.5); cartel('Servidores', 2.2, .38, 7.6, 2.86, -5.05, 0, '#18212F', '#FFFFFF', 700);
    caja(.1, 1.6, 3.6, -10.6, .75, 2.4, '#fff', .04); for (let i = 0; i < 6; i++) caja(.04, .34, .42, -10.53, 1.05 + (i % 2) * .6, 1.2 + Math.floor(i / 2) * 1.05, ['#FFD66B', '#9CC2FF', '#FFB0C8', '#A8E3B8', '#FFD66B', '#9CC2FF'][i]);
    alfombra(5, 3.6, -6.8, 5, '#E8E2F4'); sofa(-6.8, 3.7, 0, 3); cil(.6, .6, .4, -6.8, 0, 5.4, '#fff'); P.ocupar(-6.8, 5.4, 1.2, 1.2); planta(-9.9, 5.9); planta(-3.6, 6.4, .85);
    return { puestos: [[-5.2, -4.75], [.6, -4.75]], sala: sala(6.2, 2.9, 7.6, 6.2, 2) };
  },
  (cfg) => { // gerencia: el primero va en la oficina del centro
    losa(2, '#D9BF99'); for (let i = -7; i <= 7; i++) caja(W, .003, .02, 0, .012, i, '#C5A87E');
    [0, -7.35, 7.35].forEach((x, i) => {
      const c = !i; alfombra(5.6, 4, x, -4.6, c ? '#C9D6EC' : '#E1E7F0'); const n = cfg.pisos[2].bots[i]; if (n) cartel(n, 2.9, .5, x, 2.85, FONDO, 0, '#18212F', null, 700);
      escritorio(x, -3.6, { w: c ? 3.6 : 3, n: c ? 3 : 2, t: i, c: c ? '#7A5334' : MADERA }); planta(x + 2.6, -6.6, .9); pantalla(c ? 3 : 2.2, c ? 1.2 : 1.1, x - (c ? 0 : .4), 1.75, -D / 2 + .1, 0, [2, 1, 2][i]);
    });
    for (const x of [-3.7, 3.7]) { muroVidrio(x, -7.4, x, -1.9); P.ocupar(x, -4.65, .1, 5.5); }
    alfombra(6, 4.2, -7, 4.2, '#F6F0E6'); sofa(-9.2, 4.2, Math.PI / 2, 3, '#3B4A63'); sofa(-6.8, 2.8, 0, 2.8, '#3B4A63'); cil(.75, .75, .42, -6.7, 0, 4.8, '#7A5334'); P.ocupar(-6.7, 4.8, 1.5, 1.5); planta(-10.2, 6.5);
    return { puestos: [[0, -4.95], [-7.35, -4.95], [7.35, -4.95]], sala: sala(5.4, 3.2, 9, 5.8, 1) };
  },
];
function fachada(piso) {
  const v = vidrio(.34, '#6FA3C4'), f = new T.Group(), a = new T.Group(); piso.add(f, a);
  G = f; caja(W, H - .3, .06, 0, 0, D / 2 + .1, v); caja(.06, H - .3, D, W / 2 + .1, 0, 0, v);
  const n = Math.round(piso.position.y / H);
  for (let i = 0; i <= 11; i++) if (n || i < 4 || i > 5) caja(.13, H - .3, .16, -W / 2 + i * 2, 0, D / 2 + .13, '#F8FAFC');
  for (let i = 0; i <= 7; i++) caja(.16, H - .3, .13, W / 2 + .13, 0, -D / 2 + i * D / 7, '#F8FAFC');
  caja(W, .5, .1, 0, 0, D / 2 + .1, '#DCE3EC'); caja(.1, .5, D, W / 2 + .1, 0, 0, '#DCE3EC');
  G = a; const e = W / 2 + 1.5; // ascensor
  for (const [w, d, x, z] of [[2.4, .06, e, -3.2], [2.4, .06, e, -5.6], [.06, 2.4, e + 1.2, -4.4]]) caja(w, H, d, x, 0, z, v);
  for (const [x, z] of [[-1.15, -3.2], [1.2, -3.2], [1.2, -5.6], [-1.15, -5.6]]) caja(.14, H, .14, e + x, -.3, z, NEGRO);
  caja(2.4, .1, .1, e, H - .35, -3.2, NEGRO); caja(.1, .1, 2.4, e + 1.2, H - .35, -4.4, NEGRO);
  if (n === 1) caja(1.9, 2.2, 1.9, e, 0, -4.4, '#E9EEF5', .08);
  unir(f); unir(a); return f;
}
function techo(cfg) {
  G = new T.Group(); G.position.y = 3 * H; const t = G; P = null;
  caja(W + .7, .3, D + .7, 0, -.3, 0, '#F8FAFC'); for (const [w, d, x, z] of [[W + .7, .25, 0, D / 2 + .22], [W + .7, .25, 0, -D / 2 - .22], [.25, D + .7, W / 2 + .22, 0], [.25, D + .7, -W / 2 - .22, 0]]) caja(w, .6, d, x, 0, z, '#F1F4F8');
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) caja(1.9, .07, 1.35, -8.4 + i * 2.05, .4, -5 + j * 1.75, mat('#1F3A66', { roughness: .25, metalness: .3 })).rotation.x = .16;
  for (let i = 0; i < 3; i++) { caja(1.9, 1, 1.9, 7.6, 0, -4.8 + i * 2.6, '#DCE3EC', .06); cil(.7, .7, .08, 7.6, 1, -4.8 + i * 2.6, '#5D6878'); }
  alfombra(9, 3.4, -4.5, 3.9, '#9CCB95'); for (let i = 0; i < 4; i++) planta(-7.8 + i * 2.2, 4.4, .75);
  cartel(cfg.nombre.toUpperCase(), 8.2, 1.9, -5, -1.75, D / 2 + .32, 0, MARCA, '#FFFFFF'); unir(t); return t;
}
function calle() {
  G = new T.Group(); G.position.y = -.3; const c = G; P = null;
  caja(48, .6, 40, 2, -.62, 3.4, '#D8DEE6', .28); caja(47.9, .02, 7, 2, -.02, 19.2, '#8E99A8'); for (let i = 0; i < 11; i++) caja(2, .01, .16, -19 + i * 4.2, .005, 19.2, '#fff'); caja(7, .02, 32, 20.5, -.02, -.4, '#8E99A8'); for (let i = 0; i < 7; i++) caja(.16, .01, 2, 20.5, .005, -14 + i * 4.2, '#fff');
  caja(8, .03, 24, -17, -.02, -2, '#A9D0A0', .01); for (const x of [6.5, -10]) caja(9, .03, 4.6, x, -.02, 12, '#A9D0A0', .01); caja(4.2, .05, 8, -2, -.02, 11.6, '#DCE3EC');
  const arbol = (x, z, e) => { cil(.16 * e, .22 * e, 1.7 * e, x, 0, z, '#8A6644'); for (const [a, b, q, r] of [[0, 2.6, 0, 1.05], [.55, 2.2, .3, .75], [-.55, 2.25, .2, .78], [.1, 2.1, -.5, .75], [0, 3.2, 0, .7]]) malla(new T.SphereGeometry(r * e, 20, 14), r > 1 ? '#5CA668' : '#6FB87A', x + a * e, b * e, z + q * e); };
  [[-15, 9], [-18.5, 4], [-16, -2], [-19, -8], [-15.5, -12], [-12.5, 12], [-7.6, 12.2], [4, 12], [8.8, 12.1], [15.2, 11.5]].forEach(([x, z], i) => arbol(x, z, 1 + (i % 3) * .14));
  const auto = (x, z, color, ry = 0) => { const g = new T.Group(), a = G; G.add(g); G = g; caja(3.3, .62, 1.55, 0, .28, 0, color, .22); caja(1.8, .6, 1.35, -.1, .75, 0, '#2A3648', .22); for (const i of [-1, 1]) for (const j of [-1, 1]) cil(.33, .33, .22, i * 1.02, .2, j * .72, '#1C2432').rotation.x = Math.PI / 2; G = a; g.position.set(x, 0, z); g.rotation.y = ry; };
  auto(-9, 17.7, '#F4F6FA'); auto(5, 20.8, '#3F82F2'); auto(18.9, 3, '#E64146', Math.PI / 2); unir(c);
  G = new T.Group(); G.position.y = -.3; caja(4.2, .16, 1.5, -2, 2.9, D / 2 + .85, MARCA, .05); return { calle: c, alero: G };
}

export function crearEscena(caja3d, cfg) {
  const S = new T.Scene(), R = new T.WebGLRenderer({ antialias: true, alpha: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.toneMapping = T.NoToneMapping;
  caja3d.append(R.domElement);
  const pm = new T.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); S.environmentIntensity = .3;
  S.add(new T.HemisphereLight('#ffffff', '#b9c4d4', .95));
  const sol = new T.DirectionalLight('#fff1de', 1.55); sol.position.set(4, 38, 24); sol.castShadow = true; sol.shadow.mapSize.set(4096, 4096); sol.shadow.radius = 5; sol.shadow.normalBias = .04; Object.assign(sol.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 100 }); S.add(sol);
  const pisos = PLANTAS.map((f) => { const r = f(cfg), grupo = G, plano = P; S.add(grupo); unir(grupo); grupo.add(r.sala.letrero); return { grupo, plano, ...r, frente: fachada(grupo) }; });
  const arriba = techo(cfg), { calle: c, alero } = calle(); S.add(arriba, c, alero);
  const C = new T.OrthographicCamera(-1, 1, 1, -1, .1, 300), DIR = new T.Vector3(60, 56, 60), DER = new T.Vector3(1, 0, -1).normalize(), ARR = new T.Vector3().crossVectors(DIR, DER).normalize();
  const cam = { vista: 0, x: 0, y: 0, z: 1, foco: new T.Vector3(1, 4.6, 2.4), alto: 38 };
  const meta = { foco: cam.foco.clone(), alto: 38 };
  // Los tres pisos comparten el zoom y la posición; el edificio completo tiene los suyos.
  const vistas = [[0, 0, 1], [0, 0, 1]];
  function encuadre() { const a = innerWidth / innerHeight, v = cam.vista; meta.alto = v ? Math.max(20.4, 29 / a) : Math.max(38, 47 / a); meta.foco.set(v ? .4 : 1, v ? (v - 1) * H + .9 : 4.6, v ? 0 : 2.4); }
  function tam() { R.setSize(innerWidth, innerHeight); encuadre(); }
  tam();
  return {
    pisos, cam,
    vistas() { vistas[cam.vista ? 1 : 0] = [cam.x, cam.y, cam.z]; return vistas; },
    ponerVistas(v) { if (Array.isArray(v) && v.length === 2 && v.every((q) => Array.isArray(q) && q.length === 3 && q.every(Number.isFinite) && q[2] >= .5 && q[2] <= 5)) { vistas[0] = v[0]; vistas[1] = v[1]; [cam.x, cam.y, cam.z] = vistas[cam.vista ? 1 : 0]; } },
    centrar() { cam.x = cam.y = 0; cam.z = 1; },
    centrada: () => Math.abs(cam.x) < .5 && Math.abs(cam.y) < .5 && Math.abs(cam.z - 1) < .03,
    verPiso(n) { vistas[cam.vista ? 1 : 0] = [cam.x, cam.y, cam.z]; cam.vista = n; [cam.x, cam.y, cam.z] = vistas[n ? 1 : 0]; pisos.forEach((p, i) => { p.grupo.visible = !n || i < n; p.frente.visible = i !== n - 1; }); arriba.visible = !n; alero.visible = n !== 1; encuadre(); R.shadowMap.needsUpdate = true; },
    tam,
    mover(dx, dy) { const e = cam.alto / cam.z / innerHeight; cam.x -= dx * e; cam.y += dy * e; },
    acercar(f, px, py) { const z = Math.min(5, Math.max(.5, cam.z * f)), a = cam.alto / innerHeight, k = 1 / cam.z - 1 / z; cam.x += (px - innerWidth / 2) * a * k; cam.y -= (py - innerHeight / 2) * a * k; cam.z = z; },
    letrero(n, titulo) { const l = pisos[n].sala.letrero; if (l.userData.t === titulo) return; l.userData.t = titulo; l.material.map?.dispose(); l.material.map = texto(titulo || 'Sala libre', pisos[n].sala.w, .5, titulo ? '#FFFFFF' : '#5D6878', titulo ? LUZ.trabajando : '#FFFFFF', 700); l.material.needsUpdate = true; },
    /** Lleva un punto del edificio a píxeles de la pantalla. */
    aPantalla(v) { v.project(C); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
    pintar(dt) {
      const k = 1 - Math.exp(-dt * 7); cam.foco.lerp(meta.foco, k); cam.alto += (meta.alto - cam.alto) * k;
      const a = cam.alto / cam.z / 2, b = a * innerWidth / innerHeight; Object.assign(C, { left: -b, right: b, top: a, bottom: -a });
      C.position.copy(cam.foco).addScaledVector(DER, cam.x).addScaledVector(ARR, cam.y); const m = C.position.clone(); C.position.add(DIR); C.lookAt(m); C.updateProjectionMatrix(); C.updateMatrixWorld(); R.render(S, C);
    },
    info: () => R.info.render,
  };
}
export const punto = () => new T.Vector3();
