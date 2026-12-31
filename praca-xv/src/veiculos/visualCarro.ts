// Carro desenhado por código: carroceria, cabine com vidro, faróis e rodas que giram e esterçam.
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ModeloCarro } from './fisicaCarro.ts';

export const CORES_CARRO = ['#c9ccd1', '#1f2124', '#f4f4f4', '#8b1e22', '#1e3f73', '#5b6168', '#2d5a3c', '#b38b3a', '#6b2c56'];
const vidro = new MeshStandardMaterial({ color: '#1c2a33', roughness: 0.1, metalness: 0.4 });
const pneu = new MeshStandardMaterial({ color: '#151515', roughness: 0.9 });
const roda = new MeshStandardMaterial({ color: '#9ca0a6', roughness: 0.4, metalness: 0.7 });
const farol = new MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff2c4', emissiveIntensity: 0.4 });
const lanterna = new MeshStandardMaterial({ color: '#8a1010', emissive: '#ff2a1a', emissiveIntensity: 0.3 });

export class VisualCarro {
  readonly raiz = new Group();
  /** a carroceria balança sobre as rodas (inclina nas curvas, afunda na freada) */
  readonly carroceria = new Group();
  readonly rodas: Group[] = [];
  private rolagem = 0;
  private arfagem = 0;
  readonly lanternas = lanterna.clone();
  private pintura: MeshStandardMaterial;
  private giro = 0;

  constructor(m: ModeloCarro, cor: string, taxi = false) {
    const [mx, my, mz] = m.meio;
    this.pintura = new MeshStandardMaterial({ color: taxi ? '#f2c318' : cor, roughness: 0.35, metalness: 0.5 });
    const alto = m.nome === 'utilitário';
    const baixo = new BoxGeometry(mx * 2, my * 1.1, mz * 2).translate(0, -my * 0.15, 0);
    const capo = new BoxGeometry(mx * 1.96, my * 0.25, mz * 0.7).translate(0, my * 0.48, mz * 0.62);
    const porta = new BoxGeometry(mx * 1.96, my * 0.25, mz * 0.5).translate(0, my * 0.48, -mz * 0.72);
    const corpo = new Mesh(mergeGeometries([baixo, capo, porta]), this.pintura);
    corpo.castShadow = true;
    this.raiz.add(this.carroceria);
    this.carroceria.add(corpo);
    // cabine: vidro com teto na cor do carro
    const cab = alto ? [mx * 1.86, my * 1.1, mz * 1.4, -mz * 0.12] : [mx * 1.78, my * 0.95, mz * 1.0, -mz * 0.08];
    const vid = new Mesh(new BoxGeometry(cab[0], cab[1], cab[2]).translate(0, my * 0.6 + cab[1] / 2, cab[3]), vidro);
    const teto = new Mesh(new BoxGeometry(cab[0] * 1.02, 0.06, cab[2] * 0.92).translate(0, my * 0.6 + cab[1] + 0.03, cab[3]), this.pintura);
    vid.castShadow = teto.castShadow = true;
    this.carroceria.add(vid, teto);
    if (taxi) {
      // táxi do Rio: amarelo com faixa azul e luminoso no teto
      const faixa = new Mesh(new BoxGeometry(mx * 2.02, 0.14, mz * 1.6).translate(0, my * 0.1, 0), new MeshStandardMaterial({ color: '#1f4fa3', roughness: 0.5 }));
      const lum = new Mesh(new BoxGeometry(0.5, 0.14, 0.2).translate(0, my * 0.6 + cab[1] + 0.13, cab[3]), new MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6c0', emissiveIntensity: 0.5 }));
      this.carroceria.add(faixa, lum);
    }
    for (const lado of [1, -1]) {
      this.carroceria.add(new Mesh(new BoxGeometry(0.3, 0.12, 0.05).translate(lado * (mx - 0.25), my * 0.2, mz + 0.01), farol));
      this.carroceria.add(new Mesh(new BoxGeometry(0.3, 0.12, 0.05).translate(lado * (mx - 0.25), my * 0.25, -mz - 0.01), this.lanternas));
    }
    const geoPneu = new CylinderGeometry(m.rodaRaio, m.rodaRaio, 0.24, 14).rotateZ(Math.PI / 2);
    const geoAro = new CylinderGeometry(m.rodaRaio * 0.6, m.rodaRaio * 0.6, 0.26, 8).rotateZ(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const g = new Group();
      const gir = new Group();
      gir.add(new Mesh(geoPneu, pneu), new Mesh(geoAro, roda));
      gir.children.forEach((c) => (c.castShadow = true));
      g.add(gir);
      this.rodas.push(g);
      this.raiz.add(g);
    }
  }

  /**
   * posições das rodas vêm da física (suspensão de verdade), giro pela velocidade.
   * `rodas(i)` devolve [x, y, z] no espaço do carro.
   */
  atualizar(dt: number, velocidade: number, esterco: number, raio: number, rodas: (i: number) => [number, number, number], freando: boolean, acelLateral = 0, acelFrente = 0) {
    this.giro += (velocidade / raio) * dt;
    // balanço visual da carroceria pela aceleração (mola-amortecedor simples)
    const alvoRol = Math.max(-0.07, Math.min(0.07, acelLateral * 0.009));
    const alvoArf = Math.max(-0.05, Math.min(0.05, -acelFrente * 0.006));
    this.rolagem += (alvoRol - this.rolagem) * Math.min(1, dt * 6);
    this.arfagem += (alvoArf - this.arfagem) * Math.min(1, dt * 6);
    this.carroceria.rotation.set(this.arfagem, 0, this.rolagem);
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = rodas(i);
      const r = this.rodas[i];
      r.position.set(x, y, z);
      r.rotation.y = i < 2 ? esterco : 0;
      r.children[0].rotation.x = this.giro;
    }
    this.lanternas.emissiveIntensity = freando ? 2.5 : 0.3;
  }

  /** amassado: escurece a pintura conforme o dano */
  danificar(dano: number) {
    this.pintura.roughness = 0.35 + dano * 0.5;
    this.pintura.metalness = 0.5 * (1 - dano);
  }
}
