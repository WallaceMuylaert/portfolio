// Desenho dos pombos: duas malhas instanciadas (corpo e asas), um desenho por bando inteiro.
// Feito em código, cinza-azulado com pescoço mais escuro; as asas batem quando voam.
import { BoxGeometry, Group, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry } from 'three';
import { Instancias } from '../motor/instancias.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Bando } from './pombos.ts';

export class VisualPombos {
  readonly grupo = new Group();
  private corpo: InstancedMesh;
  private asas: InstancedMesh;
  private instCorpo: Instancias;
  private instAsas: Instancias;
  private tmp = new Object3D();
  private t = 0;

  constructor(total: number) {
    const corpo = new SphereGeometry(0.11, 8, 6).scale(0.8, 0.75, 1.35).translate(0, 0.13, 0);
    const cabeca = new SphereGeometry(0.055, 6, 5).translate(0, 0.25, 0.13);
    const bico = new BoxGeometry(0.02, 0.02, 0.05).translate(0, 0.245, 0.2);
    const rabo = new BoxGeometry(0.09, 0.015, 0.12).translate(0, 0.13, -0.17);
    this.corpo = new InstancedMesh(mergeGeometries([corpo, cabeca, bico, rabo]), new MeshStandardMaterial({ color: '#7d8590', roughness: 0.8 }), total);
    const asa = new BoxGeometry(0.42, 0.012, 0.13).translate(0, 0, 0);
    this.asas = new InstancedMesh(asa, new MeshStandardMaterial({ color: '#5f6670', roughness: 0.85 }), total);
    this.corpo.castShadow = true;
    this.instCorpo = new Instancias(this.corpo); this.instAsas = new Instancias(this.asas);
    this.grupo.add(this.corpo, this.asas);
  }

  atualizar(dt: number, bandos: Bando[]) {
    this.t += dt;
    let i = 0;
    for (const b of bandos) for (const p of b.pombos) {
      const voa = p.estado === 'voando' && p.y > 0.05;
      // no chão: balança a cabeça para bicar
      const bica = voa ? 0 : Math.max(0, Math.sin(this.t * 7 + i * 1.7)) * 0.25;
      this.tmp.position.set(p.x, p.y, p.z);
      this.tmp.rotation.set(bica, p.rumo, 0, 'YXZ');
      this.tmp.scale.setScalar(1);
      this.tmp.updateMatrix();
      this.corpo.setMatrixAt(i, this.tmp.matrix);
      // asas: fechadas no chão, batendo no ar
      const bate = voa ? Math.sin(this.t * 22 + i) * 0.9 : 0;
      this.tmp.position.set(p.x, p.y + 0.17, p.z);
      this.tmp.rotation.set(0, p.rumo, bate, 'YXZ');
      this.tmp.scale.set(voa ? 1 : 0.45, 1, 1);
      this.tmp.updateMatrix();
      this.asas.setMatrixAt(i, this.tmp.matrix);
      i++;
    }
    this.instCorpo.usar(i); this.instAsas.usar(i);
  }
}
