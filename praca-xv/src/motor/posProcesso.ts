// Pós-processamento dos níveis Máximo e Ultra, montado com nós (TSL) do three:
// (A oclusão de ambiente na tela, GTAO, ficou de fora: no three r170 ela pede várias saídas no
// mesmo desenho (MRT) e os materiais já montados para uma saída só quebravam o quadro no celular:
// "Attachment state ... is not compatible". Volta quando o three corrigir.)
// - brilho (bloom): luz forte (sol no vidro, faróis, janelas e postes à noite) vaza um pouco em volta;
// - FXAA: suaviza o serrilhado das bordas sem o custo de multiamostragem.
// Se qualquer peça falhar ao montar, devolve null e o jogo desenha do jeito simples.
import { PostProcessing, type Camera, type Scene, type WebGPURenderer } from 'three/webgpu';
import { pass, type vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import type { PerfilGrafico } from './graficos.ts';

export interface Pos { render(): void; descartar(): void }

export function montarPos(renderer: WebGPURenderer, cena: Scene, camera: Camera, p: PerfilGrafico): Pos | null {
  if (!p.brilho && !p.suavizar) return null;
  try {
    const pp = new PostProcessing(renderer);
    const cenaPass = pass(cena, camera);
    let cor = cenaPass.getTextureNode('output') as unknown as ReturnType<typeof vec4>;
    // só o que é muito claro de verdade brilha (faróis, lâmpadas, sol no vidro): a cena está em
    // luz real antes dos tons de cinema, e com limiar baixo o chão ao sol inteiro virava névoa
    if (p.brilho > 0) cor = cor.add(bloom(cor, p.brilho, 0.25, 2.2)) as unknown as typeof cor;
    pp.outputNode = p.suavizar ? fxaa(cor) : cor;
    return {
      render: () => pp.render(),
      descartar: () => { (cenaPass as unknown as { dispose?(): void }).dispose?.(); },
    };
  } catch (e) {
    console.warn('pós-processamento desligado:', e);
    return null;
  }
}
