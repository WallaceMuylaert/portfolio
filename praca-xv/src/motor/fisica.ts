// Carrega o Rapier (motor de física em Rust compilado para WebAssembly).
// Se o aparelho suporta SIMD no WebAssembly (contas vetoriais, 4 números por instrução),
// usamos a versão SIMD, mais rápida; senão a versão comum. As duas têm a mesma API.
export type Rapier = typeof import('@dimforge/rapier3d-compat');

// módulo mínimo com uma instrução SIMD; se o navegador valida, tem SIMD
const TESTE_SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

export function temSimd(): boolean {
  try { return WebAssembly.validate(TESTE_SIMD); } catch { return false; }
}

export async function carregarRapier(forcarComum = false): Promise<{ R: Rapier; simd: boolean }> {
  const simd = !forcarComum && temSimd();
  const mod = (simd ? await import('@dimforge/rapier3d-simd-compat') : await import('@dimforge/rapier3d-compat')) as unknown as Rapier & { default?: Rapier };
  const R = (mod.default ?? mod) as Rapier;
  await R.init();
  return { R, simd };
}

/** Grupos de colisão: quem bate em quem (16 bits de "sou" e 16 de "colido com"). */
/** PESSOA é o jogador a pé; NPC são os corpos das pessoas da rua (só barram o jogador); BONECO é o corpo mole de quem cai */
export const GRUPO = { CHAO: 1, PREDIO: 2, CARRO: 4, PESSOA: 8, SENSOR: 16, NPC: 32, BONECO: 64 } as const;
export const grupos = (sou: number, colidoCom: number) => ((sou & 0xffff) << 16) | (colidoCom & 0xffff);
