// Chuva desenhada: risquinhos instanciados numa caixa em volta da câmera, caindo e voltando
// ao topo. A quantidade acompanha a força da chuva; uma malha só, uma chamada de desenho.
import { BoxGeometry, InstancedMesh, MeshBasicMaterial, Object3D } from 'three';

export class VisualChuva {
  readonly malha: InstancedMesh;
  private pos: Float32Array;
  private tmp = new Object3D();
  private max: number;

  constructor(max: number) {
    this.max = max;
    this.malha = new InstancedMesh(new BoxGeometry(0.012, 0.55, 0.012), new MeshBasicMaterial({ color: '#cfd9e6', transparent: true, opacity: 0.45, depthWrite: false }), max);
    this.malha.frustumCulled = false;
    this.malha.count = 0;
    this.pos = new Float32Array(max * 3);
    for (let i = 0; i < max; i++) { this.pos[i * 3] = Math.random() * 40 - 20; this.pos[i * 3 + 1] = Math.random() * 18; this.pos[i * 3 + 2] = Math.random() * 40 - 20; }
  }

  atualizar(dt: number, intensidade: number, cx: number, cy: number, cz: number) {
    const n = Math.floor(this.max * Math.min(1, intensidade));
    this.malha.count = n;
    this.malha.visible = n > 0;
    if (!n) return;
    for (let i = 0; i < n; i++) {
      let y = this.pos[i * 3 + 1] - 13 * dt;
      if (y < 0) y += 18;
      this.pos[i * 3 + 1] = y;
      // a caixa acompanha a câmera (cada gota fica no mesmo lugar relativo, sem "pular" junto)
      const x = ((this.pos[i * 3] - cx) % 40 + 60) % 40 - 20 + cx, z = ((this.pos[i * 3 + 2] - cz) % 40 + 60) % 40 - 20 + cz;
      this.tmp.position.set(x, cy - 6 + y, z);
      this.tmp.rotation.set(0.12, 0, 0);
      this.tmp.updateMatrix();
      this.malha.setMatrixAt(i, this.tmp.matrix);
    }
    this.malha.instanceMatrix.needsUpdate = true;
  }
}
