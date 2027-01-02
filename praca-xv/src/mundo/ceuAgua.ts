// Céu com sol e nuvens que andam, e a água da baía com ondas que refletem o céu.
// Tudo feito por código, sem imagem baixada: as nuvens e as ondas saem do mesmo ruído
// ladrilhável do chão (texturasChao.ts) e o resto é conta na placa de vídeo (TSL).
// O céu é um domo em volta da câmera; a água é um plano grande com normal animada,
// e o reflexo vem do ambiente (HDRI) e do sol pela própria luz PBR: custa um material só.
import { BackSide, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, RedFormat, RepeatWrapping, RGBAFormat, SphereGeometry, Vector3 } from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { float, max, mix, normalMap, positionLocal, positionWorld, pow, smoothstep, texture, time, uniform, vec2, vec3, dot, normalize } from 'three/tsl';
import { mapaNuvens, mapaOndas } from './ruidoCeu.ts';

function dados(d: Uint8Array<ArrayBuffer>, n: number, formato: typeof RGBAFormat | typeof RedFormat) {
  const t = new DataTexture(d, n, n, formato);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export interface Ceu {
  malha: Mesh;
  zenite: Color; horizonte: Color; corSol: Color;
  /** direção para o sol (unitária) */
  sol: Vector3;
  /** 0 céu limpo, 1 fechado (chuva) */
  cobertura: { value: number };
  /** 0 noite, 1 dia: clareia as nuvens */
  luz: { value: number };
}

export function criarCeu(): Ceu {
  const zenite = uniform(new Color('#4f86c4')), horizonte = uniform(new Color('#cfe2ef')), corSol = uniform(new Color('#fff1da'));
  const sol = uniform(new Vector3(0, 1, 0)), cobertura = uniform(0.25), luz = uniform(1);
  const nuvens = texture(dados(mapaNuvens(), 256, RedFormat));
  const m = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
  const dir = normalize(positionLocal);
  const alto = max(dir.y, float(0));
  // fundo: horizonte claro e zênite mais azul
  const fundo = mix(horizonte, zenite, smoothstep(0.0, 0.5, alto));
  // brilho do sol: halo largo (névoa) + halo perto + disco (passa do branco: o bloom pega no Máximo)
  const cosSol = max(dot(dir, sol), float(0));
  const halo = pow(cosSol, float(6)).mul(0.25).add(pow(cosSol, float(64)).mul(0.6));
  const disco = smoothstep(0.9993, 0.9997, cosSol).mul(6);
  // nuvens num teto plano projetado no domo: perto do horizonte elas se apertam, como de verdade
  const uvN = dir.xz.div(alto.add(0.12)).mul(0.22).add(vec2(time.mul(0.004), time.mul(0.0015)));
  const d = nuvens.uv(uvN).r.add(nuvens.uv(uvN.mul(2.7).add(vec2(0.31, 0.77))).r.mul(0.35)).div(1.35);
  const limiar = mix(float(0.62), float(0.3), cobertura);
  const nuvem = smoothstep(limiar, limiar.add(0.22), d).mul(smoothstep(0.0, 0.12, alto));
  // nuvem iluminada pelo sol na borda e mais escura por baixo quando é grossa
  const claraNuvem = mix(vec3(0.55, 0.58, 0.63), vec3(1.0, 0.98, 0.95), smoothstep(0.0, 0.9, d.oneMinus().add(cosSol.mul(0.5))));
  const corNuvem = claraNuvem.mul(corSol.mul(0.35).add(0.65)).mul(luz.mul(0.92).add(0.08));
  const ceu = mix(fundo.add(corSol.mul(halo.mul(luz))), corNuvem, nuvem.mul(0.92)).add(corSol.mul(disco.mul(nuvem.oneMinus())));
  m.colorNode = ceu;
  const malha = new Mesh(new SphereGeometry(1000, 32, 16), m);
  malha.renderOrder = -1;
  malha.frustumCulled = false;
  return { malha, zenite: zenite.value, horizonte: horizonte.value, corSol: corSol.value, sol: sol.value, cobertura, luz };
}

/** água da baía: ondas em duas camadas que andam em direções diferentes, reflexo pelo PBR */
export function materialAgua(): MeshStandardNodeMaterial {
  const ondas = texture(dados(mapaOndas(), 256, RGBAFormat));
  const m = new MeshStandardNodeMaterial({ color: '#1f5568', roughness: 0.07, metalness: 0.0 });
  const p = positionWorld.xz;
  const a = ondas.uv(p.div(23).add(vec2(time.mul(0.012), time.mul(0.007))));
  const b = ondas.uv(p.div(9).sub(vec2(time.mul(0.009), time.mul(-0.016))));
  m.normalNode = normalMap(a.add(b).mul(0.5), vec2(0.55));
  // longe fica mais lisa e clara (o olho não vê as ondas pequenas e vê mais céu)
  m.envMapIntensity = 1.2;
  return m;
}

/** reserva: se a placa de vídeo recusar o céu novo, volta ao degradê simples (mesmas cores) */
export function materialCeuSimples(c: Ceu): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
  const zen = uniform(c.zenite), hor = uniform(c.horizonte);
  m.colorNode = mix(hor, zen, smoothstep(0.0, 0.45, normalize(positionLocal).y));
  return m;
}

/** reserva da água: o azul liso de antes */
export const materialAguaSimples = () => new MeshStandardNodeMaterial({ color: '#2b5d74', roughness: 0.12, metalness: 0.15 });
