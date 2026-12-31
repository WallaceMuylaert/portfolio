# Baixa do OpenStreetMap (Overpass) o corredor do VLT Carioca: as linhas 1 a 4 (Gentileza/Rodoviária, Central, Gamboa,
# Praia Formosa, Santos Dumont, Praça XV) com as paradas, e tudo em volta dos trilhos.
#   osm/vlt_linhas.json         relações das linhas (route=tram/light_rail, ref 1..4, os dois sentidos) com geometria
#   osm/corredor_centro.json    mesmas chaves do centro.json (prédios, ruas, trilhos, praças, árvores...)
#   osm/corredor_detalhes.json  mesmas chaves do detalhes.json (mobiliário, sinalização, plataformas)
# O corredor é baixado em quadrados de LADO m que encostam nos trilhos (consultas leves: o servidor público vive lotado);
# o osm_cenario.py recorta o corredor exato (CORREDOR m de cada lado) e junta com o centro sem repetir elemento.
# Uso: python3 blender/baixar_corredor.py   (retoma de onde parou: os quadrados já baixados ficam em osm/corredor_partes/)
# Nesta máquina o TLS só funciona com OPENSSL_CONF apontando pra um conf vazio (crypto-policy LEGACY).
import json, math, os, sys, time, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from baixar_osm import OSM, SERVIDORES as _SERV, LAT0, LON0

SERVIDORES = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter'] + _SERV   # o mail.ru costuma estar livre

LADO, FOLGA = 400.0, 120.0
KX, KY = math.cos(math.radians(LAT0)) * 111320.0, 110540.0
CHAVES_CENTRO = [('way', 'building'), ('relation', 'building'), ('way', 'highway'), ('way', 'railway'), ('way', 'landuse'),
    ('way', 'leisure'), ('way', 'amenity'), ('relation', 'amenity'), ('way', 'tourism'), ('relation', 'tourism'),
    ('way', 'historic'), ('relation', 'historic'), ('way', 'man_made'), ('way', 'place'), ('way', 'public_transport'),
    ('way', 'natural'), ('way', '"area:highway"')]

def pede(q, tentativas=10):
    """consulta com espera crescente (o servidor público responde 'at capacity' com frequência)"""
    dados = urllib.parse.urlencode({'data': q}).encode(); espera = 15
    for k in range(tentativas):
        url = SERVIDORES[k % len(SERVIDORES)]
        try:
            req = urllib.request.Request(url, data=dados, headers={'User-Agent': 'detetive-cidadao-cenario/1.0'})
            with urllib.request.urlopen(req, timeout=300) as r: return json.load(r)
        except Exception as e:
            print('  servidor ocupado/erro:', str(e)[:80], f'- tento de novo em {espera} s', flush=True)
            time.sleep(espera); espera = min(espera * 2, 240)
    raise SystemExit('Overpass não respondeu')

def main():
    arq = os.path.join(OSM, 'vlt_linhas.json')
    if not os.path.exists(arq):
        j = pede('[out:json][timeout:120];relation["route"~"^(tram|light_rail)$"]["ref"~"^[1-4]$"](-22.93,-43.24,-22.87,-43.15);out geom;')
        json.dump(j, open(arq, 'w'), ensure_ascii=False)
    nomes = os.path.join(OSM, 'vlt_paradas.json')   # nomes das paradas e plataformas (o 'out geom' das relações não traz as tags)
    if not os.path.exists(nomes):
        j = pede('[out:json][timeout:90];relation["route"~"^(tram|light_rail)$"]["ref"~"^[1-4]$"](-22.93,-43.24,-22.87,-43.15)->.r;(node(r.r);way(r.r:"platform"););out tags center;')
        json.dump(j, open(nomes, 'w'), ensure_ascii=False)
    linhas = json.load(open(arq))['elements']
    # quadrados (grade de LADO m a partir da origem) a menos de FOLGA m de algum ponto dos trilhos
    quad = set()
    for r in linhas:
        for m in r.get('members', []):
            if m['type'] != 'way' or not m.get('geometry'): continue
            P = [((g['lon'] - LON0) * KX, (g['lat'] - LAT0) * KY) for g in m['geometry']]
            for (ax, ay), (bx, by) in zip(P, P[1:]):
                n = max(1, int(math.dist((ax, ay), (bx, by)) / 20))
                for i in range(n + 1):
                    x, y = ax + (bx - ax) * i / n, ay + (by - ay) * i / n
                    for dx in (-FOLGA, 0, FOLGA):
                        for dy in (-FOLGA, 0, FOLGA): quad.add((math.floor((x + dx) / LADO), math.floor((y + dy) / LADO)))
    partes = os.path.join(OSM, 'corredor_partes'); os.makedirs(partes, exist_ok=True)
    print(len(quad), 'quadrados de', LADO, 'm', flush=True)
    for i, (qx, qy) in enumerate(sorted(quad)):
        f = os.path.join(partes, f'{qx}_{qy}.json')
        if os.path.exists(f): continue
        out = {'centro': [], 'detalhes': []}
        for sx in (0, 1):            # 4 consultas de LADO/2 por quadrado: as grandes estouravam o tempo do servidor (504)
            for sy in (0, 1):
                m = LADO / 2
                s, w = LAT0 + (qy * LADO + sy * m) / KY, LON0 + (qx * LADO + sx * m) / KX
                bb = f'({s:.6f},{w:.6f},{s + m / KY:.6f},{w + m / KX:.6f})'
                c = ''.join(f'{t}{bb}[{k}];' for t, k in CHAVES_CENTRO) + f'node{bb}[natural=tree];'
                d = ''.join(f'node{bb}[{k}];' for k in ('amenity', 'highway', 'public_transport', 'tourism', 'historic', 'barrier', 'railway')) + \
                    f'way{bb}[footway~"^(crossing|sidewalk)$"];way{bb}[barrier];way{bb}[railway=platform];way{bb}[public_transport=platform];'
                for nome, corpo in (('centro', c), ('detalhes', d)):
                    out[nome] += pede(f'[out:json][timeout:180];({corpo});out geom;')['elements']
        json.dump(out, open(f, 'w'), ensure_ascii=False)
        print(f'{i + 1}/{len(quad)}', (qx, qy), len(out['centro']), len(out['detalhes']), flush=True)
        time.sleep(2)
    for nome in ('centro', 'detalhes'):
        vistos, el = set(), []
        for f in sorted(os.listdir(partes)):
            for e in json.load(open(os.path.join(partes, f)))[nome]:
                if (e['type'], e['id']) not in vistos: vistos.add((e['type'], e['id'])); el.append(e)
        json.dump({'elements': el}, open(os.path.join(OSM, f'corredor_{nome}.json'), 'w'), ensure_ascii=False)
        print(f'corredor_{nome}.json', len(el), 'elementos')

if __name__ == '__main__':
    main()
