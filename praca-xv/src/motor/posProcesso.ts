// Pós-processamento dos níveis Máximo e Ultra, montado com nós (TSL) do three:
// - oclusão de ambiente na tela (GTAO, só no Ultra): escurece cantos e o pé das paredes, onde a
//   luz do céu chega menos; é a "sombra de contato" que tira o ar de maquete;
// - brilho (bloom): luz forte (sol no vidro, faróis, janelas e postes à noite) vaza um pouco em volta;
// - FXAA: suaviza o serrilhado das bordas sem o custo de multiamostragem.
// Se qualquer peça falhar ao montar, devolve null e o jogo desenha do jeito simples.
import { PostProcessing, type Camera, type Scene, type WebGPURenderer } from 'three/webgpu';
import { colorToDirection, directionToColor, float, mix, mrt, normalView, output, pass, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import type { PerfilGrafico } from './graficos.ts';

export interface Pos { render(): void; descartar(): void }

export function montarPos(renderer: WebGPURenderer, cena: Scene, camera: Camera, p: PerfilGrafico): Pos | null {
  if (!p.brilho && !p.oclusao && !p.suavizar) return null;
  try {
    const pp = new PostProcessing(renderer);
    const cenaPass = pass(cena, camera);
    if (p.oclusao) cenaPass.setMRT(mrt({ output, normal: directionToColor(normalView) }));
    let cor = cenaPass.getTextureNode('output') as unknown as ReturnType<typeof vec4>;
    if (p.oclusao) {
      const no = ao(cenaPass.getTextureNode('depth'), colorToDirection(cenaPass.getTextureNode('normal')), camera);
      // escala de rua (metros), e não de objeto sobre a mesa
      no.radius.value = 1.2; no.distanceExponent.value = 1.5; no.thickness.value = 2;
      const k = no.getTextureNode().r;
      // não escurece tudo: 70% do efeito, com um piso, para não virar "sujeira"
      cor = vec4(cor.rgb.mul(mix(float(1), k.max(0.35), 0.7)), cor.a) as unknown as typeof cor;
    }
    if (p.brilho > 0) cor = cor.add(bloom(cor, p.brilho, 0.45, 0.82)) as unknown as typeof cor;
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
