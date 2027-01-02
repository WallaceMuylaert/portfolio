// Instâncias com quantidade que muda (chuva, fumaça, pombos): no three r170 com WebGPU, as
// matrizes das instâncias vão num vetor do tamanho que `count` tinha quando o shader foi
// montado (veja three/src/nodes/accessors/InstanceNode.js). Se a malha começa com `count` 0,
// o vetor fica com 1 posição e todas as instâncias desenham a primeira, parada. Aqui o
// `count` fica sempre no máximo e quem não está em uso vira uma matriz de escala zero (some).
import { Matrix4, type InstancedMesh } from 'three';

const ZERO = new Matrix4().makeScale(0, 0, 0);

export class Instancias {
  readonly max: number;
  private usadas: number;

  readonly malha: InstancedMesh;

  constructor(malha: InstancedMesh) {
    this.malha = malha;
    this.max = malha.instanceMatrix.count;
    malha.count = this.max;
    for (let i = 0; i < this.max; i++) malha.setMatrixAt(i, ZERO);
    this.usadas = 0;
    malha.instanceMatrix.needsUpdate = true;
  }

  /** só as `n` primeiras aparecem (as de `n` para a frente somem); chamar depois de escrever as matrizes */
  usar(n: number) {
    n = Math.max(0, Math.min(this.max, n));
    for (let i = n; i < this.usadas; i++) this.malha.setMatrixAt(i, ZERO);
    this.usadas = n;
    this.malha.count = this.max;
    this.malha.visible = n > 0;
    this.malha.instanceMatrix.needsUpdate = true;
    if (this.malha.instanceColor) this.malha.instanceColor.needsUpdate = true;
  }

  get emUso() { return this.usadas; }
}
