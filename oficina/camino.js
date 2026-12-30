// Plano de un piso en cuadros de medio metro, para que los bots caminen sin atravesar muebles.
const PASO = 0.5, CUERPO = 0.62;

export class Plano {
  constructor(ancho, fondo) {
    this.x0 = -ancho / 2; this.z0 = -fondo / 2;
    this.nx = Math.round(ancho / PASO); this.nz = Math.round(fondo / PASO);
    this.lleno = new Uint8Array(this.nx * this.nz);
    this.ocupar(0, this.z0, ancho, 0); this.ocupar(0, -this.z0, ancho, 0); this.ocupar(this.x0, 0, 0, fondo); this.ocupar(-this.x0, 0, 0, fondo);
  }
  centro(i) { return [this.x0 + ((i % this.nx) + 0.5) * PASO, this.z0 + (Math.floor(i / this.nx) + 0.5) * PASO]; }
  ocupar(x, z, w, d) {
    for (let i = 0; i < this.lleno.length; i++) {
      const [a, b] = this.centro(i);
      if (Math.abs(a - x) < w / 2 + CUERPO && Math.abs(b - z) < d / 2 + CUERPO) this.lleno[i] = 1;
    }
  }
  cercano(x, z) {
    let mejor = -1, dist = Infinity;
    for (let i = 0; i < this.lleno.length; i++) if (!this.lleno[i]) { const [a, b] = this.centro(i), q = (a - x) ** 2 + (b - z) ** 2; if (q < dist) { dist = q; mejor = i; } }
    return mejor;
  }
  /** Busca desde un cuadro. Devuelve de dónde se llegó a cada cuadro alcanzable. */
  explorar(desde) {
    const de = new Int32Array(this.lleno.length).fill(-1), cola = [desde];
    de[desde] = desde;
    for (let q = 0; q < cola.length; q++) {
      const i = cola[q], x = i % this.nx, z = Math.floor(i / this.nx);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a = x + dx, b = z + dz, j = b * this.nx + a;
        if (a < 0 || b < 0 || a >= this.nx || b >= this.nz || this.lleno[j] || de[j] >= 0) continue;
        if (dx && dz && (this.lleno[z * this.nx + a] || this.lleno[b * this.nx + x])) continue;
        de[j] = i; cola.push(j);
      }
    }
    return { de, cola };
  }
  despejado([x1, z1], [x2, z2]) {
    const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.12);
    for (let k = 0; k <= n; k++) {
      const a = Math.floor((x1 + ((x2 - x1) * k) / (n || 1) - this.x0) / PASO), b = Math.floor((z1 + ((z2 - z1) * k) / (n || 1) - this.z0) / PASO);
      if (this.lleno[b * this.nx + a]) return false;
    }
    return true;
  }
  /** Camino en tramos rectos entre dos puntos, o null si no se puede llegar. */
  ruta(desde, hasta) {
    const a = this.cercano(...desde), b = this.cercano(...hasta), { de } = this.explorar(a);
    if (de[b] < 0) return null;
    const puntos = [];
    for (let i = b; ; i = de[i]) { puntos.unshift(this.centro(i)); if (i === a) break; }
    const recto = [puntos[0]];
    for (let i = 0; i < puntos.length - 1;) { let j = puntos.length - 1; while (j > i + 1 && !this.despejado(puntos[i], puntos[j])) j--; recto.push(puntos[j]); i = j; }
    return recto;
  }
  alAzar(desde, azar = Math.random) { const { cola } = this.explorar(this.cercano(...desde)); return this.centro(cola[Math.floor(azar() * cola.length)]); }
}
