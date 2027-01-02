// Converte a resposta JSON da Overpass API (OpenStreetMap) no formato do jogo (tipos.ts).
// Fica separado do download para ser testado sem internet.
import type { Area, Lugar, Mapa, Ponto, Predio, Via, TipoLugar } from './tipos.ts';
import { areaComSinal, projetar, simplificar } from './geo.ts';

interface ElementoOsm {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

export interface Caixa { sul: number; oeste: number; norte: number; leste: number }

const RUAS: Record<string, { largura: number; limite: number }> = {
  trunk: { largura: 14, limite: 16 },
  primary: { largura: 12, limite: 14 },
  secondary: { largura: 10, limite: 12 },
  tertiary: { largura: 8, limite: 11 },
  unclassified: { largura: 7, limite: 10 },
  residential: { largura: 7, limite: 9 },
  living_street: { largura: 6, limite: 6 },
  service: { largura: 5, limite: 6 },
};
const PEDESTRES = new Set(['footway', 'pedestrian', 'path', 'steps', 'cycleway', 'corridor']);

const numero = (v: string | undefined) => {
  const n = v ? parseFloat(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) ? n : undefined;
};

export function osmParaMapa(json: { elements: ElementoOsm[] }, caixa: Caixa): Mapa {
  const origem = { lat: (caixa.sul + caixa.norte) / 2, lon: (caixa.oeste + caixa.leste) / 2 };
  const proj = (lat: number, lon: number) => projetar(origem, lat, lon);
  const [x0, z1] = proj(caixa.sul, caixa.oeste);
  const [x1, z0] = proj(caixa.norte, caixa.leste);

  const vias: Via[] = [], predios: Predio[] = [], areas: Area[] = [], lugares: Lugar[] = [];
  const costa: Ponto[][] = [];

  for (const el of json.elements) {
    const t = el.tags ?? {};
    if (el.type === 'node' && el.lat !== undefined && el.lon !== undefined) {
      const tipo = tipoDoLugar(t);
      if (tipo) {
        const [x, z] = proj(el.lat, el.lon);
        lugares.push({ id: `n${el.id}`, tipo, nome: t.name, x, z });
      }
      continue;
    }
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const pontos = el.geometry.map((g) => proj(g.lat, g.lon));
    const fechado = pontos.length > 3 && pontos[0][0] === pontos[pontos.length - 1][0] && pontos[0][1] === pontos[pontos.length - 1][1];
    const contorno = fechado ? pontos.slice(0, -1) : pontos;

    if (t.building || t['building:part']) {
      if (!fechado) continue;
      const andares = numero(t['building:levels']);
      const altura = numero(t.height) ?? (andares ? andares * 3.4 + 1 : 11);
      predios.push({ id: `w${el.id}`, nome: t.name, altura: Math.min(120, altura), pontos: horario(contorno), estilo: el.id % 8 });
      continue;
    }
    if (t.natural === 'coastline') { costa.push(pontos); continue; }
    if (t.natural === 'water' || t.water || t.landuse === 'basin') {
      if (fechado) areas.push({ tipo: 'agua', pontos: horario(contorno) });
      continue;
    }
    if (t.highway && (t.area === 'yes' || t.place === 'square') && fechado) {
      areas.push({ tipo: 'praca', pontos: horario(contorno) });
      continue;
    }
    if (t.place === 'square' && fechado) { areas.push({ tipo: 'praca', pontos: horario(contorno) }); continue; }
    if ((t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass' || t.natural === 'grassland') && fechado) {
      areas.push({ tipo: 'grama', pontos: horario(contorno) });
      continue;
    }
    if (t.highway && RUAS[t.highway]) {
      const base = RUAS[t.highway];
      const maoUnica = t.oneway === 'yes' || t.oneway === '1' || t.junction === 'roundabout';
      const faixasTotal = numero(t.lanes) ?? (maoUnica ? 1 : 2);
      const faixas = Math.max(1, Math.round(maoUnica ? faixasTotal : faixasTotal / 2));
      const largura = numero(t.width) ?? Math.max(base.largura, faixas * (maoUnica ? 1 : 2) * 3.2);
      const limite = (numero(t.maxspeed) ?? base.limite * 3.6) / 3.6;
      const linha = t.oneway === '-1' ? pontos.slice().reverse() : pontos;
      vias.push({ id: `w${el.id}`, tipo: 'carro', nome: t.name, largura, faixas, maoUnica, limite, pontos: simplificar(linha, 0.4) });
      continue;
    }
    if (t.highway && PEDESTRES.has(t.highway)) {
      vias.push({ id: `w${el.id}`, tipo: 'pedestre', nome: t.name, largura: numero(t.width) ?? 3, faixas: 1, maoUnica: false, limite: 2, pontos: simplificar(pontos, 0.4) });
    }
  }

  for (const linha of costa) {
    const agua = fecharCosta(linha, [x0, z0, x1, z1]);
    if (agua) areas.push({ tipo: 'agua', pontos: agua });
  }

  return {
    fonte: 'osm',
    atribuicao: '© OpenStreetMap contributors (ODbL)',
    origem,
    limites: [x0, z0, x1, z1],
    vias,
    predios,
    areas,
    lugares,
  };
}

function tipoDoLugar(t: Record<string, string>): TipoLugar | undefined {
  if (t.amenity === 'ferry_terminal' || t.public_transport === 'station' && t.ferry === 'yes') return 'barca';
  if (t.historic || t.tourism === 'attraction' || t.tourism === 'museum' || t.amenity === 'fountain' || t.amenity === 'place_of_worship') return t.name ? 'historico' : undefined;
  if (t.amenity === 'bench') return 'banco';
  if (['cafe', 'restaurant', 'fast_food', 'ice_cream', 'bar'].includes(t.amenity ?? '')) return 'comida';
  if (t.natural === 'tree') return 'arvore';
  if (t.highway === 'street_lamp') return 'poste';
  return undefined;
}

/** Deixa o contorno no sentido horário (visto de cima), para as paredes saírem viradas para fora. */
function horario(p: Ponto[]): Ponto[] {
  return areaComSinal(p) < 0 ? p.slice().reverse() : p;
}

/**
 * A linha da costa no OSM deixa a terra à esquerda e o mar à direita.
 * Num recorte pequeno ela entra por um lado da caixa e sai por outro; o mar é a parte à direita,
 * que fechamos andando pela borda da caixa no sentido horário, da saída até a entrada.
 */
export function fecharCosta(linha: Ponto[], [x0, z0, x1, z1]: [number, number, number, number]): Ponto[] | undefined {
  const dentro = linha.map(([x, z]): Ponto => [Math.min(x1, Math.max(x0, x)), Math.min(z1, Math.max(z0, z))]);
  if (dentro.length < 2) return undefined;
  const perimetro = 2 * (x1 - x0 + (z1 - z0));
  // posição na borda, medida no sentido horário a partir do canto noroeste (x0,z0)
  const naBorda = ([x, z]: Ponto) => {
    const l = x1 - x0, a = z1 - z0;
    const dTopo = Math.abs(z - z0), dDir = Math.abs(x - x1), dBase = Math.abs(z - z1), dEsq = Math.abs(x - x0);
    const m = Math.min(dTopo, dDir, dBase, dEsq);
    if (m === dTopo) return x - x0;
    if (m === dDir) return l + (z - z0);
    if (m === dBase) return l + a + (x1 - x);
    return 2 * l + a + (z1 - z);
  };
  const cantos: [number, Ponto][] = [
    [x1 - x0, [x1, z0]],
    [x1 - x0 + (z1 - z0), [x1, z1]],
    [2 * (x1 - x0) + (z1 - z0), [x0, z1]],
    [perimetro, [x0, z0]],
  ];
  const saida = naBorda(dentro[dentro.length - 1]);
  let entrada = naBorda(dentro[0]);
  if (entrada <= saida) entrada += perimetro;
  const poligono = dentro.slice();
  for (const volta of [0, perimetro]) {
    for (const [pos, p] of cantos) {
      const s = pos + volta;
      if (s > saida && s < entrada) poligono.push(p);
    }
  }
  return poligono.length >= 3 ? horario(poligono) : undefined;
}
