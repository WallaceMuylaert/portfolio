// Corpo físico das pessoas da rua: uma cápsula cinemática para cada uma das mais próximas do
// jogador. Ela barra o jogador (não dá para atravessar ninguém) e diz em quem ele esbarrou.
// Só as mais perto ganham corpo: as de longe não encostam no jogador, e assim a física fica leve.
import type { Collider, RigidBody, World } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';

export interface PessoaFisica { eid: number; x: number; y: number; z: number; deitada: boolean }

export class CorposFisicos {
  private corpos: RigidBody[] = [];
  private colisores: Collider[] = [];
  private dono: number[] = [];
  private porColisor = new Map<number, number>();
  private raioAlcance: number;

  private fisica: World;
  constructor(R: Rapier, fisica: World, quantos = 24, raioAlcance = 22) {
    this.fisica = fisica;
    this.raioAlcance = raioAlcance;
    for (let i = 0; i < quantos; i++) {
      const b = fisica.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50 - i * 3, 0));
      // um pouco mais fina que o jogador: os ombros se tocam, ninguém entra em ninguém
      const c = fisica.createCollider(R.ColliderDesc.capsule(0.6, 0.27).setTranslation(0, 0.87, 0).setCollisionGroups(grupos(GRUPO.NPC, GRUPO.PESSOA)), b);
      this.corpos.push(b); this.colisores.push(c); this.dono.push(-1);
    }
  }

  /** a pessoa dona deste colisor, ou -1 */
  pessoa(colisor: number) { return this.porColisor.get(colisor) ?? -1; }

  /** põe as cápsulas nas pessoas em pé mais perto de (x, z); quem está caído não barra */
  atualizar(pessoas: PessoaFisica[], x: number, z: number) {
    const perto = pessoas
      .filter((p) => !p.deitada && Math.abs(p.x - x) < this.raioAlcance && Math.abs(p.z - z) < this.raioAlcance)
      .map((p) => ({ p, d: (p.x - x) ** 2 + (p.z - z) ** 2 }))
      .sort((a, b) => a.d - b.d);
    this.porColisor.clear();
    let teleportou = false;
    for (let i = 0; i < this.corpos.length; i++) {
      const p = perto[i]?.p;
      if (p) {
        this.corpos[i].setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
        // trocou de dono: teleporta (sem "varrer" o caminho entre as duas pessoas)
        if (this.dono[i] !== p.eid) { this.corpos[i].setTranslation({ x: p.x, y: p.y, z: p.z }, false); teleportou = true; }
        this.dono[i] = p.eid;
        this.porColisor.set(this.colisores[i].handle, p.eid);
      } else if (this.dono[i] !== -1) {
        this.corpos[i].setTranslation({ x: 0, y: -50 - i * 3, z: 0 }, false);
        this.dono[i] = -1; teleportou = true;
      }
    }
    // a cápsula que trocou de dono já está no lugar novo para as consultas deste passo
    // (o jogador não esbarra no "fantasma" de quem já caiu)
    if (teleportou) this.fisica.propagateModifiedBodyPositionsToColliders();
  }
}
