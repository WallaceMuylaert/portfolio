// Monta o mundo a partir do mapa: chão, ruas, prédios, água e objetos (cena 3D),
// as paredes para a física (Rapier) e a grade de navegação dos pedestres.
// O mapa pode vir de qualquer fonte (esboço, OpenStreetMap ou o mapa de outro jogo),
// desde que esteja no formato de tipos.ts; a arte 3D de verdade pode substituir estas
// formas depois sem mudar a lógica do jogo.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group,
  IcosahedronGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry,
  RepeatWrapping, ShapeGeometry, Shape, SRGBColorSpace, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { World } from '@dimforge/rapier3d-compat';
import type { Rapier } from '../motor/fisica.ts';
import { GRUPO, grupos } from '../motor/fisica.ts';
import type { Lugar, Mapa, Ponto } from './tipos.ts';
import type { Grade } from './grade.ts';
import { montarNavegacao } from './navegacao.ts';
import { montarRede, type Rede } from './rede.ts';
import { deslocar, pontoNaLinha, comprimento } from './geo.ts';

export interface MundoMontado {
  grupo: Group;
  grade: Grade;
  rede: Rede;
  /** destinos dos pedestres (inclui pontos de passeio gerados na praça) */
  destinos: Lugar[];
  /** faixas de pedestre: centro e direção da rua, para os carros darem preferência */
  faixasPedestre: { x: number; z: number; dx: number; dz: number; largura: number }[];
  barracas: Lugar[];
  postes: Mesh[];
  luzPostes: MeshStandardMaterial;
}

const FACHADAS = ['#e9e4d8', '#f2ead2', '#d9c7a1', '#c9d6cf', '#e6c7b5', '#d7dbe6', '#efe0b8', '#cfd3c8'];

export function construirMundo(mapa: Mapa, R: Rapier, fisica: World, arte = false): MundoMontado {
  const grupo = new Group();
  const [x0, z0, x1, z1] = mapa.limites;
  const rede = montarRede(mapa);
  const { grade, destinos, faixasPedestre, barracas } = montarNavegacao(mapa, rede);
  const estatico = fisica.createRigidBody(R.RigidBodyDesc.fixed());
  const paredeDesc = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, ang: number) =>
    fisica.createCollider(
      R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setRotation({ x: 0, y: Math.sin(ang / 2), z: 0, w: Math.cos(ang / 2) })
        .setCollisionGroups(grupos(GRUPO.PREDIO, GRUPO.CARRO | GRUPO.PESSOA)).setFriction(0.3),
      estatico,
    );

  // ---------- chão ----------
  const largura = x1 - x0, profundidade = z1 - z0;
  if (mapa.terra) {
    // terra firme recortada do contorno da costa, e o mar da baía embaixo
    for (const t of mapa.terra) {
      const solo = new Mesh(poligonoPlano(t, 0), new MeshStandardMaterial({ color: '#b3ab9d', roughness: 0.95 }));
      solo.receiveShadow = true;
      grupo.add(solo);
      const cais: [Ponto, Ponto][] = [];
      for (let i = 0; i < t.length; i++) {
        const a = t[i], b = t[(i + 1) % t.length];
        if (Math.max(Math.abs(a[0]), Math.abs(b[0])) > 1500 || Math.max(Math.abs(a[1]), Math.abs(b[1])) > 1500) continue;
        cais.push([a, b]);
        if (Math.min(a[0], b[0]) < x1 + 5 && Math.max(a[0], b[0]) > x0 - 5 && Math.min(a[1], b[1]) < z1 + 5 && Math.max(a[1], b[1]) > z0 - 5) {
          const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
          if (l > 0.3) paredeDesc((a[0] + b[0]) / 2, 0.6, (a[1] + b[1]) / 2, 0.3, 0.9, l / 2 + 0.2, Math.atan2(dx, dz));
        }
      }
      grupo.add(malhaCais(cais));
    }
    const mar = new Mesh(new PlaneGeometry(6000, 6000), new MeshStandardMaterial({ color: '#2b5d74', roughness: 0.12, metalness: 0.15 }));
    mar.name = 'mar';
    mar.rotation.x = -Math.PI / 2;
    mar.position.y = -0.7;
    grupo.add(mar);
  } else {
    const chao = new Mesh(new PlaneGeometry(largura + 400, profundidade + 400), new MeshStandardMaterial({ color: '#a59e92', roughness: 0.95 }));
    chao.rotation.x = -Math.PI / 2;
    chao.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    chao.receiveShadow = true;
    grupo.add(chao);
  }
  // o topo do chão fica 4 cm acima do zero, na altura das calçadas e do asfalto dos blocos 3D
  fisica.createCollider(R.ColliderDesc.cuboid(largura, 1, profundidade).setTranslation((x0 + x1) / 2, arte ? -0.96 : -1, (z0 + z1) / 2)
    .setCollisionGroups(grupos(GRUPO.CHAO, 0xffff)).setFriction(1), estatico);
  // muros invisíveis na borda do mapa
  const meio = [(x0 + x1) / 2, (z0 + z1) / 2];
  paredeDesc(meio[0], 3, z0 - 1, largura / 2 + 2, 3, 1, 0);
  paredeDesc(meio[0], 3, z1 + 1, largura / 2 + 2, 3, 1, 0);
  paredeDesc(x0 - 1, 3, meio[1], 1, 3, profundidade / 2 + 2, 0);
  paredeDesc(x1 + 1, 3, meio[1], 1, 3, profundidade / 2 + 2, 0);

  // ---------- áreas: praça (pedra portuguesa), grama, água ----------
  const pedra = new MeshStandardMaterial({ color: '#ddd5c4', roughness: 0.9, map: texturaPedraPortuguesa() });
  const grama = new MeshStandardMaterial({ color: '#5f8a45', roughness: 1 });
  const agua = new MeshStandardMaterial({ color: '#2c5f78', roughness: 0.15, metalness: 0.1 });
  for (const a of arte ? [] : mapa.areas) {
    const m = new Mesh(poligonoPlano(a.pontos, a.tipo === 'agua' ? 0.03 : a.tipo === 'grama' ? 0.018 : 0.012, a.tipo === 'praca' ? 0.12 : 0), a.tipo === 'agua' ? agua : a.tipo === 'grama' ? grama : pedra);
    m.receiveShadow = true;
    grupo.add(m);
    if (a.tipo === 'agua') {
      // mureta do cais: visual e parede para carros
      const borda = mureta(a.pontos, mapa.limites);
      for (const [p, q] of borda) {
        const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
        paredeDesc((p[0] + q[0]) / 2, 0.5, (p[1] + q[1]) / 2, 0.25, 0.5, l / 2, Math.atan2(dx, dz));
      }
      grupo.add(malhaMureta(borda));
    }
  }

  // ---------- ruas ----------
  const asfalto = new MeshStandardMaterial({ color: '#3b3c40', roughness: 0.88 });
  const geoRuas: BufferGeometry[] = [];
  const geoPedestre: BufferGeometry[] = [];
  for (const v of arte ? [] : mapa.vias) {
    if (v.tipo === 'carro') {
      geoRuas.push(faixaPlana(v.pontos, v.largura, 0.02));
    } else {
      geoPedestre.push(faixaPlana(v.pontos, v.largura, 0.016));
    }
  }
  if (!arte) for (const n of rede.nos) if (n.grau >= 3) geoRuas.push(disco(n.x, n.z, n.raio + 0.3, 0.021));
  if (geoRuas.length) addMalha(grupo, mergeGeometries(geoRuas), asfalto);
  if (geoPedestre.length) addMalha(grupo, mergeGeometries(geoPedestre), pedra);

  // faixas pintadas: linha amarela tracejada no meio das ruas de mão dupla e faixas de pedestre nos cruzamentos
  const tinta: BufferGeometry[] = [], amarela: BufferGeometry[] = [];
  for (const t of arte ? [] : rede.trechos) {
    const total = comprimento(t.pontos);
    if (!t.via.maoUnica) for (let s = 1; s < total - 3; s += 6) amarela.push(tracoNaLinha(t.pontos, s, 3, 0.14, 0.03));
    for (const [ponta, no] of [[0, t.a], [1, t.b]] as const) {
      if (rede.nos[no].grau < 3 || total < 10) continue;
      const s = ponta === 0 ? 2 : total - 2;
      const p = pontoNaLinha(t.pontos, s);
      // listras da zebra
      const nx = -p.dz, nz = p.dx;
      for (let k = -t.largura / 2 + 0.5; k < t.largura / 2 - 0.3; k += 0.9) {
        tinta.push(retanguloOrientado(p.x + nx * k, p.z + nz * k, p.dx, p.dz, 1.6, 0.45, 0.031));
      }
    }
  }
  if (tinta.length) addMalha(grupo, mergeGeometries(tinta), new MeshStandardMaterial({ color: '#efefe9', roughness: 0.7 }));
  if (amarela.length) addMalha(grupo, mergeGeometries(amarela), new MeshStandardMaterial({ color: '#e8c23a', roughness: 0.7 }));

  // ---------- prédios ----------
  const janelas = texturaJanelas();
  const geoParedes: BufferGeometry[] = [], geoTetos: BufferGeometry[] = [];
  for (const p of mapa.predios) {
    const base = p.base ?? 0;
    const cor = new Color(FACHADAS[p.estilo % FACHADAS.length]);
    if (!arte) geoParedes.push(paredes(p.pontos, base, base + p.altura, cor));
    if (!arte) geoTetos.push(teto(p.pontos, base + p.altura, new Color('#8d6e5c').lerp(cor, 0.25)));
    if (base > 0 && !arte) geoTetos.push(teto(p.pontos, base, cor.clone().multiplyScalar(0.7), true));
    if (p.forma === 'torre' && !arte) geoTetos.push(cobertura(p.pontos, base + p.altura, 6, new Color('#6f6a63')));
    if (p.forma === 'igreja' && !arte) geoTetos.push(cobertura(p.pontos, base + p.altura, 4, new Color('#9a5a3e')));
    // física: uma parede fina em cada lado do contorno
    for (let i = 0; i < p.pontos.length; i++) {
      const a = p.pontos[i], b = p.pontos[(i + 1) % p.pontos.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 0.2) continue;
      const alto = p.altura / 2;
      if (base === 0) paredeDesc((a[0] + b[0]) / 2, alto, (a[1] + b[1]) / 2, 0.2, alto, l / 2 + 0.1, Math.atan2(dx, dz));
    }
  }
  if (geoParedes.length) {
    const matParede = new MeshStandardMaterial({ vertexColors: true, map: janelas, roughness: 0.85 });
    addMalha(grupo, mergeGeometries(geoParedes), matParede).castShadow = true;
    addMalha(grupo, mergeGeometries(geoTetos), new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide })).castShadow = true;
  }

  // ---------- objetos: árvores, postes, bancos, quiosques e monumentos ----------
  const arvores = mapa.lugares.filter((l) => l.tipo === 'arvore');
  const postesL = mapa.lugares.filter((l) => l.tipo === 'poste');
  const bancos = mapa.lugares.filter((l) => l.tipo === 'banco');
  const tronco = new InstancedMesh(new CylinderGeometry(0.16, 0.24, 3.2, 7).translate(0, 1.6, 0), new MeshStandardMaterial({ color: '#5a4030', roughness: 1 }), Math.max(1, arvores.length));
  const copa = new InstancedMesh(new IcosahedronGeometry(2.3, 1).scale(1, 0.85, 1).translate(0, 4.4, 0), new MeshStandardMaterial({ color: '#3f6b35', roughness: 0.95, flatShading: true }), Math.max(1, arvores.length));
  const o = new Object3D();
  arvores.forEach((a, i) => {
    const s = 0.8 + ((i * 37) % 10) / 25;
    o.position.set(a.x, 0, a.z); o.rotation.y = i; o.scale.setScalar(s); o.updateMatrix();
    tronco.setMatrixAt(i, o.matrix); copa.setMatrixAt(i, o.matrix);
    copa.setColorAt(i, new Color('#3f6b35').offsetHSL(((i * 13) % 10) / 200 - 0.02, 0, ((i * 7) % 10) / 100 - 0.05));
    // com os blocos 3D, a colisão das árvores vem dos troncos da própria arte (mundo/colisao.ts)
    if (!arte) fisica.createCollider(R.ColliderDesc.cylinder(1.5, 0.25).setTranslation(a.x, 1.5, a.z).setCollisionGroups(grupos(GRUPO.PREDIO, GRUPO.CARRO | GRUPO.PESSOA)), estatico);
  });
  tronco.count = copa.count = arvores.length;
  tronco.castShadow = copa.castShadow = true;
  if (!arte) grupo.add(tronco, copa);

  const luzPostes = new MeshStandardMaterial({ color: '#fff4d6', emissive: '#ffd890', emissiveIntensity: 0 });
  const poste = new InstancedMesh(new CylinderGeometry(0.07, 0.1, 4.6, 6).translate(0, 2.3, 0), new MeshStandardMaterial({ color: '#2b2f2c', roughness: 0.6, metalness: 0.4 }), Math.max(1, postesL.length));
  const lampada = new InstancedMesh(new IcosahedronGeometry(0.28, 1).translate(0, 4.75, 0), luzPostes, Math.max(1, postesL.length));
  postesL.forEach((p, i) => {
    o.position.set(p.x, 0, p.z); o.rotation.y = 0; o.scale.setScalar(1); o.updateMatrix();
    poste.setMatrixAt(i, o.matrix); lampada.setMatrixAt(i, o.matrix);
    fisica.createCollider(R.ColliderDesc.cylinder(2.3, 0.12).setTranslation(p.x, 2.3, p.z).setCollisionGroups(grupos(GRUPO.PREDIO, GRUPO.CARRO | GRUPO.PESSOA)), estatico);
  });
  poste.count = lampada.count = postesL.length;
  poste.castShadow = true;
  grupo.add(poste, lampada);

  const banco = new InstancedMesh(
    mergeGeometries([new BoxGeometry(1.8, 0.08, 0.5).translate(0, 0.45, 0), new BoxGeometry(1.8, 0.45, 0.06).translate(0, 0.72, -0.24), new BoxGeometry(0.08, 0.45, 0.45).translate(-0.8, 0.22, 0), new BoxGeometry(0.08, 0.45, 0.45).translate(0.8, 0.22, 0)]),
    new MeshStandardMaterial({ color: '#6e4b2e', roughness: 0.8 }), Math.max(1, bancos.length));
  bancos.forEach((b, i) => {
    // o banco fica de costas para o obstáculo mais próximo: olha para o centro da praça
    const ang = Math.atan2(-b.x, -b.z);
    o.position.set(b.x, 0, b.z); o.rotation.y = ang; o.updateMatrix();
    banco.setMatrixAt(i, o.matrix);
    fisica.createCollider(R.ColliderDesc.cuboid(0.9, 0.38, 0.27).setTranslation(b.x, 0.38, b.z).setRotation({ x: 0, y: Math.sin(ang / 2), z: 0, w: Math.cos(ang / 2) })
      .setCollisionGroups(grupos(GRUPO.PREDIO, GRUPO.CARRO | GRUPO.PESSOA)), estatico);
  });
  banco.count = bancos.length;
  banco.castShadow = true;
  grupo.add(banco);

  const pedraMat = new MeshStandardMaterial({ color: '#cfc6b4', roughness: 0.85 });
  const bronze = new MeshStandardMaterial({ color: '#4e4232', roughness: 0.45, metalness: 0.6 });
  for (const l of mapa.lugares) {
    if (l.tipo === 'comida') {
      const q = new Group();
      q.add(caixa(2.4, 2.3, 2.4, '#2f6f5e', 0, 1.15, 0), caixa(3.2, 0.15, 3.2, '#e9e2cf', 0, 2.4, 0), caixa(2.5, 0.12, 0.5, '#e9e2cf', 0, 1.1, 1.35));
      q.position.set(l.x, 0, l.z);
      grupo.add(q);
      fisica.createCollider(R.ColliderDesc.cuboid(1.2, 1.2, 1.2).setTranslation(l.x, 1.2, l.z).setCollisionGroups(grupos(GRUPO.PREDIO, GRUPO.CARRO | GRUPO.PESSOA)), estatico);
      continue;
    }
    if (!arte && (l.id === 'chafariz' || /chafariz/i.test(l.nome ?? ''))) {
      const ch = new Group();
      ch.add(new Mesh(new BoxGeometry(6, 1, 6).translate(0, 0.5, 0), pedraMat), new Mesh(new BoxGeometry(4, 4.5, 4).translate(0, 3, 0), pedraMat), new Mesh(new ConeGeometry(2.6, 2.5, 4).rotateY(Math.PI / 4).translate(0, 6.5, 0), pedraMat));
      ch.position.set(l.x, 0, l.z);
      ch.traverse((m) => { if (m instanceof Mesh) { m.castShadow = true; m.receiveShadow = true; } });
      grupo.add(ch);
      fisica.createCollider(R.ColliderDesc.cuboid(3, 2, 3).setTranslation(l.x, 2, l.z).setCollisionGroups(grupos(GRUPO.PREDIO, GRUPO.CARRO | GRUPO.PESSOA)), estatico);
    } else if (!arte && /estátua|estatua/i.test(l.nome ?? '')) {
      const e = new Group();
      e.add(new Mesh(new BoxGeometry(3, 3.2, 4.5).translate(0, 1.6, 0), pedraMat));
      // cavalo e cavaleiro em formas simples de bronze
      e.add(new Mesh(new BoxGeometry(0.9, 1, 2.4).translate(0, 4.4, 0), bronze), new Mesh(new BoxGeometry(0.5, 1.1, 0.7).translate(0, 4.6, 1.3).rotateX(-0.4), bronze));
      for (const [px, pz] of [[0.3, 0.9], [-0.3, 0.9], [0.3, -0.9], [-0.3, -0.9]]) e.add(new Mesh(new CylinderGeometry(0.1, 0.1, 1.2, 6).translate(px, 3.8, pz), bronze));
      e.add(new Mesh(new CylinderGeometry(0.22, 0.26, 1, 8).translate(0, 5.3, -0.1), bronze), new Mesh(new IcosahedronGeometry(0.17, 1).translate(0, 6, -0.1), bronze));
      e.position.set(l.x, 0, l.z);
      e.traverse((m) => { if (m instanceof Mesh) m.castShadow = true; });
      grupo.add(e);
      fisica.createCollider(R.ColliderDesc.cuboid(1.5, 1.6, 2.25).setTranslation(l.x, 1.6, l.z).setCollisionGroups(grupos(GRUPO.PREDIO, GRUPO.CARRO | GRUPO.PESSOA)), estatico);
    }
  }

  return { grupo, grade, rede, destinos, faixasPedestre, barracas, postes: [], luzPostes };
}

// ---------- geometria ----------
function addMalha(g: Group, geo: BufferGeometry, mat: MeshStandardMaterial) {
  const m = new Mesh(geo, mat);
  m.receiveShadow = true;
  g.add(m);
  return m;
}

function caixa(w: number, h: number, d: number, cor: string, x: number, y: number, z: number) {
  const m = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color: cor, roughness: 0.8 }));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** polígono deitado no chão (uv em metros vezes `uvEscala`) */
function poligonoPlano(p: Ponto[], y: number, uvEscala = 0): BufferGeometry {
  const s = new Shape(p.map(([x, z]) => new Vector3(x, -z, 0)) as never);
  const g = new ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  if (uvEscala) {
    const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * uvEscala, pos.getZ(i) * uvEscala);
  }
  return g;
}

/** tira plana de largura w ao longo de uma linha */
function faixaPlana(p: Ponto[], w: number, y: number): BufferGeometry {
  const e = deslocar(p, -w / 2), d = deslocar(p, w / 2);
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (i) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    pos.push(e[i][0], y, e[i][1], d[i][0], y, d[i][1]);
    uv.push(0, s / 4, 1, s / 4);
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  corrigirNormaisParaCima(g);
  return g;
}

function corrigirNormaisParaCima(g: BufferGeometry) {
  const n = g.getAttribute('normal');
  if (n.count && n.getY(0) < 0) {
    const idx = g.getIndex()!;
    for (let i = 0; i < idx.count; i += 3) { const t = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, t); }
    g.computeVertexNormals();
  }
}

function disco(x: number, z: number, r: number, y: number): BufferGeometry {
  const g = new CylinderGeometry(r, r, 0.001, 24, 1, false);
  g.translate(x, y, z);
  g.deleteAttribute('uv');
  g.setAttribute('uv', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  return g;
}

function retanguloOrientado(x: number, z: number, dx: number, dz: number, comp: number, larg: number, y: number): BufferGeometry {
  const g = new PlaneGeometry(larg, comp);
  g.rotateX(-Math.PI / 2);
  g.rotateY(Math.atan2(dx, dz));
  g.translate(x, y, z);
  return g;
}

function tracoNaLinha(p: Ponto[], s: number, comp: number, larg: number, y: number): BufferGeometry {
  const a = pontoNaLinha(p, s + comp / 2);
  return retanguloOrientado(a.x, a.z, a.dx, a.dz, comp, larg, y);
}

/** paredes de um prédio com uv em "andares" e "vãos" para a textura de janelas repetir certo */
function paredes(p: Ponto[], y0: number, y1: number, cor: Color): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], cores: number[] = [], idx: number[] = [];
  const andares = (y1 - y0) / 3.4;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const vaos = Math.max(1, Math.round(l / 3.6));
    const k = pos.length / 3;
    pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]);
    uv.push(0, 0, vaos, 0, vaos, andares, 0, andares);
    const c = cor.clone().multiplyScalar(0.92 + ((i * 17) % 10) / 100);
    for (let j = 0; j < 4; j++) cores.push(c.r, c.g, c.b);
    // contorno no sentido horário visto de cima: a frente da face fica para fora
    idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(cores), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function teto(p: Ponto[], y: number, cor: Color, embaixo = false): BufferGeometry {
  const g = poligonoPlano(p, y);
  if (embaixo) g.scale(1, -1, 1).translate(0, 2 * y, 0);
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([cor.r, cor.g, cor.b], i * 3);
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}

/** telhado de quatro águas (pirâmide) sobre o contorno */
function cobertura(p: Ponto[], y: number, alt: number, cor: Color): BufferGeometry {
  let cx = 0, cz = 0;
  for (const [x, z] of p) { cx += x; cz += z; }
  cx /= p.length; cz /= p.length;
  const pos: number[] = [], cores: number[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    pos.push(a[0], y, a[1], cx, y + alt, cz, b[0], y, b[1]);
    for (let j = 0; j < 3; j++) cores.push(cor.r, cor.g, cor.b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(cores), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  const ng = g.getAttribute('normal');
  if (ng.getY(0) < 0) {
    for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.computeVertexNormals();
  }
  const out = g.toNonIndexed();
  out.deleteAttribute('uv');
  out.setAttribute('uv', new BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
  return out;
}

/** lados do polígono da água que não estão na borda do mapa (onde fica o cais) */
function mureta(p: Ponto[], [x0, z0, x1, z1]: [number, number, number, number]): [Ponto, Ponto][] {
  const naBorda = (q: Ponto) => Math.min(Math.abs(q[0] - x0), Math.abs(q[0] - x1), Math.abs(q[1] - z0), Math.abs(q[1] - z1)) < 0.5;
  const lados: [Ponto, Ponto][] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    if (naBorda(a) && naBorda(b) && (Math.abs(a[0] - b[0]) < 0.5 || Math.abs(a[1] - b[1]) < 0.5)) continue;
    lados.push([a, b]);
  }
  return lados;
}

function malhaMureta(lados: [Ponto, Ponto][]): Mesh {
  const geos = lados.map(([a, b]) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    const g = new BoxGeometry(0.4, 0.9, l);
    g.rotateY(Math.atan2(dx, dz));
    g.translate((a[0] + b[0]) / 2, 0.45, (a[1] + b[1]) / 2);
    return g;
  });
  const m = new Mesh(mergeGeometries(geos), new MeshStandardMaterial({ color: '#d4ccbb', roughness: 0.9 }));
  m.castShadow = true;
  return m;
}

/** paredão de pedra do cais, da água até o chão, ao longo da costa */
function malhaCais(lados: [Ponto, Ponto][]): Mesh {
  const pos: number[] = [];
  for (const [a, b] of lados) pos.push(a[0], 0, a[1], b[0], 0, b[1], b[0], -1, b[1], a[0], 0, a[1], b[0], -1, b[1], a[0], -1, a[1]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return new Mesh(g, new MeshStandardMaterial({ color: '#8f877a', roughness: 0.95, side: DoubleSide }));
}

// ---------- texturas desenhadas no canvas ----------
function texturaJanelas(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  // faixa de cornija entre os andares
  g.fillStyle = '#e8e6e0'; g.fillRect(0, 0, 128, 10);
  // janela colonial alta, com moldura clara e verga em arco
  g.fillStyle = '#f7f5ef'; g.fillRect(38, 26, 52, 84);
  g.fillStyle = '#5b6b70';
  g.beginPath(); g.moveTo(44, 104); g.lineTo(44, 44); g.quadraticCurveTo(64, 26, 84, 44); g.lineTo(84, 104); g.fill();
  g.strokeStyle = '#3d4a4f'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 36); g.lineTo(64, 104); g.moveTo(44, 70); g.lineTo(84, 70); g.stroke();
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function texturaPedraPortuguesa(): CanvasTexture {
  // ondas em preto e branco, como o calçadão de pedra portuguesa
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f1ece2'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#6d6a64'; g.lineWidth = 9;
  for (let y = -32; y < 160; y += 32) {
    g.beginPath();
    for (let x = 0; x <= 128; x += 4) g.lineTo(x, y + Math.sin((x / 128) * Math.PI * 2) * 9);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  return t;
}

