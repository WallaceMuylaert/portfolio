// Mirantes da orla: pontos ao longo da beira da Baía de Guanabara onde dá para parar e olhar a água.
// Saem da linha da costa do próprio mapa (o polígono de terra), então valem para qualquer trecho
// da cidade que o mapa cobrir: no mapa grande, a orla inteira ganha mirantes sem trabalho manual.
import type { Lugar, Mapa, Ponto } from './tipos.ts';

function dentro(p: Ponto, poligono: Ponto[]) {
  let d = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, zi] = poligono[i], [xj, zj] = poligono[j];
    if ((zi > p[1]) !== (zj > p[1]) && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) d = !d;
  }
  return d;
}

/**
 * Um ponto a cada `passo` metros da beira d'água, 0,8 m para dentro da terra, virado para a água.
 * `andavel` filtra os pontos onde uma pessoa consegue ficar (calçada, cais).
 */
export function mirantesDaOrla(mapa: Mapa, andavel: (x: number, z: number) => boolean, passo = 9): Lugar[] {
  const [xa, za, xb, zb] = mapa.limites ?? [-Infinity, -Infinity, Infinity, Infinity];
  const terras = (mapa.terra ?? []) as Ponto[][];
  const naTerra = (p: Ponto) => terras.some((t) => dentro(p, t));
  const saida: Lugar[] = [];
  for (const t of terras) {
    let resto = 0;
    for (let i = 0; i < t.length; i++) {
      const a = t[i], b = t[(i + 1) % t.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], comp = Math.hypot(dx, dz);
      if (comp < 0.01) continue;
      const ux = dx / comp, uz = dz / comp;
      for (let s = resto; s < comp; s += passo) {
        const x = a[0] + ux * s, z = a[1] + uz * s;
        if (x < xa + 8 || x > xb - 8 || z < za + 8 || z > zb - 8) continue;
        // normal que aponta para a água: o lado que não é terra
        let nx = uz, nz = -ux;
        if (naTerra([x + nx * 2, z + nz * 2])) { nx = -nx; nz = -nz; }
        if (naTerra([x + nx * 2, z + nz * 2])) continue; // terra dos dois lados: não é beira d'água
        const px = x - nx * 0.8, pz = z - nz * 0.8;
        if (!andavel(px, pz)) continue;
        saida.push({ id: `mirante${saida.length}`, tipo: 'mirante', nome: 'Baía de Guanabara', x: px, z: pz, rumo: Math.atan2(nx, nz) });
      }
      resto = (resto - comp) % passo;
      if (resto < 0) resto += passo;
    }
  }
  return saida;
}
