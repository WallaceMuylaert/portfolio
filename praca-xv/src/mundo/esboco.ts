// Mapa provisório da Praça XV, desenhado à mão no mesmo formato do mapa final.
// Serve para desenvolver a engine enquanto o mapa de verdade (o do Detetive Cidadão,
// ou o gerado do OpenStreetMap) não entra. As posições são aproximadas.
import type { Lugar, Mapa, Ponto, Predio } from './tipos.ts';

const ret = (x0: number, z0: number, x1: number, z1: number): Ponto[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
let n = 0;
const predio = (pontos: Ponto[], altura: number, estilo: number, extra: Partial<Predio> = {}): Predio => ({ id: `p${n++}`, pontos, altura, estilo, ...extra });

const lugares: Lugar[] = [
  { id: 'paco', tipo: 'historico', nome: 'Paço Imperial', x: -25, z: 53 },
  { id: 'arco', tipo: 'historico', nome: 'Arco do Teles', x: -40, z: -66 },
  { id: 'chafariz', tipo: 'historico', nome: 'Chafariz do Mestre Valentim', x: 82, z: 22 },
  { id: 'se', tipo: 'historico', nome: 'Antiga Sé', x: -93, z: -30 },
  { id: 'tiradentes', tipo: 'historico', nome: 'Palácio Tiradentes', x: -20, z: 114 },
  { id: 'joao6', tipo: 'historico', nome: 'Estátua de Dom João VI', x: 25, z: -12 },
  { id: 'barcas', tipo: 'barca', nome: 'Estação das Barcas', x: 126, z: 20 },
  { id: 'q1', tipo: 'comida', nome: 'Quiosque', x: 55, z: -45 },
  { id: 'q2', tipo: 'comida', nome: 'Quiosque', x: -62, z: 38 },
  { id: 'q3', tipo: 'comida', nome: 'Café', x: 100, z: 90 },
];
const bancos: [number, number][] = [[-55, -35], [-55, -5], [-55, 25], [-10, -52], [20, -52], [50, 40], [10, 40], [-20, 40], [70, -10], [95, -50], [95, 60], [40, 80], [80, 80]];
bancos.forEach(([x, z], i) => lugares.push({ id: `b${i}`, tipo: 'banco', x, z }));
const saidas: [number, number][] = [[-92, -176], [-78, 196], [112, -176], [127, 196], [-196, 104], [-196, -126], [-196, 34], [-40, -176]];
saidas.forEach(([x, z], i) => lugares.push({ id: `s${i}`, tipo: 'saida', x, z }));
for (let x = -65; x <= 105; x += 17) {
  lugares.push({ id: `an${x}`, tipo: 'arvore', x, z: -60 });
  if (x < 5 || x > 25) lugares.push({ id: `as${x}`, tipo: 'arvore', x, z: 46 });
}
for (let z = -45; z <= 30; z += 25) lugares.push({ id: `ao${z}`, tipo: 'arvore', x: -70, z }, { id: `al${z}`, tipo: 'arvore', x: 108, z });
for (let x = -60; x <= 100; x += 32) lugares.push({ id: `pn${x}`, tipo: 'poste', x, z: -66 }, { id: `ps${x}`, tipo: 'poste', x, z: 50 });
for (let z = -170; z <= 190; z += 30) lugares.push({ id: `pw${z}`, tipo: 'poste', x: -92, z }, { id: `pe${z}`, tipo: 'poste', x: 127, z });

export const ESBOCO: Mapa = {
  fonte: 'esboco',
  atribuicao: 'Mapa provisório, posições aproximadas',
  origem: { lat: -22.9030, lon: -43.1742 },
  limites: [-200, -180, 220, 200],
  vias: [
    { id: 'v1', tipo: 'carro', nome: 'Rua Primeiro de Março', largura: 11, faixas: 1, maoUnica: false, limite: 11, pontos: [[-85, -180], [-85, -120], [-85, 40], [-85, 110], [-85, 200]] },
    { id: 'v2', tipo: 'carro', nome: 'Avenida Alfredo Agache', largura: 11, faixas: 1, maoUnica: false, limite: 13, pontos: [[120, -180], [120, -120], [120, 110], [120, 200]] },
    { id: 'v3', tipo: 'carro', nome: 'Rua do Mercado', largura: 8, faixas: 1, maoUnica: false, limite: 9, pontos: [[-85, -120], [120, -120]] },
    { id: 'v4', tipo: 'carro', nome: 'Rua Dom Manuel', largura: 8, faixas: 1, maoUnica: false, limite: 9, pontos: [[-200, 110], [-85, 110], [120, 110]] },
    { id: 'v5', tipo: 'carro', nome: 'Rua Sete de Setembro', largura: 7, faixas: 1, maoUnica: true, limite: 8, pontos: [[-85, 40], [-200, 40]] },
    { id: 'p1', tipo: 'pedestre', nome: 'Travessa do Comércio', largura: 6, faixas: 1, maoUnica: false, limite: 2, pontos: [[-40, -66], [-40, -115]] },
    { id: 'p2', tipo: 'pedestre', nome: 'Rua do Ouvidor', largura: 6, faixas: 1, maoUnica: false, limite: 2, pontos: [[-91, -120], [-200, -120]] },
    { id: 'p3', tipo: 'pedestre', nome: 'Orla', largura: 5, faixas: 1, maoUnica: false, limite: 2, pontos: [[177, -180], [177, 200]] },
  ],
  predios: [
    predio(ret(-62, 56, 12, 102), 13, 1, { nome: 'Paço Imperial' }),
    predio(ret(-78, -115, -44, -70), 15, 2, { nome: 'Casario do Arco' }),
    predio(ret(-36, -115, 40, -70), 15, 3, { nome: 'Casario do Arco' }),
    predio(ret(-44, -80, -36, -72), 4, 2, { nome: 'Arco do Teles', base: 5 }),
    predio(ret(48, -115, 100, -72), 18, 4),
    predio(ret(-150, -60, -97, -12), 20, 1, { nome: 'Antiga Sé', forma: 'igreja' }),
    predio(ret(-110, -72, -97, -60), 38, 1, { nome: 'Torre da Antiga Sé', forma: 'torre' }),
    predio([[-160, -6], [-97, -6], [-97, 32], [-120, 32], [-120, 10], [-160, 10]], 14, 5, { nome: 'Convento do Carmo' }),
    predio(ret(-60, 117, 20, 170), 22, 6, { nome: 'Palácio Tiradentes' }),
    predio(ret(128, -20, 174, 60), 12, 7, { nome: 'Estação das Barcas' }),
    predio(ret(130, -170, 172, -100), 10, 0, { nome: 'Armazém' }),
    predio(ret(-200, -180, -97, -127), 24, 4),
    predio(ret(-200, -113, -97, -76), 18, 2),
    predio(ret(-200, 47, -97, 103), 16, 3),
    predio(ret(-200, 118, -97, 200), 30, 5),
    predio(ret(-200, -6, -165, 33), 12, 6),
    predio(ret(-78, -180, 0, -127), 28, 0),
    predio(ret(8, -180, 112, -127), 32, 7),
    predio(ret(28, 117, 112, 200), 26, 3),
    predio(ret(-78, 177, 20, 200), 20, 2),
  ],
  areas: [
    { tipo: 'agua', pontos: ret(181, -180, 220, 200) },
    { tipo: 'praca', pontos: [[-78, -68], [113, -68], [113, 104], [15, 104], [15, 52], [-78, 52]] },
    { tipo: 'praca', pontos: ret(127, -180, 181, 200) },
    { tipo: 'grama', pontos: ret(-30, -40, 0, -15) },
    { tipo: 'grama', pontos: ret(40, 5, 70, 30) },
  ],
  lugares,
};
