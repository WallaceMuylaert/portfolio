#!/usr/bin/env node
// Prepara o mapa para o jogo (roda no build, antes do Vite):
// 1. recorta o mapa do Detetive Cidadão (mapa/mapa.json, o Centro inteiro) na área jogável e
//    grava gerado/mapa-jogo.json no formato da engine (ruas, prédios, lugares, semáforos...);
// 2. comprime os blocos 3D dessa área com meshoptimizer (quantização + compressão), que o
//    navegador descomprime em WebAssembly. Os blocos ficam ~3x menores e só os da área vão para o site.
// Os 279 blocos originais continuam no repositório em mapa/cenario, para outras áreas no futuro.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Logger, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, resample, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- humano: manequim CC0 da Quaternius com as animações que o jogo usa ----------
const ANIMACOES = new Set(['Idle_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Idle_Talking_Loop', 'Sitting_Enter', 'Sitting_Idle_Loop',
  'Sitting_Talking_Loop', 'Sitting_Exit', 'Death01', 'Hit_Chest', 'Crouch_Idle_Loop', 'Fixing_Kneeling', 'Driving_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land',
  'Interact', 'Push_Loop', 'Roll', 'Dance_Loop']);
async function prepararHumano(io) {
  const de = path.join(raiz, 'assets/ual/AnimationLibrary_Godot_Standard.gltf');
  const para = path.join(raiz, 'gerado/humano.glb');
  if (!fs.existsSync(de)) return;
  fs.mkdirSync(path.dirname(para), { recursive: true });
  if (fs.existsSync(para) && fs.statSync(para).mtimeMs > fs.statSync(de).mtimeMs && fs.statSync(para).mtimeMs > fs.statSync(fileURLToPath(import.meta.url)).mtimeMs) return;
  const doc = await io.read(de);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  for (const a of doc.getRoot().listAnimations()) if (!ANIMACOES.has(a.getName())) a.dispose();
  await doc.transform(resample(), dedup(), prune(), weld(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(para, doc);
  console.log(`Praça Viva: humano com ${doc.getRoot().listAnimations().length} animações, ${(fs.statSync(para).size / 1e6).toFixed(2)} MB`);
}
const origem = path.join(raiz, 'mapa');
const destino = path.join(raiz, 'gerado');
const RECORTE = { limites: [-340, -320, 340, 320], margemBlocos: 260 };

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await prepararHumano(io);

if (!fs.existsSync(path.join(origem, 'mapa.json'))) {
  console.log('Praça Viva: sem mapa/mapa.json, o jogo usa o mapa provisório.');
  process.exit(0);
}

// o adaptador é TypeScript: empacota na hora com o esbuild (o Node do build pode não rodar .ts)
const { outputFiles } = await build({ entryPoints: [path.join(raiz, 'src/mundo/detetive.ts')], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const { detetiveParaMapa } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const pastaBlocos = path.join(origem, 'cenario');
const existentes = fs.readdirSync(pastaBlocos).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
const bruto = JSON.parse(fs.readFileSync(path.join(origem, 'mapa.json'), 'utf8'));
const mapa = detetiveParaMapa(bruto, RECORTE, existentes);
fs.mkdirSync(path.join(destino, 'cenario'), { recursive: true });
fs.writeFileSync(path.join(destino, 'mapa-jogo.json'), JSON.stringify(mapa));

let antes = 0, depois = 0, novos = 0;
for (const nome of mapa.blocos.lista) {
  const de = path.join(pastaBlocos, `${nome}.glb`), para = path.join(destino, 'cenario', `${nome}.glb`);
  antes += fs.statSync(de).size;
  // só refaz se o original mudou depois da última compressão
  if (!fs.existsSync(para) || fs.statSync(para).mtimeMs < fs.statSync(de).mtimeMs) {
    const doc = await io.read(de);
    doc.setLogger(new Logger(Logger.Verbosity.ERROR));
    await doc.transform(dedup(), prune(), weld(), quantize({ quantizePosition: 16, quantizeNormal: 10 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await io.write(para, doc);
    novos++;
  }
  depois += fs.statSync(para).size;
}
// tira blocos que saíram da área
for (const f of fs.readdirSync(path.join(destino, 'cenario'))) if (!mapa.blocos.lista.includes(f.slice(0, -4))) fs.rmSync(path.join(destino, 'cenario', f));
const mb = (b) => (b / 1e6).toFixed(1) + ' MB';
console.log(`Praça Viva: ${mapa.predios.length} prédios, ${mapa.vias.length} vias, ${mapa.blocos.lista.length} blocos (${mb(antes)} → ${mb(depois)}, ${novos} comprimidos agora).`);
