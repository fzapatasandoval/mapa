// Lo que comparten el mapa y la oficina: guardado del navegador, lectura de GitHub y aviso de versión nueva.
export const guardado = {
  leer(k) { try { return localStorage.getItem('mapa.' + k); } catch { return null; } },
  poner(k, v) { try { v == null ? localStorage.removeItem('mapa.' + k) : localStorage.setItem('mapa.' + k, v); return true; } catch { return false; } },
};
export const dueno = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';

export async function pedir(repo, llave, marca, archivo = 'eventos.jsonl') {
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/${archivo}`, {
    cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { Accept: 'application/vnd.github.raw+json', Authorization: `Bearer ${llave}`, ...(marca ? { 'If-None-Match': marca } : {}) },
  }).catch(() => { throw new Error('Sin conexión.'); });
  if (r.status === 304) return null;
  if (r.status === 401) throw new Error('La clave no sirve o venció. Cámbiala en Ajustes.');
  if (r.status === 404) throw new Error('No encuentro los datos. Revisa el repositorio y los permisos de la clave.');
  if (r.status === 403 || r.status === 429) throw new Error('GitHub no permitió leer. Revisa los permisos de la clave o espera unos minutos.');
  if (!r.ok) throw new Error('GitHub no respondió bien. Se reintentará solo.');
  return { texto: await r.text(), etag: r.headers.get('ETag') };
}

/**
 * GitHub deja que el navegador guarde la página 10 minutos. Esto revisa si hay una publicación más nueva y,
 * cuando todos sus archivos ya llegaron, recarga una vez. Cada página usa su propia marca.
 */
export function vigilarVersion(marca, ocupado) {
  let revisando = false;
  return async function buscarVersion() {
    if (revisando || document.hidden || ocupado()) return;
    revisando = true;
    const fecha = (r) => (r.ok && Date.parse(r.headers.get('Last-Modified'))) || 0;
    try {
      const pagina = location.origin + location.pathname, limite = () => AbortSignal.timeout(20000);
      const nueva = fecha(await fetch(pagina, { method: 'HEAD', cache: 'no-store', signal: limite() }));
      if (!nueva || nueva <= Number(guardado.leer(marca))) return;
      const archivos = new Set([pagina, ...performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.startsWith(location.origin + '/') && /\.(js|css)$/.test(n))]);
      const llegadas = await Promise.all([...archivos].map((u) => fetch(u, { cache: 'reload', signal: limite() }).then(async (r) => { await r.arrayBuffer(); return fecha(r); })));
      if (llegadas.some((f) => f < nueva) || ocupado()) return;
      if (guardado.poner(marca, nueva)) location.reload();
    } catch { /* sin conexión: se intenta en la próxima vuelta */ } finally { revisando = false; }
  };
}
