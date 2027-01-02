// Materiais (TSL, na placa de vídeo) das pessoas de longe e das sombras redondas delas.
//
// Cada pessoa de longe é uma instância de uma malha só. O que muda de uma para outra vem em
// atributos por instância que a multidão escreve a cada quadro (veja humanos/multidao.ts):
//   instA = (x, y, z, rumo)   instB = (escala, giro para trás, quadro do andar, livre)
// e o material monta a posição sozinho: escolhe o quadro, escala, gira e põe no lugar.
//
// Por que não InstancedMesh: no three r170 a matriz de cada instância vai num vetor uniforme
// do tamanho que a malha tinha na hora em que o shader foi montado (o `count` daquele quadro).
// Quem entrava depois (vaga maior que esse tamanho) lia fora do vetor e era desenhado no lugar
// de outra pessoa, e com `count` 0 a placa ainda desenhava a instância 0 parada. Com atributos
// por instância não há tamanho fixo: cada vaga lê os seus próprios números.
//
// Este arquivo usa three/webgpu e fica fora da multidão para os testes no Node não precisarem
// da placa de vídeo; o jogo passa estas fábricas para a Multidao.
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, type Texture } from 'three/webgpu';
import { attribute, cameraViewMatrix, cos, float, mix, normalGeometry, positionGeometry, sin, step, transformDirection, varying, vec3, vec4 } from 'three/tsl';
import type { MateriaisLonge } from './multidao.ts';

type No = ReturnType<typeof vec3>;

/** gira em X (para trás, quem caiu) e depois em Y (rumo): a mesma ordem 'YXZ' do Object3D */
function girar(p: No, giroX: ReturnType<typeof float>, rumo: ReturnType<typeof float>): No {
  const cx = cos(giroX), sx = sin(giroX), cy = cos(rumo), sy = sin(rumo);
  const y1 = p.y.mul(cx).sub(p.z.mul(sx)), z1 = p.y.mul(sx).add(p.z.mul(cx));
  return vec3(p.x.mul(cy).add(z1.mul(sy)), y1, z1.mul(cy).sub(p.x.mul(sy)));
}

export const materiaisLonge: MateriaisLonge = {
  corpo(quadros: number) {
    const m = new MeshStandardNodeMaterial({ roughness: 0.8 });
    const a = attribute('instA', 'vec4'), b = attribute('instB', 'vec4');
    // quadro do ciclo de andar: o 0 em `position`, os outros em q1, q2...
    let p: No = vec3(positionGeometry);
    for (let k = 1; k < quadros; k++) p = mix(p, attribute(`q${k}`, 'vec3'), step(float(k - 0.5), b.z));
    m.positionNode = girar(p.mul(b.x), b.y, a.w).add(a.xyz);
    // a normal gira junto (sem escala) e vai para o espaço da câmera
    const n = varying(girar(vec3(normalGeometry), b.y, a.w), 'vNormalLonge');
    m.normalNode = transformDirection(cameraViewMatrix, n);
    m.colorNode = vec4(attribute('cor', 'vec3'), 1);
    return m;
  },
  sombra(mapa: Texture | null) {
    const m = new MeshBasicNodeMaterial({ color: '#000000', map: mapa, transparent: true, depthWrite: false, opacity: mapa ? 1 : 0.25 });
    const s = attribute('sombra', 'vec4'); // x, y, z, tamanho
    m.positionNode = vec3(positionGeometry).mul(s.w).add(s.xyz);
    return m;
  },
};
