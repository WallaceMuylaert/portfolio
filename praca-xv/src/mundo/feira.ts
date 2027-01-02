// Barracas da feira de antiguidades: toldo listrado, mesa e coisas antigas em cima.
// Desenho próprio, montado em código (nada de modelo de terceiros).
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { Lugar } from './tipos.ts';

const CORES = ['#c8553d', '#2f7f6f', '#d9a441', '#4a6fa5', '#8c5a9e'];
const madeira = new MeshStandardMaterial({ color: '#7a5636', roughness: 0.8 });
const ferro = new MeshStandardMaterial({ color: '#555', roughness: 0.6, metalness: 0.5 });
const pano = new MeshStandardMaterial({ color: '#efe6d0', roughness: 0.9 });
const coisas = ['#3b2f2f', '#b08d57', '#6b8e9e', '#a14a3b', '#d6c7a1'].map((c) => new MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.2 }));

export function desenharBarraca(b: Lugar, i: number): Group {
  const g = new Group();
  const add = (geo: BoxGeometry | CylinderGeometry, mat: MeshStandardMaterial, x: number, y: number, z: number) => {
    const m = new Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  for (const [x, z] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) add(new CylinderGeometry(0.03, 0.03, 2.3, 6), ferro, x, 1.15, z);
  // toldo listrado (duas cores alternadas)
  const cor = new MeshStandardMaterial({ color: CORES[i % CORES.length], roughness: 0.8 });
  for (let k = 0; k < 6; k++) add(new BoxGeometry(0.4, 0.04, 1.9), k % 2 ? pano : cor, -1.0 + k * 0.4, 2.32, 0);
  // mesa com toalha e objetos antigos
  add(new BoxGeometry(2.0, 0.06, 1.0), madeira, 0, 0.78, 0.15);
  add(new BoxGeometry(2.02, 0.45, 0.02), pano, 0, 0.56, 0.66);
  for (let k = 0; k < 5; k++) {
    const h = 0.08 + ((i * 7 + k * 3) % 5) * 0.05;
    add(new BoxGeometry(0.22, h, 0.18), coisas[(i + k) % coisas.length], -0.8 + k * 0.4, 0.81 + h / 2, 0.15 + ((k % 2) - 0.5) * 0.3);
  }
  g.position.set(b.x, 0.05, b.z);
  g.rotation.y = b.rumo ?? 0;
  return g;
}
