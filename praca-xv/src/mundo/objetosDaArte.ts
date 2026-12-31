// Objetos de usar que vêm da arte 3D: a arte de cada bloco junta as peças pelo material
// (todos os orelhões do bloco numa malha "orelhao", por exemplo). Aqui separamos de volta
// cada objeto pelos vértices que ficam juntos e devolvemos onde ele está e o tamanho.
// Quando o mapa crescer, cada bloco que chega traz os seus objetos sem nenhum cadastro à mão.
import { Vector3, type Mesh, type Object3D } from 'three';
import type { Lugar, TipoLugar } from './tipos.ts';

/** material da arte → tipo de lugar que dá para usar */
export const OBJETOS_DA_ARTE: Record<string, TipoLugar> = { orelhao: 'orelhao', banca: 'banca' };

const CELULA = 1;

export function objetosDaArte(raiz: Object3D, prefixo: string): Lugar[] {
  raiz.updateMatrixWorld(true);
  const saida: Lugar[] = [];
  // um mesmo material pode vir em várias malhas: junta os vértices de todas por tipo
  const porTipo = new Map<TipoLugar, Map<string, { x0: number; x1: number; z0: number; z1: number }>>();
  raiz.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const tipo = OBJETOS_DA_ARTE[m.name.replace(/__.*$/, '').replace(/_\d+$/, '')];
    if (!tipo) return;
    const pos = m.geometry.getAttribute('position');
    // células cobertas pela malha; células vizinhas formam um objeto
    if (!porTipo.has(tipo)) porTipo.set(tipo, new Map());
    const celulas = porTipo.get(tipo)!;
    // cada triângulo marca as células que cobre (não só os cantos: uma caixa grande só tem vértice nos cantos)
    const idx = m.geometry.getIndex();
    const nTri = (idx ? idx.count : pos.count) / 3;
    const tri = [new Vector3(), new Vector3(), new Vector3()];
    for (let t = 0; t < nTri; t++) {
      for (let k = 0; k < 3; k++) tri[k].fromBufferAttribute(pos, idx ? idx.getX(t * 3 + k) : t * 3 + k).applyMatrix4(m.matrixWorld);
      const x0 = Math.min(tri[0].x, tri[1].x, tri[2].x), x1 = Math.max(tri[0].x, tri[1].x, tri[2].x);
      const z0 = Math.min(tri[0].z, tri[1].z, tri[2].z), z1 = Math.max(tri[0].z, tri[1].z, tri[2].z);
      if (x1 - x0 > 12 || z1 - z0 > 12) continue; // triângulo enorme não é objeto de rua
      for (let cx = Math.floor(x0 / CELULA); cx <= Math.floor(x1 / CELULA); cx++) for (let cz = Math.floor(z0 / CELULA); cz <= Math.floor(z1 / CELULA); cz++) {
        const k = `${cx},${cz}`;
        const c = celulas.get(k);
        const ax = Math.max(x0, cx * CELULA), bx = Math.min(x1, (cx + 1) * CELULA), az = Math.max(z0, cz * CELULA), bz = Math.min(z1, (cz + 1) * CELULA);
        if (c) { c.x0 = Math.min(c.x0, ax); c.x1 = Math.max(c.x1, bx); c.z0 = Math.min(c.z0, az); c.z1 = Math.max(c.z1, bz); }
        else celulas.set(k, { x0: ax, x1: bx, z0: az, z1: bz });
      }
    }
  });
  for (const [tipo, celulas] of porTipo) {
    const visto = new Set<string>();
    for (const k of celulas.keys()) {
      if (visto.has(k)) continue;
      const fila = [k]; visto.add(k);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      while (fila.length) {
        const atual = fila.pop()!;
        const c = celulas.get(atual)!;
        x0 = Math.min(x0, c.x0); x1 = Math.max(x1, c.x1); z0 = Math.min(z0, c.z0); z1 = Math.max(z1, c.z1);
        const [cx, cz] = atual.split(',').map(Number);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
          const n = `${cx + dx},${cz + dz}`;
          if (!visto.has(n) && celulas.has(n)) { visto.add(n); fila.push(n); }
        }
      }
      saida.push({ id: `${prefixo}:${tipo}:${saida.length}`, tipo, x: (x0 + x1) / 2, z: (z0 + z1) / 2, meio: [Math.max(0.15, (x1 - x0) / 2), Math.max(0.15, (z1 - z0) / 2)] });
    }
  }
  return saida;
}
