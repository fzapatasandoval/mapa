// Empresa y avisos inventados, para ver la oficina sin conectar nada.
export const oficinaEjemplo = JSON.stringify({ nombre: 'Empresa Demo', jefe: 'Gerente', pisos: [
  { nombre: 'Atención', bots: ['Recepción', 'Ventas', 'Contratos', 'Análisis'] },
  { nombre: 'Tecnología', bots: ['Código', 'Costos'] },
  { nombre: 'Gerencia', bots: ['Gerente', 'Control', 'Coordinador'] }] });
export const figurasEjemplo = JSON.stringify({ Recepción: ['triangulo', 'rosado'], Ventas: ['hexagono', 'azul'], Análisis: ['circulo', 'verde'], Código: ['cuadrado', 'azul'], Costos: ['flor', 'rojo'], Control: ['cuadrado', 'cafe'], Coordinador: ['coordinador', 'azul'] });
export function avisosEjemplo(paso) {
  const f = new Date().toISOString(), l = [];
  const ev = (bot, tipo, destinoId, titulo, etapa = null, texto = '') => l.push(JSON.stringify({ fecha: f, bot, tipo, destinoId, titulo, etapa, texto }));
  ev('Coordinador', 'proyecto_nuevo', 'llamadas', 'Llamadas automáticas'); ev('Ventas', 'proyecto_nuevo', 'campana', 'Campaña de verano');
  ev('Contratos', 'proyecto_nuevo', 'firma', 'Firma digital'); ev('Gerente', 'proyecto_nuevo', 'metas', 'Metas del mes');
  for (const b of ['Análisis', 'Costos', 'Control', 'Recepción', 'Código']) ev(b, 'decision', 'metas', null, null, 'Revisado');
  const p = paso % 3;
  if (p !== 1) { ev('Código', 'trabajo_empezado', 'llamadas'); ev('Coordinador', 'trabajo_empezado', 'llamadas'); }
  if (p !== 2) ev('Recepción', 'trabajo_empezado', null);
  if (p !== 0) { ev('Análisis', 'trabajo_empezado', 'campana'); ev('Control', 'trabajo_empezado', 'metas'); }
  ev('Gerente', 'trabajo_empezado', 'metas');
  ev('Contratos', 'espera_aprobacion', 'firma', null, 'Elegir proveedor', 'Hay dos opciones');
  return l.join('\n');
}
