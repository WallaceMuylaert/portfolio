// Chuva desenhada: risquinhos instanciados numa caixa em volta da câmera, caindo inclinados
// pelo vento e voltando ao topo, e respingos (anéis que abrem no chão). A quantidade
// acompanha a força da chuva. Duas malhas, duas chamadas de desenho no total.
import { BoxGeometry, InstancedMesh, MeshBasicMaterial, Object3D, RingGeometry } from 'three';
import { Instancias } from '../motor/instancias.ts';

const CAIXA = 26, ALTURA = 16, VELOCIDADE = 15;

export class VisualChuva {
  readonly malha: InstancedMesh;
  readonly respingos: InstancedMesh;
  private pos: Float32Array;
  private resp: Float32Array; // x, z, idade
  private tmp = new Object3D();
  private max: number;
  private maxResp: number;
  private vento = 0.18;
  private gotas!: Instancias;
  private resps!: Instancias;

  constructor(max: number) {
    this.max = max;
    // gota alongada pelo movimento (o olho vê um risco): larga o bastante para aparecer no celular
    this.malha = new InstancedMesh(new BoxGeometry(0.022, 0.75, 0.022), new MeshBasicMaterial({ color: '#e4ecf5', transparent: true, opacity: 0.55, depthWrite: false, fog: false }), max);
    this.malha.frustumCulled = false;
    this.gotas = new Instancias(this.malha);
    this.malha.renderOrder = 5;
    this.pos = new Float32Array(max * 3);
    for (let i = 0; i < max; i++) { this.pos[i * 3] = Math.random() * CAIXA - CAIXA / 2; this.pos[i * 3 + 1] = Math.random() * ALTURA; this.pos[i * 3 + 2] = Math.random() * CAIXA - CAIXA / 2; }
    this.maxResp = Math.floor(max / 6);
    const anel = new RingGeometry(0.05, 0.08, 10);
    anel.rotateX(-Math.PI / 2);
    this.respingos = new InstancedMesh(anel, new MeshBasicMaterial({ color: '#f2f6fa', transparent: true, opacity: 0.45, depthWrite: false }), this.maxResp);
    this.respingos.frustumCulled = false;
    this.resps = new Instancias(this.respingos);
    this.resp = new Float32Array(this.maxResp * 3);
    for (let i = 0; i < this.maxResp; i++) this.resp[i * 3 + 2] = Math.random() * 0.35;
  }

  /** `chaoY`: altura do chão perto da câmera (onde os respingos aparecem) */
  atualizar(dt: number, intensidade: number, cx: number, cy: number, cz: number, chaoY = cy - 2) {
    const n = Math.floor(this.max * Math.min(1, intensidade));
    const nr = Math.floor(this.maxResp * Math.min(1, intensidade));
    if (!n) { this.gotas.usar(0); this.resps.usar(0); return; }
    const meia = CAIXA / 2;
    for (let i = 0; i < n; i++) {
      let y = this.pos[i * 3 + 1] - VELOCIDADE * dt;
      if (y < 0) y += ALTURA;
      this.pos[i * 3 + 1] = y;
      // a caixa acompanha a câmera: cada gota fica num lugar fixo do mundo e só "dá a volta"
      const x = ((this.pos[i * 3] + y * this.vento - cx) % CAIXA + CAIXA * 1.5) % CAIXA - meia + cx;
      const z = ((this.pos[i * 3 + 2] - cz) % CAIXA + CAIXA * 1.5) % CAIXA - meia + cz;
      this.tmp.position.set(x, cy - 7 + y, z);
      this.tmp.rotation.set(0, 0, -this.vento * 0.9);
      this.tmp.scale.setScalar(1);
      this.tmp.updateMatrix();
      this.malha.setMatrixAt(i, this.tmp.matrix);
    }
    this.gotas.usar(n);
    // respingos: nascem num ponto aleatório perto, abrem em 0,35 s e somem
    for (let i = 0; i < nr; i++) {
      let idade = this.resp[i * 3 + 2] + dt;
      if (idade > 0.35) {
        idade = 0;
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 12;
        this.resp[i * 3] = cx + Math.sin(a) * r; this.resp[i * 3 + 1] = cz + Math.cos(a) * r;
      }
      this.resp[i * 3 + 2] = idade;
      this.tmp.position.set(this.resp[i * 3], chaoY + 0.03, this.resp[i * 3 + 1]);
      this.tmp.rotation.set(0, 0, 0);
      this.tmp.scale.setScalar(0.3 + idade * 5);
      this.tmp.updateMatrix();
      this.respingos.setMatrixAt(i, this.tmp.matrix);
    }
    this.resps.usar(nr);
  }
}
