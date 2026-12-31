// Semáforos desenhados: poste com braço e caixa de três luzes no canto direito de cada faixa
// que chega a um cruzamento com sinal. Desenho próprio, todo instanciado: poste, caixa e
// lâmpadas são três malhas (três chamadas de desenho para o mapa inteiro). A cor de cada
// lâmpada muda pela luz da vez (acesa forte, apagada escura).
import { BoxGeometry, Color, CylinderGeometry, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, SphereGeometry } from 'three';
import type { Semaforos, Luz } from './semaforos.ts';

const ACESA: Record<Luz, Color> = { vermelho: new Color('#ff2a1a'), amarelo: new Color('#ffb400'), verde: new Color('#1bff6a') };
const APAGADA: Record<Luz, Color> = { vermelho: new Color('#3a0f0c'), amarelo: new Color('#3a2a08'), verde: new Color('#0c2e18') };
const ORDEM: Luz[] = ['vermelho', 'amarelo', 'verde'];

export class VisualSemaforos {
  readonly postes: InstancedMesh;
  readonly caixas: InstancedMesh;
  readonly lampadas: InstancedMesh;
  private cabecas: { cruz: number; grupo: 0 | 1 }[] = [];
  private ultima: Luz[] = [];

  constructor(sem: Semaforos, alturaChao: (x: number, z: number) => number) {
    const total = [...sem.cruzamentos.values()].reduce((n, c) => n + c.chegadas.length, 0);
    const metal = new MeshStandardMaterial({ color: '#2f3437', roughness: 0.5, metalness: 0.6 });
    this.postes = new InstancedMesh(new CylinderGeometry(0.07, 0.09, 3.6, 6).translate(0, 1.8, 0), metal, total);
    this.caixas = new InstancedMesh(new BoxGeometry(0.34, 1.0, 0.26), new MeshStandardMaterial({ color: '#1c1f21', roughness: 0.6 }), total);
    this.lampadas = new InstancedMesh(new SphereGeometry(0.1, 8, 6), new MeshBasicMaterial({ color: '#ffffff' }), total * 3);
    const o = new Object3D();
    let i = 0;
    for (const c of sem.cruzamentos.values()) {
      for (const ch of c.chegadas) {
        // canto direito de quem chega, um pouco antes da faixa de retenção
        const rx = -ch.dz, rz = ch.dx;
        const x = ch.x + rx * 3.4 - ch.dx * 0.5, z = ch.z + rz * 3.4 - ch.dz * 0.5;
        const y = alturaChao(x, z);
        const rumo = Math.atan2(-ch.dx, -ch.dz); // a frente da caixa olha para o carro
        o.position.set(x, y, z); o.rotation.set(0, rumo, 0); o.scale.set(1, 1, 1); o.updateMatrix();
        this.postes.setMatrixAt(i, o.matrix);
        o.position.set(x, y + 3.3, z); o.updateMatrix();
        this.caixas.setMatrixAt(i, o.matrix);
        for (let k = 0; k < 3; k++) {
          o.position.set(x + Math.sin(rumo) * 0.14, y + 3.62 - k * 0.31, z + Math.cos(rumo) * 0.14); o.updateMatrix();
          this.lampadas.setMatrixAt(i * 3 + k, o.matrix);
          this.lampadas.setColorAt(i * 3 + k, APAGADA[ORDEM[k]]);
        }
        this.cabecas.push({ cruz: c.no, grupo: ch.grupo });
        i++;
      }
    }
    for (const m of [this.postes, this.caixas]) { m.castShadow = true; m.computeBoundingSphere(); }
    this.lampadas.computeBoundingSphere();
  }

  atualizar(sem: Semaforos) {
    let mudou = false;
    this.cabecas.forEach((h, i) => {
      const c = sem.cruzamentos.get(h.cruz);
      if (!c) return;
      const luz = sem.luzGrupo(c, h.grupo).luz;
      if (this.ultima[i] === luz) return;
      this.ultima[i] = luz; mudou = true;
      for (let k = 0; k < 3; k++) this.lampadas.setColorAt(i * 3 + k, ORDEM[k] === luz ? ACESA[luz] : APAGADA[ORDEM[k]]);
    });
    if (mudou && this.lampadas.instanceColor) this.lampadas.instanceColor.needsUpdate = true;
  }
}
