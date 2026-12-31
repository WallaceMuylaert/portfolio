# Mapa da Praça XV e do Centro do Rio

O cenário 3D do jogo *Detetive Cidadão*: a Praça XV, o Convento do Carmo e o corredor das linhas 1 a 4 do VLT
Carioca, gerado no Blender a partir do OpenStreetMap. Está aqui como ponto de partida para uma engine nova em
TypeScript.

## Dados do mapa

**© colaboradores do OpenStreetMap.** Os dados do mapa vêm do [OpenStreetMap](https://www.openstreetmap.org/copyright)
e estão disponíveis sob a [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Isso vale para `blender/osm/` (os dados como baixados do OpenStreetMap), para o `mapa.json` e para os blocos em
`cenario/`, que são derivados desses dados. Quem usar ou redistribuir precisa manter este crédito, e um banco de dados
derivado deles continua sob a ODbL. O aviso geral do repositório (todos os direitos reservados) **não** se aplica a
esses dados: ver o [NOTICE.md](../../NOTICE.md) na raiz.

Os e-mails e sites de estabelecimentos que aparecem em `blender/osm/` fazem parte dos próprios dados públicos do
OpenStreetMap.

## O que tem aqui

| Caminho | O que é |
| --- | --- |
| `cenario/t_I_J.glb` | 279 blocos de 200 × 200 m. `I` e `J` são a coluna e a linha do bloco (centro em `x = I·200 + 100`, `z = J·200 + 100`, em metros, Y para cima). |
| `mapa.json` | O mapa em dados: prédios, pisos, ruas (com meias-larguras), trilhos e paradas do VLT, árvores, faixas, semáforos, pontos de interesse, a área andável e a origem geográfica (`origem`: latitude e longitude do ponto 0,0). |
| `blender/osm_cenario.py` | O gerador. Usa `detalhes.py`, `sinalizacao.py`, `linhas_vlt.py` e `praca_granito.py`. |
| `blender/baixar_osm.py`, `blender/baixar_corredor.py`, `blender/corredor_pbf.py` | Baixam do OpenStreetMap os dados que o gerador lê (pelo Overpass ou de um extrato `.osm.pbf`). |
| `blender/osm/` | Os dados do OpenStreetMap usados para gerar estes blocos. |

## O que não vem

- **Materiais e texturas.** Os blocos não trazem material: cada malha tem o nome do material antes de `__` e o bloco
  depois (`asfalto__1_1`, `telha__1_1`, `granito__1_1`…). O arquivo com os materiais (`materiais.glb`) ficou de fora,
  porque algumas texturas foram feitas a partir de fotos que não são públicas. Sem ele, os blocos abrem sem cor; a
  engine deve dar o próprio material a cada nome.
- **O índice dos blocos (`blocos.json`) e o chão de base (`base.glb`).** O índice se refaz lendo os nomes dos arquivos
  em `cenario/`.
- **O jogo** (personagens, casos, servidor, ranking): este pacote é só o mapa.

## Gerar de novo

O gerador desenha as texturas e usa, como detalhe, fotos de materiais do [ambientCG](https://ambientcg.com) (CC0, uso
livre): `Asphalt031`, `Tiles141`, `PavingStones150`, `Granite002A`, `Grass004`, `RoofingTiles006`, `Concrete034`,
`Plaster001`, `Tiles139` e `PaintedPlaster017`, na versão 1K-JPG, só o mapa de cor. Elas não vêm aqui. Baixe e salve
cada uma como `blender/referencias/texturas_cc0/<nome>.jpg`; sem elas, o gerador para com erro.

```bash
# (opcional) atualizar os dados do OpenStreetMap
python3 blender/baixar_osm.py
python3 blender/baixar_corredor.py

# gerar os blocos e o mapa.json (Blender sem tela)
blender -b --python blender/osm_cenario.py -- cenario mapa.json
```

O gerador apaga e refaz os `.glb` da pasta de saída, e também grava `materiais.glb`, `base.glb` e `blocos.json`.
