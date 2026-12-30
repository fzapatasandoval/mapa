// Datos inventados para ver cómo funciona el mapa sin conectar nada.
export function eventosEjemplo(paso) {
  const h = 3600000, ahora = Date.now();
  let n = 0;
  const ev = (horas, bot, tipo, destinoId, titulo, etapa = null, texto = '', extra = {}) =>
    JSON.stringify({ id: `ej-${++n}`, fecha: new Date(ahora - horas * h).toISOString(), bot, tipo, destinoId, titulo, etapa, texto, ...extra });
  const A = 'Bot Alfa', B = 'Bot Beta', H = 'huerto', T = 'Huerto comunitario';
  const l = [
    ev(300, A, 'idea_nueva', H, 'Hacer algo con plantas', null, 'Tengo una idea: hacer algo con plantas.'),
    ev(200, B, 'proyecto_nuevo', 'carteles', 'Carteles del huerto', null, 'Rotular cada cantero.', { dependeDe: [H] }),
    ev(196, B, 'etapa_empezada', 'carteles', 'Carteles del huerto', 'Escribir textos', 'Primer borrador de textos anotado.'),
    ev(120, A, 'proyecto_nuevo', H, T, null, 'La idea pasó a proyecto.'),
    ev(119, A, 'etapa_nueva', H, T, 'Medir'),
    ev(119, A, 'etapa_nueva', H, T, 'Diseñar canteros', '', { dependeDe: ['Medir'] }),
    ev(119, A, 'etapa_nueva', H, T, 'Definir semillas', '', { dependeDe: ['Medir'] }),
    ev(119, A, 'etapa_nueva', H, T, 'Preparar la tierra', '', { dependeDe: ['Medir'] }),
    ev(119, A, 'etapa_nueva', H, T, 'Plantar', '', { dependeDe: ['Diseñar canteros', 'Definir semillas', 'Preparar la tierra'] }),
    ev(96, A, 'etapa_terminada', H, T, 'Medir', 'Medición terminada.'),
    ev(74, A, 'espera_a_alguien', H, T, 'Definir semillas', 'Colaborador A debe enviar la lista de semillas.'),
    ev(50, B, 'etapa_empezada', H, T, 'Preparar la tierra', 'Comenzó la preparación.'),
    ev(28, A, 'decision', H, T, null, 'Usar solo plantas de bajo consumo de agua.'),
    ev(27, B, 'espera_aprobacion', H, T, 'Diseñar canteros', 'Diseño de tres canteros listo para revisión.'),
    ev(5, null, 'idea_nueva', 'libros', 'Intercambio de libros', null, 'Podríamos armar un intercambio de libros.'),
    ev(5, null, 'etapa_nueva', 'libros', 'Intercambio de libros', 'Construir un estante'),
    ev(5, null, 'etapa_nueva', 'libros', 'Intercambio de libros', 'Anotar materiales', '', { dependeDe: ['Construir un estante'] }),
    ev(5, null, 'etapa_nueva', 'libros', 'Intercambio de libros', 'Hacer una lista de temas'),
  ];
  const p = paso % 4;
  if (p === 0) l.push(ev(0, B, 'trabajo_empezado', H, T, 'Preparar la tierra', 'Preparando la tierra.'));
  if (p >= 1) l.push(ev(0, A, 'idea_nueva', 'taller', 'Taller para vecinos', null, '¿Y si hacemos un taller para los vecinos?'));
  if (p === 2) l.push(ev(0, A, 'trabajo_empezado', 'taller', 'Taller para vecinos'));
  return l.join('\n');
}
