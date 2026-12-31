// Colisão tirada da própria arte: cada bloco 3D vira uma malha de triângulos para a física.
// Assim o que se vê é o que bate: troncos, escadarias, meio-fios, grades, bancos, estátuas,
// paredes. Ficam de fora só as folhas das copas e pinturas no chão (faixas), que não são obstáculo.
import { Mesh, Vector3, type Object3D } from 'three';

/** partes da arte que não viram colisão */
const SEM_COLISAO = /^(folha|faixa|sinal_|luz)/;

export interface MalhaColisao { vertices: Float32Array; indices: Uint32Array }

export function malhaDeColisao(raiz: Object3D): MalhaColisao {
  raiz.updateMatrixWorld(true);
  const pos: number[] = [], idx: number[] = [];
  const v = new Vector3();
  raiz.traverse((o) => {
    if (!(o instanceof Mesh) || SEM_COLISAO.test(o.name)) return;
    const g = o.geometry, p = g.getAttribute('position');
    if (!p) return;
    const base = pos.length / 3;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); }
    const ind = g.getIndex();
    if (ind) for (let i = 0; i < ind.count; i++) idx.push(ind.getX(i) + base);
    else for (let i = 0; i < p.count; i++) idx.push(i + base);
  });
  return { vertices: new Float32Array(pos), indices: new Uint32Array(idx) };
}
