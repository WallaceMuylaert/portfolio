// Câmera em terceira pessoa: gira em volta do alvo, segue com suavidade e não atravessa
// paredes (um raio da física vai do alvo até a câmera e a aproxima se bater em algo).
import { PerspectiveCamera, Vector3 } from 'three';
import type { World } from '@dimforge/rapier3d-compat';
import type { Rapier } from './fisica.ts';
import { GRUPO, grupos } from './fisica.ts';

export class CameraSeguir {
  readonly camera: PerspectiveCamera;
  yaw = Math.PI;
  pitch = 0.32;
  distancia = 4.3;
  altura = 1.55;
  private alvo = new Vector3();
  private atual = new Vector3();
  private R: Rapier;
  private fisica: World;
  /** quando o jogador não mexe na câmera, ela volta devagar para trás dele */
  private paradoHa = 0;

  constructor(R: Rapier, fisica: World, aspecto: number) {
    this.R = R; this.fisica = fisica;
    this.camera = new PerspectiveCamera(60, aspecto, 0.15, 1200);
  }

  atualizar(dt: number, x: number, y: number, z: number, rumoAlvo: number, olharX: number, olharY: number, noCarro: boolean, velocidade: number, meioComprimento = 0) {
    this.yaw += olharX;
    this.pitch = Math.max(-0.25, Math.min(1.25, this.pitch - olharY));
    const mexeu = olharX !== 0 || olharY !== 0;
    this.paradoHa = mexeu ? 0 : this.paradoHa + dt;
    // andando ou dirigindo sem mexer na câmera, ela volta sozinha para trás (mais rápido no carro)
    const atras = noCarro ? Math.abs(velocidade) > 2 && this.paradoHa > 1.0 : velocidade > 1.5 && this.paradoHa > 1.6;
    if (atras) {
      let d = rumoAlvo + Math.PI - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      // de frente para a câmera (vindo na direção dela) não gira: evita a câmera dar voltas
      if (Math.abs(d) < 2.4) this.yaw += d * Math.min(1, dt * (noCarro ? 2.4 : 0.9));
      this.pitch += ((noCarro ? 0.2 : 0.28) - this.pitch) * Math.min(1, dt * 1.2);
    }
    // um pouco mais de campo de visão em alta velocidade: dá sensação de velocidade
    const fov = 60 + Math.min(14, Math.max(0, Math.abs(velocidade) - 3) * (noCarro ? 0.35 : 1.6));
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 3); this.camera.updateProjectionMatrix(); }
    // no carro a câmera se afasta com a velocidade e com o tamanho do veículo (o ônibus pede mais distância)
    const dist = noCarro ? Math.max(4.2, 2.4 + meioComprimento * 2) + Math.min(3, Math.abs(velocidade) * 0.07) : this.distancia;
    const alt = noCarro ? 1.7 : this.altura;
    this.alvo.set(x, y + alt, z);
    const dx = Math.sin(this.yaw) * Math.cos(this.pitch), dy = Math.sin(this.pitch), dz = Math.cos(this.yaw) * Math.cos(this.pitch);
    // raio da cabeça até a câmera: se bater num prédio, aproxima
    const raio = new this.R.Ray({ x: this.alvo.x, y: this.alvo.y, z: this.alvo.z }, { x: dx, y: dy, z: dz });
    const hit = this.fisica.castRay(raio, dist, true, undefined, grupos(GRUPO.SENSOR, GRUPO.PREDIO | GRUPO.CHAO));
    const d = hit ? Math.max(0.8, hit.timeOfImpact - 0.3) : dist;
    const desejada = new Vector3(this.alvo.x + dx * d, Math.max(0.4, this.alvo.y + dy * d), this.alvo.z + dz * d);
    if (this.atual.lengthSq() === 0) this.atual.copy(desejada);
    // mola amortecida: segue firme mas sem tremer
    this.atual.lerp(desejada, 1 - Math.exp(-dt * (noCarro ? 9 : 14)));
    this.camera.position.copy(this.atual);
    this.camera.lookAt(this.alvo);
  }

  /** direção "para a frente" da câmera no chão (para o movimento a pé ser relativo à câmera) */
  frente(): [number, number] { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
}
