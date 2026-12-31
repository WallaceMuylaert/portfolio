// Lê os humanos no Node (testes e prévias): as texturas saem do glTF antes de o GLTFLoader
// abrir (no Node não há como decodificar imagem), e voltam como pixels pelo sharp.
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder as DecMo, MeshoptEncoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { ArquivosHumanos, CenaGltf } from '../src/humanos/modelo.ts';

export const PASTA = new URL('../assets/humanos/', import.meta.url);
export interface Pixels { largura: number; altura: number; rgba: Uint8Array }

export async function lerHumanos(comPixels = false): Promise<{ arq: ArquivosHumanos; texturas: Map<string, Pixels> }> {
  await DecMo.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': DecMo, 'meshopt.encoder': MeshoptEncoder });
  const texturas = new Map<string, Pixels>();
  const sharp = comPixels ? (await import('sharp')).default : null;
  const ler = async (nome: string): Promise<CenaGltf> => {
    const doc = await io.readBinary(new Uint8Array(readFileSync(new URL(`${nome}.glb`, PASTA))));
    for (const t of doc.getRoot().listTextures()) {
      if (sharp && !texturas.has(t.getName())) {
        const { data, info } = await sharp(Buffer.from(t.getImage()!)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        texturas.set(t.getName(), { largura: info.width, altura: info.height, rgba: new Uint8Array(data) });
      }
    }
    // o nome da textura de cor fica no nome do material, para a prévia achar os pixels
    for (const m of doc.getRoot().listMaterials()) { const t = m.getBaseColorTexture(); if (t) m.setName(`tex:${t.getName()}`); }
    for (const t of doc.getRoot().listTextures()) t.dispose();
    const bin = await io.writeBinary(doc);
    return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer, '') as Promise<CenaGltf>;
  };
  const nomesCabelos = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Buns', 'Hair_Beard'];
  const [homem, mulher, a1, a2, ...cab] = await Promise.all(['homem', 'mulher', 'UAL1_animacoes', 'UAL2_animacoes', ...nomesCabelos].map(ler));
  return { arq: { homem, mulher, animacoes: [...a1.animations, ...a2.animations], cabelos: Object.fromEntries(nomesCabelos.map((n, i) => [n, cab[i]])) }, texturas };
}
