#!/usr/bin/env node
// Importa os humanos CC0 da Quaternius para o jogo (roda uma vez, à mão; o resultado fica no
// repositório em assets/humanos/ e o build só copia):
//   node praca-xv/scripts/importar-humanos.mjs <pasta com base/, hair/ e animations/> [--so-animacoes]
// - Universal Base Characters (versão gratuita): corpos masculino e feminino com rosto, olhos e
//   sobrancelhas, cabelos e barba. Texturas reduzidas para 1024 px em WebP.
// - Universal Animation Library 1 e 2 (versões gratuitas): só as animações que o jogo usa,
//   reamostradas e comprimidas. As duas bibliotecas usam o mesmo esqueleto dos corpos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, resample, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const fonte = path.resolve(process.argv[2] ?? '');
const destino = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'humanos');
const soAnimacoes = process.argv.includes('--so-animacoes');
if (!soAnimacoes && !fs.existsSync(path.join(fonte, 'base'))) { console.error('uso: importar-humanos.mjs <pasta com base/, hair/, animations/>'); process.exit(1); }
fs.mkdirSync(destino, { recursive: true });
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const comprimir = (tamanho) => [
  dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tamanho, tamanho], quality: 82 }),
  weld(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
];

/** malha: tira atributos que o jogo não usa (UVs extras, cores do Blender) e os mapas de relevo */
async function malha(de, para, tamanho) {
  const doc = await io.read(de);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    for (const s of p.listSemantics()) if (/^(TEXCOORD_[1-9]|COLOR_\d)$/.test(s)) p.setAttribute(s, null);
  }
  for (const mat of doc.getRoot().listMaterials()) { mat.setNormalTexture(null); mat.setMetallicRoughnessTexture(null); mat.setRoughnessFactor(0.7); }
  await doc.transform(...comprimir(tamanho));
  await io.write(para, doc);
  return fs.statSync(para).size;
}

const relato = [];
if (!soAnimacoes) for (const [de, para] of [['base/Superhero_Male_FullBody.gltf', 'homem.glb'], ['base/Superhero_Female_FullBody.gltf', 'mulher.glb']])
  relato.push([para, await malha(path.join(fonte, de), path.join(destino, para), 1024)]);
if (!soAnimacoes) for (const c of ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Buns', 'Hair_Beard'])
  relato.push([`${c}.glb`, await malha(path.join(fonte, 'hair', `${c}.gltf`), path.join(destino, `${c}.glb`), 512)]);
const CLIPES = {
  'UAL1_Standard.glb': ['Idle_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Idle_Talking_Loop', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop',
    'Sitting_Enter', 'Sitting_Exit', 'Death01', 'Hit_Chest', 'Hit_Head', 'Crouch_Idle_Loop', 'Fixing_Kneeling', 'Driving_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Interact', 'Dance_Loop', 'Push_Loop'],
  'UAL2_Standard.glb': ['LayToIdle', 'Hit_Knockback', 'Idle_TalkingPhone_Loop', 'Idle_FoldArms_Loop', 'Consume', 'Yes', 'Idle_No_Loop'],
};
for (const [arq, manter] of Object.entries(CLIPES)) {
  const doc = await io.read(path.join(fonte, 'animations', arq));
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  for (const a of doc.getRoot().listAnimations()) if (!manter.includes(a.getName())) { for (const s of a.listSamplers()) s.dispose(); a.dispose(); }
  // canais que não aparecem de longe: dedos, escala e translação (menos a do quadril, que leva o corpo)
  for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const alvo = c.getTargetNode()?.getName() ?? '', caminho = c.getTargetPath();
    const dedo = /^(index|middle|ring|pinky|thumb)_/.test(alvo);
    if (dedo || caminho === 'scale' || (caminho === 'translation' && alvo !== 'pelvis' && alvo !== 'root')) { c.getSampler()?.dispose(); c.dispose(); }
  }
  // só o esqueleto e as animações: o manequim fica de fora
  for (const n of doc.getRoot().listNodes()) { n.setMesh(null); n.setSkin(null); }
  for (const m of doc.getRoot().listMeshes()) m.dispose();
  for (const s of doc.getRoot().listSkins()) s.dispose();
  // chaves dos clipes e canais que saíram (o prune não as alcança)
  for (const ac of doc.getRoot().listAccessors()) if (ac.listParents().every((p) => p === doc.getRoot())) ac.dispose();
  await doc.transform(resample({ tolerance: 0.0005 }), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }), prune({ keepLeaves: true }));
  const para = path.join(destino, arq.replace('_Standard.glb', '_animacoes.glb'));
  await io.write(para, doc);
  relato.push([path.basename(para), fs.statSync(para).size]);
}
let total = 0;
for (const [n, b] of relato) { total += b; console.log(`${n.padEnd(28)} ${(b / 1024).toFixed(0).padStart(6)} KB`); }
console.log(`total ${(total / 1e6).toFixed(2)} MB`);
