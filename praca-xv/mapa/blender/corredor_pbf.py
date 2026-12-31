# Monta osm/corredor_centro.json e osm/corredor_detalhes.json a partir de um extrato .osm.pbf (ex.: BBBike, Rio de Janeiro),
# sem Overpass (o servidor público vive lotado) e sem bibliotecas extras: lê o PBF com zlib e um decodificador de protobuf
# mínimo. Mesmo formato do 'out geom' do Overpass, com os mesmos filtros do baixar_corredor.py, nos mesmos quadrados.
# Uso: python3 blender/corredor_pbf.py RiodeJaneiro.osm.pbf      (precisa de osm/vlt_linhas.json; ver baixar_corredor.py)
import json, math, os, struct, sys, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from baixar_corredor import LADO, KX, KY, CHAVES_CENTRO

# folga maior que a do Overpass: o osm_cenario.py fecha os vãos entre ramais e os buracos cercados de mapa (até ~700 m dos trilhos), e eles precisam de dados
FOLGA = 700.0
from baixar_osm import OSM, LAT0, LON0

# ---------------------------------------------------------------- protobuf mínimo
def varint(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1; r |= (c & 0x7f) << s
        if c < 0x80: return r, i
        s += 7

def campos(b):
    """(número do campo, tipo, valor) de uma mensagem: varint -> int, length-delimited -> bytes"""
    i, n = 0, len(b)
    while i < n:
        k, i = varint(b, i); f, t = k >> 3, k & 7
        if t == 0: v, i = varint(b, i)
        elif t == 2: L, i = varint(b, i); v = b[i:i + L]; i += L
        elif t == 1: v = b[i:i + 8]; i += 8
        elif t == 5: v = b[i:i + 4]; i += 4
        else: raise ValueError(f'tipo {t}')
        yield f, t, v

def pacote(b):
    """lista de varints (campo 'packed')"""
    out, i, n = [], 0, len(b)
    while i < n:
        v, i = varint(b, i); out.append(v)
    return out

zz = lambda v: (v >> 1) ^ -(v & 1)   # sint (zigzag)

def delta(vs):
    out, a = [], 0
    for v in vs: a += zz(v); out.append(a)
    return out

def blocos(arq):
    with open(arq, 'rb') as f:
        while True:
            h = f.read(4)
            if len(h) < 4: return
            cab = dict((fn, v) for fn, _, v in campos(f.read(struct.unpack('>I', h)[0])))
            blob = dict((fn, v) for fn, _, v in campos(f.read(cab[3])))
            dados = zlib.decompress(blob[3]) if 3 in blob else blob.get(1, b'')
            yield cab[1].decode(), dados

# ---------------------------------------------------------------- leitura
def ler(arq, dentro):
    """nós dentro da caixa (coord.), nós com tag, todos os ways que tocam a caixa e todas as relações"""
    coords, nos, ways, rels = {}, [], {}, {}
    for tipo, d in blocos(arq):
        if tipo != 'OSMData': continue
        st, grupos, gran, la0, lo0 = [], [], 100, 0, 0
        for fn, _, v in campos(d):
            if fn == 1: st = [s.decode('utf-8', 'replace') for f2, _, s in campos(v) if f2 == 1]
            elif fn == 2: grupos.append(v)
            elif fn == 17: gran = v
            elif fn == 19: la0 = v - (1 << 64) if v >= 1 << 63 else v   # int64 (complemento de 2)
            elif fn == 20: lo0 = v - (1 << 64) if v >= 1 << 63 else v
        for g in grupos:
            for fn, _, v in campos(g):
                if fn == 2:   # DenseNodes
                    c = {f2: x for f2, _, x in campos(v)}
                    ids, lats, lons = delta(pacote(c.get(1, b''))), delta(pacote(c.get(8, b''))), delta(pacote(c.get(9, b'')))
                    kv = pacote(c.get(10, b'')); k = 0
                    for nid, la, lo in zip(ids, lats, lons):
                        lat, lon = (la0 + gran * la) * 1e-9, (lo0 + gran * lo) * 1e-9
                        tags = {}
                        while k < len(kv) and kv[k] != 0: tags[st[kv[k]]] = st[kv[k + 1]]; k += 2
                        k += 1
                        if dentro(lat, lon):
                            coords[nid] = (lat, lon)
                            if tags: nos.append({'type': 'node', 'id': nid, 'lat': round(lat, 7), 'lon': round(lon, 7), 'tags': tags})
                elif fn == 3:   # Way
                    c = {};
                    for f2, _, x in campos(v): c[f2] = x
                    refs = delta(pacote(c.get(8, b'')))
                    if not any(r in coords for r in refs): continue
                    ks, vs = pacote(c.get(2, b'')), pacote(c.get(3, b''))
                    ways[c[1]] = ({st[a]: st[b] for a, b in zip(ks, vs)}, refs)
                elif fn == 4:   # Relation
                    c = {}
                    for f2, _, x in campos(v): c[f2] = x
                    ks, vs = pacote(c.get(2, b'')), pacote(c.get(3, b''))
                    papeis, mids, tps = pacote(c.get(8, b'')), delta(pacote(c.get(9, b''))), pacote(c.get(10, b''))
                    rels[c[1]] = ({st[a]: st[b] for a, b in zip(ks, vs)}, [(('node', 'way', 'relation')[t], m, st[p]) for p, m, t in zip(papeis, mids, tps)])
    return coords, nos, ways, rels

def main():
    arq = sys.argv[1]
    linhas = json.load(open(os.path.join(OSM, 'vlt_linhas.json')))['elements']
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
    def dentro(lat, lon):
        return (math.floor((lon - LON0) * KX / LADO), math.floor((lat - LAT0) * KY / LADO)) in quad
    print(len(quad), 'quadrados; lendo', arq, flush=True)
    coords, nos, ways, rels = ler(arq, dentro)
    print('nós na área', len(coords), 'com tag', len(nos), 'ways', len(ways), 'relações', len(rels), flush=True)
    geom = lambda refs: [{'lat': round(coords[r][0], 7), 'lon': round(coords[r][1], 7)} for r in refs if r in coords]
    def way_el(wid):
        t, refs = ways[wid]
        return {'type': 'way', 'id': wid, 'tags': t, 'nodes': refs, 'geometry': geom(refs)}
    tem = lambda t, k: (k.strip('"') in t)
    ch_way = [k for tp, k in CHAVES_CENTRO if tp == 'way']
    ch_rel = [k for tp, k in CHAVES_CENTRO if tp == 'relation']
    centro, detalhes = [], []
    for wid, (t, refs) in ways.items():
        if any(tem(t, k) for k in ch_way): centro.append(way_el(wid))
        if t.get('footway') in ('crossing', 'sidewalk') or 'barrier' in t or t.get('railway') == 'platform' or t.get('public_transport') == 'platform':
            detalhes.append(way_el(wid))
    for rid, (t, mem) in rels.items():
        if not any(tem(t, k) for k in ch_rel): continue
        if not any(tp == 'way' and m in ways for tp, m, _ in mem): continue
        membros = []
        for tp, m, papel in mem:
            e = {'type': tp, 'ref': m, 'role': papel}
            if tp == 'way' and m in ways: e['geometry'] = geom(ways[m][1])
            membros.append(e)
        centro.append({'type': 'relation', 'id': rid, 'tags': t, 'members': membros})
    for n in nos:
        t = n['tags']
        if t.get('natural') == 'tree': centro.append(n)
        if any(k in t for k in ('amenity', 'highway', 'public_transport', 'tourism', 'historic', 'barrier', 'railway')): detalhes.append(n)
    for nome, el in (('centro', centro), ('detalhes', detalhes)):
        json.dump({'elements': el}, open(os.path.join(OSM, f'corredor_{nome}.json'), 'w'), ensure_ascii=False)
        print(f'corredor_{nome}.json', len(el), 'elementos')

if __name__ == '__main__':
    main()
