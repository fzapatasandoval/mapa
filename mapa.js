// El mapa: cada bot unido a sus proyectos y cada proyecto a sus etapas. En el computador cabe entero en la pantalla; en el celular va hacia abajo.
import { clave, conexiones, resumirEtapas } from './logica.js';
import { dibujarFigura } from './figuras.js';
import { ESTADOS, enDias, el, svg, inicial, nombreCorto } from './piezas.js';
import { cara, corre, queHace, globo, escucharGlobo } from './vistas.js';

const activos = (c) => [...c.mapa.destinos.values()].filter((d) => d.situacion === 'activo' && !c.ocultos.has(clave(d.bot)));
const abrir = (c, d) => () => c.ir('p=' + encodeURIComponent(d.id));
/** Bots que ayudan en un proyecto de otro. Primero los que trabajan ahora. */
const ayudantes = (d, enEl) => d.colaboradores.map((nombre) => ({ nombre, ahora: enEl.some((a) => a.bot === clave(nombre)) })).sort((a, b) => Number(b.ahora) - Number(a.ahora));
/** Etapas resumidas y cuáles tienen a alguien trabajando. */
function nodosDe(d, enEl) {
  const nodos = resumirEtapas(d), activas = new Set(enEl.filter((a) => a.etapa).map((a) => clave(a.etapa)));
  return { nodos, viva: (n) => n.miembros.some((i) => activas.has(clave(d.etapas[i].nombre))) };
}

// ---------- Computador ----------
const FILA_MIN = 21, FILA_MAX = 54;
export function vistaMapa(c, caja) {
  const items = activos(c), trabaja = (k) => c.v.actividad.find((a) => a.bot === k);
  const proyectos = items.filter((d) => d.clase === 'proyecto');
  const grupos = c.bots.map(([k, nombre]) => ({ k, nombre, l: proyectos.filter((d) => clave(d.bot) === k) }));
  const libres = grupos.filter((g) => !g.l.length);
  const filas = grupos.filter((g) => g.l.length).sort((a, b) => Number(!!trabaja(b.k)) - Number(!!trabaja(a.k)));
  // Lo que no tiene bot no puede verse al tocar un bot: va aquí, ideas incluidas.
  const sueltos = items.filter((d) => !d.bot);
  if (sueltos.length) filas.push({ k: '', nombre: 'Sin bot', l: sueltos });

  const S = svg('svg', { 'aria-hidden': 'true' }), lienzo = el('div', { clase: 'compacto' }, S), marco = el('div', { clase: 'rueda' }, lienzo), notas = new Map();
  const pie = libres.length ? el('div', { clase: 'pie' }, el('span', { clase: 'suave' }, 'Sin proyectos'), ...libres.map(({ k, nombre }) => {
    const a = trabaja(k), b = el('button', { type: 'button', clase: a ? 'prendido celeste' : '', onclick: () => c.ir('b=' + encodeURIComponent(k)) }, cara(c, nombre), nombreCorto(nombre));
    if (a) notas.set(b, () => [el('b', {}, nombre), el('p', { clase: 'que-globo' }, queHace(c, a)), el('div', { clase: 'num hora-globo' }, el('span', {}, 'Trabajando'), corre(a.inicio))]);
    return b;
  })) : null;
  caja.replaceChildren(el('div', { clase: 'v-mapa' }, marco, pie));
  if (!filas.length) { lienzo.append(el('p', { clase: 'suave nada' }, 'Todavía no hay proyectos.')); return; }

  // Medidas: la fila se achica o agranda para que todo quepa.
  const n = filas.reduce((s, g) => s + g.l.length, 0), W = lienzo.clientWidth, H = lienzo.clientHeight;
  const aire = Math.max(4, Math.min(12, H / 75)), alto = Math.min(FILA_MAX, Math.max(FILA_MIN, (H - aire * (filas.length - 1)) / n));
  const z = Math.max(.88, Math.min(1.3, alto / 31, W / 1150));
  const xBot = 118 * z, x0 = 178 * z, ancho = (W < 1000 ? 180 : 228) * z, xEt = x0 + ancho + 46 * z, libre = W - xEt;
  const trazo = (d, color, w) => S.append(svg('path', { d, fill: 'none', stroke: color, 'stroke-width': w }));
  const luz = (d) => { trazo(d, '#7FA8FF55', 8); trazo(d, '#6EA6FF', 2.6); };
  lienzo.style.setProperty('--z', z);
  lienzo.classList.toggle('apretado', alto < 26); // los nombres pasan a una sola línea

  let y = 0;
  for (const g of filas) {
    const cy = y + (g.l.length * alto) / 2, act = g.k && trabaja(g.k);
    // Primero las líneas comunes y encima las iluminadas.
    const orden = g.l.map((d, i) => ({ d, py: y + (i + .5) * alto, enEl: c.v.actividad.filter((a) => a.destinoId === d.id) }));
    for (const o of orden) o.propia = o.enEl.some((a) => a.bot === g.k);
    for (const { py, propia } of [...orden].sort((a, b) => Number(a.propia) - Number(b.propia))) {
      const camino = `M${xBot} ${cy}C${xBot + 38 * z} ${cy} ${x0 - 34 * z} ${py} ${x0} ${py}`;
      propia ? luz(camino) : trazo(camino, '#8D939C', 1.3);
    }
    for (const o of orden) fila(o);
    const b = el(g.k ? 'button' : 'div', { ...(g.k ? { type: 'button', onclick: () => c.ir('b=' + encodeURIComponent(g.k)) } : {}), clase: 'dueno' + (act ? ' prendido' : ''), css: { top: cy, width: xBot, '--cara': `${Math.min(38 * z, g.l.length * alto - 2)}px` } }, el('span', { clase: 'dos' }, nombreCorto(g.nombre)), cara(c, g.k ? g.nombre : ''));
    if (act) notas.set(b, () => [el('b', {}, g.nombre), el('p', { clase: 'que-globo' }, queHace(c, act)), el('div', { clase: 'num hora-globo' }, el('span', {}, 'Trabajando'), corre(act.inicio))]);
    lienzo.append(b);
    y += g.l.length * alto + aire;
  }
  lienzo.style.height = `${y - aire}px`;
  caja.notas = notas;
  escucharGlobo(caja);

  function fila({ d, py, enEl }) {
    const e = c.v.porId.get(d.id), idea = d.clase === 'idea', { nodos, viva } = idea ? { nodos: [], viva: () => false } : nodosDe(d, enEl), ayudan = ayudantes(d, enEl);
    const t = el('button', { type: 'button', clase: 'proy' + (enEl.length ? ' trabaja' : '') + (e.estancado ? ' estancado' : '') + (idea ? ' es-idea' : '') + (c.abierto === d.id ? ' elegido' : '') + (d.titulo.length > 26 ? ' largo' : ''), css: { left: x0, top: py, width: ancho, height: Math.min(alto - 3, 34 * z) }, onclick: abrir(c, d) },
      el('b', { clase: d.titulo.length > 26 ? 'dos' : 'linea' }, d.titulo), e.estancado ? el('span', { clase: 'rojo' }, enDias(e.dias)) : null, idea ? el('small', {}, 'Idea') : d.etapas.length ? el('span', { clase: 'num suave' }, `${e.hechas}/${d.etapas.length}`) : null);
    const depende = d.dependeDe.map((i) => c.mapa.destinos.get(i)?.titulo).filter(Boolean);
    notas.set(t, () => [el('b', {}, d.titulo), idea ? (d.textoOriginal ? el('p', { clase: 'que-globo' }, d.textoOriginal) : null) : el('p', { clase: 'que-globo' }, /^(Aprobar|Esperar|Todo)\b/.test(e.siguiente) ? e.siguiente : `Sigue: ${e.siguiente}`),
      ayudan.length ? el('p', { clase: 'suave' }, `Ayudan: ${ayudan.map((x) => x.nombre).join(', ')}`) : null, depende.length ? el('p', { clase: 'suave' }, `Depende de ${depende.join(', ')}`) : null,
      idea ? null : el('p', { clase: e.estancado ? 'rojo' : 'suave' }, e.estancado ? `Estancado: ${enDias(e.dias)} sin avance` : e.dias ? `${enDias(e.dias)} sin avance` : 'Avanzó hoy')]);
    lienzo.append(t);
    if (ayudan.length) lienzo.append(el('span', { clase: 'ayudan', css: { left: x0 + ancho + 3, top: py } }, ...ayudan.slice(0, 3).map((x) => cara(c, x.nombre, x.ahora ? 'ahora' : ''))));
    if (!nodos.length) {
      const espera = d.espera && ESTADOS[d.espera.estado], propio = enEl[0];
      const s = el('span', { clase: `sin linea ${propio ? 'celeste' : espera ? `c-${d.espera.estado}` : 'suave'}`, css: { left: xEt, top: py, maxWidth: libre } }, propio ? queHace(c, propio) : espera ? `${espera}${d.espera.texto ? `: ${d.espera.texto}` : ''}` : idea ? d.etapas.map((x) => x.nombre).join(', ') : 'Sin etapas');
      lienzo.append(s);
      if (propio || espera) notas.set(s, () => [el('p', { clase: 'que-globo' }, s.textContent)]);
      return;
    }
    // Con espacio, todas las etapas llevan su nombre. Sin espacio, solo la que importa ahora.
    const cabe = libre / nodos.length >= 104 * Math.min(1, z), nivel = nodos.map((x, i) => [x, i]).sort((a, b) => a[0].nivel - b[0].nivel || a[1] - b[1]).map(([x]) => x);
    const actual = nivel.find(viva) || ['esperando_aprobacion', 'en_curso', 'esperando', 'pendiente'].map((s) => nivel.find((x) => x.estado === s)).find(Boolean) || nivel.at(-1);
    const punto = 13 * z, corto = 24 * z, w = cabe ? Math.min(250 * z, libre / nodos.length) : corto, xs = [];
    let x = xEt; for (const k of nivel) { xs.push(x); x += cabe ? w : k === actual ? Math.max(corto, libre - corto * (nodos.length - 1)) : corto; }
    const hastaViva = nivel.findLastIndex(viva), une = (a, b, encendida, lista) => { const p = `M${a} ${py}H${b}`; encendida ? luz(p) : trazo(p, lista ? '#23804F' : '#4B4B48', lista ? 2 : 1.3); };
    une(x0 + ancho, xEt + 2, hastaViva >= 0, nivel[0].estado !== 'pendiente');
    nivel.forEach((k, i) => {
      if (i) {
        const previo = nivel[i - 1], seguidas = k.deps.includes(nodos.indexOf(previo));
        if (seguidas) une(xs[i - 1] + punto / 2, xs[i] + punto / 2, i <= hastaViva, previo.estado === 'hecha');
        else S.append(svg('path', { d: `M${xs[i - 1] + punto} ${py}H${xs[i]}`, stroke: '#4B4B48', 'stroke-width': 1.3, 'stroke-dasharray': '2 5' })); // van en paralelo
      }
      const estado = viva(k) ? 'viva' : k.estado, junta = k.miembros.length > 1, nombre = junta && k.estado === 'hecha' ? `${k.nombre} hechas` : k.nombre, conNombre = cabe || k === actual;
      const b = el('button', { type: 'button', clase: `et ${estado}`, 'aria-label': `${nombre}, ${ESTADOS[k.estado]}`, css: { left: xs[i], top: py, maxWidth: (xs[i + 1] ?? W) - xs[i] - (conNombre ? 10 : 0) }, onclick: abrir(c, d) }, el('i', {}), conNombre ? el('span', {}, el('span', { clase: 'dos' }, nombre)) : null);
      notas.set(b, () => [...k.miembros.slice(0, 12).map((m) => el('p', {}, d.etapas[m].nombre)), el('p', { clase: `c-${estado}` }, viva(k) ? 'Trabajando ahora' : junta && k.estado === 'hecha' ? 'Hechas' : ESTADOS[k.estado])]);
      lienzo.append(b);
    });
  }
}

// ---------- Celular ----------
const DIBUJO = { hecha: 'M4 10l4 5 8-10', en_curso: 'M7 5l8 5-8 5z', esperando: 'M10 3v7l5 3', esperando_aprobacion: 'M10 3v9M10 15v2.5', pendiente: '' };
export function vistaMapaCelular(c, caja) {
  const visibles = activos(c), todos = c.bots.map(([k, nombre]) => ({ k, nombre, items: visibles.filter((d) => clave(d.bot) === k) }));
  const llegada = [...c.mapa.bots.keys()]; // en el celular van en el orden en que avisaron por primera vez
  const grupos = todos.filter((g) => g.items.length).sort((a, b) => llegada.indexOf(a.k) - llegada.indexOf(b.k)), banca = todos.filter((g) => !g.items.length), sueltas = visibles.filter((d) => !d.bot);
  if (sueltas.length) grupos.push({ k: '', nombre: sueltas.every((d) => d.clase === 'idea') ? 'Ideas sin bot' : 'Sin bot', items: sueltas });
  if (!grupos.length && !banca.length) { caja.replaceChildren(el('p', { clase: 'suave nada' }, 'Todavía no hay nada. Cuéntale una idea a un bot y aparecerá aquí.')); return; }
  grupos.forEach((g) => g.items.sort((a, b) => Number(a.clase === 'idea') - Number(b.clase === 'idea')));

  const S = svg('svg', { 'aria-hidden': 'true' }), lienzo = el('div', { clase: 'lienzo' }, S);
  caja.replaceChildren(lienzo);
  const W = caja.clientWidth, cx = 38, r = 22, cardX = 66, cardW = Math.min(W - cardX - 16, 330), cardH = 116;
  const trazo = (d, color, w = 2, dash = '') => S.append(svg('path', { d, fill: 'none', stroke: color, 'stroke-width': w, ...(dash ? { 'stroke-dasharray': dash } : {}) }));
  const luz = (d) => { S.append(svg('path', { d, fill: 'none', stroke: '#7FA8FF', 'stroke-width': 11, opacity: .38 })); trazo(d, '#2563EB', 3.5); };
  const curva = (a, b) => { const m = (a[1] + b[1]) / 2; return `M${a} C${a[0]} ${m} ${b[0]} ${m} ${b}`; };
  let y = 14;

  grupos.forEach((g) => {
    const act = c.v.actividad.find((a) => a.bot === g.k), plegado = c.plegados.has(g.k), figura = c.figuras.get(g.k), cy = y + r;
    const foco = act && c.mapa.destinos.get(act.destinoId);
    const sub = act ? `Trabajando${foco ? ' en ' + (act.etapa || foco.titulo) : ' (sin proyecto indicado)'}` : plegado ? `${g.items.length} ${g.items.length === 1 ? 'rama oculta' : 'ramas ocultas'}` : '';
    lienzo.append(el('button', { type: 'button', clase: 'bot' + (act ? ' activo' : '') + (g.k ? '' : ' suelto') + (figura ? ' figura' : ''), 'aria-expanded': String(!plegado), title: plegado ? 'Mostrar ramas' : 'Ocultar ramas', css: { left: cx - r, top: y, right: 12 }, onclick: () => c.plegar(g.k) },
      el('span', { clase: 'circulo', 'aria-hidden': 'true' }, figura ? dibujarFigura(figura, svg) : g.k ? inicial(g.nombre) : ''), el('span', {}, el('span', { clase: 'dos' }, g.nombre), el('span', { clase: 'sub dos' }, sub))));
    y += r * 2 + 18;
    if (!plegado) for (const d of g.items) d.clase === 'idea' ? idea(d) : proyecto(d);
    if (!plegado) y += 16;

    function rama(d, my, enEl) {
      const p = `M${cx} ${cy + r} V${my - 10} Q${cx} ${my} ${cx + 10} ${my} H${cardX}`;
      enEl.some((a) => a.bot === g.k) ? luz(p) : d.clase === 'idea' ? trazo(p, '#2FA99B', 2, '5 5') : trazo(p, '#C3CBD6');
    }
    function idea(d) {
      const enEl = c.v.actividad.filter((a) => a.destinoId === d.id), my = y + 28;
      rama(d, my, enEl);
      lienzo.append(el('button', { type: 'button', clase: 'idea' + (enEl.length ? ' activo' : '') + (c.abierto === d.id ? ' elegido' : ''), css: { left: cardX, top: y, width: cardW, height: 56 }, onclick: abrir(c, d) }, el('span', { clase: 'linea' }, d.titulo), el('small', {}, 'Idea')));
      y += 70;
      if (d.etapas.length) y = hojas(d, cardX + 26, y + 8) + 10;
    }
    function proyecto(d) {
      const e = c.v.porId.get(d.id), enEl = c.v.actividad.filter((a) => a.destinoId === d.id), { nodos, viva } = nodosDe(d, enEl), my = y + cardH / 2;
      const falta = d.dependeDe.map((i) => c.mapa.destinos.get(i)?.titulo).filter(Boolean), ayudan = ayudantes(d, enEl);
      rama(d, my, enEl);
      lienzo.append(el('button', { type: 'button', clase: 'tarjeta' + (e.estancado ? ' estancado' : '') + (enEl.length && !nodos.some(viva) ? ' activo' : '') + (c.abierto === d.id ? ' elegido' : ''), css: { left: cardX, top: y, width: cardW, height: cardH }, onclick: abrir(c, d) },
        el('b', { clase: 'dos' }, d.titulo),
        d.etapas.length ? el('span', { clase: 'barra' }, el('i', { css: { '--p': `${(100 * e.hechas) / d.etapas.length}%` } }), `${e.hechas} de ${d.etapas.length}`) : el('span', { clase: 'm' }, 'Sin etapas'),
        el('span', { clase: 'linea' }, /^(Aprobar|Esperar|Todo)\b/.test(e.siguiente) ? e.siguiente : `Sigue: ${e.siguiente}`),
        falta.length ? el('span', { clase: 'linea m' }, `Depende de ${falta.join(', ')}`) : null,
        el('span', { clase: e.estancado ? 'rojo' : 'm' }, e.estancado ? `Estancado: ${enDias(e.dias)}` : e.dias ? `${enDias(e.dias)} sin avance` : 'Avanzó hoy')));
      if (ayudan.length) {
        const cola = ayudan.slice(0, ayudan.length > 3 ? 2 : 3);
        lienzo.append(el('div', { clase: 'cola', title: `Ayudan: ${ayudan.map((x) => x.nombre).join(', ')}`, css: { right: 22, top: y - 20 } },
          ...cola.map((x) => { const f = c.figuras.get(clave(x.nombre)); return el('span', { clase: 'ayuda' + (x.ahora ? ' ahora' : '') + (f ? '' : ' letra'), css: { width: 34, height: 34 } }, f ? dibujarFigura(f, svg) : inicial(x.nombre)); }),
          ayudan.length > 3 ? el('span', { clase: 'ayuda mas', css: { height: 34 } }, `+${ayudan.length - cola.length}`) : null));
      }
      const entrada = new Map(), salida = new Map(), niveles = [];
      nodos.forEach((n) => (niveles[n.nivel] ||= []).push(n));
      let yy = y + cardH + 34;
      for (const lista of niveles) for (let i0 = 0; i0 < lista.length; i0 += 3) {
        const fila = lista.slice(i0, i0 + 3), k = fila.length, lado = k === 1;
        fila.forEach((n, i) => {
          const zona = W - 60, w = lado ? W - cardX - 50 : zona / k - 6, x = lado ? cardX + 46 : 56 + (zona * (i + .5)) / k, py = yy + 17;
          entrada.set(n, [x, py - 17]); salida.set(n, [x, py + (lado ? 17 : 76)]);
          const icono = svg('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' });
          icono.append(svg('path', { d: DIBUJO[n.estado], ...(n.estado === 'en_curso' ? { fill: '#fff', stroke: 'none' } : {}) }));
          lienzo.append(el('button', { type: 'button', clase: `etapa ${lado ? 'lado' : 'abajo'} ${n.estado}${viva(n) ? ' activo' : ''}`, onclick: abrir(c, d), css: { '--c': `var(--${n.estado})`, left: lado ? x - 17 : x - w / 2, top: py - 17, width: w } },
            el('span', { clase: 'punto' }, icono), el('span', { clase: 'txt' }, el('span', { clase: 'dos' }, n.nombre), el('small', {}, n.miembros.length > 1 && n.estado === 'hecha' ? 'Hechas' : ESTADOS[n.estado]))));
        });
        yy += lado ? 74 : 124;
      }
      const origen = [cardX + 46, y + cardH], camino = new Set(); // ramas hasta cada etapa donde se está trabajando
      for (const meta of nodos.filter(viva)) for (let n = meta; n; n = nodos[n.deps[0]]) camino.add(n);
      nodos.forEach((n) => (n.deps.length ? n.deps.map((p) => nodos[p]) : [null]).forEach((p) => {
        const t = curva(p ? salida.get(p) : origen, entrada.get(n)), listo = p ? p.estado === 'hecha' : n.estado !== 'pendiente';
        camino.has(n) && (!p || camino.has(p)) ? luz(t) : trazo(t, listo ? '#23804F' : '#C3CBD6', listo ? 3 : 2);
      }));
      y = nodos.length ? yy + 6 : y + cardH + 20;
    }
  });

  function hojas(d, x, y0) {
    const deps = conexiones(d), orden = [], puesto = new Set(), pos = new Map();
    const poner = (i, nivel) => { if (puesto.has(i)) return; puesto.add(i); orden.push([i, nivel]); deps.forEach((p, j) => { if (p.includes(i)) poner(j, nivel + 1); }); };
    deps.forEach((p, i) => { if (!p.length) poner(i, 0); });
    orden.forEach(([i, nivel], fila) => {
      const px = x + nivel * 28, py = y0 + fila * 30, padre = deps[i].map((p) => pos.get(p)).find(Boolean);
      pos.set(i, [px, py]);
      if (padre) trazo(`M${padre[0]} ${padre[1] + 7} V${py} H${px - 7}`, '#2FA99B', 2, '5 5');
      else S.prepend(svg('path', { d: `M${x} ${y0 - 22} V${py - 7}`, stroke: '#2FA99B', 'stroke-width': 2, 'stroke-dasharray': '5 5' }));
      S.append(svg('path', { d: `M${px} ${py - 7}l7 7-7 7-7-7z`, fill: d.etapas[i].estado === 'hecha' ? '#2FA99B' : '#080808', stroke: '#2FA99B', 'stroke-width': 2 }));
      lienzo.append(el('button', { type: 'button', clase: 'hoja linea', css: { left: px + 15, top: py - 11, maxWidth: W - px - 24 }, onclick: abrir(c, d) }, d.etapas[i].nombre));
    });
    return y0 + orden.length * 30;
  }

  if (banca.length) {
    const celda = (W - 16) / 3;
    lienzo.append(el('span', { clase: 'rotulo banca-titulo', css: { left: 16, top: y } }, 'Sin proyectos activos'));
    y += 38;
    banca.forEach(({ k, nombre }, i) => {
      const act = c.v.actividad.find((a) => a.bot === k), foco = act && c.mapa.destinos.get(act.destinoId), figura = c.figuras.get(k);
      lienzo.append(el('div', { clase: `rotulo bot banca${figura ? ' figura' : ''}${act ? ' activo' : ''}`, css: { left: 8 + (i % 3) * celda, top: y + Math.floor(i / 3) * 142, width: celda } },
        el('span', { clase: 'circulo', 'aria-hidden': 'true' }, figura ? dibujarFigura(figura, svg) : inicial(nombre)), el('span', { clase: 'dos' }, nombre), act ? el('span', { clase: 'sub dos' }, `Trabajando${foco ? ` en ${foco.titulo}` : ''}`) : null));
    });
    y += Math.ceil(banca.length / 3) * 142 + 10;
  }
  lienzo.style.height = `${y}px`;
}
