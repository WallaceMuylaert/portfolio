# Linhas do VLT Carioca (1 a 4, nos dois sentidos) a partir das relações do OSM (osm/vlt_linhas.json + osm/vlt_paradas.json).
# Executado pelo osm_cenario.py (via _modulo): linhas(proj) -> lista pro mapa.json, em coordenadas do JOGO (x leste, z sul):
#   {ref, nome, de, para, pts: [[x, z], ...] no sentido de marcha, comp, paradas: [{nome, x, z, s}] na ordem da viagem}
# s = distância ao longo de pts até a parada.
import json, math, os

def linhas(proj):
    aqui = os.path.dirname(os.path.abspath(__file__))
    rels = [e for e in json.load(open(os.path.join(aqui, 'osm', 'vlt_linhas.json')))['elements']
            if e['type'] == 'relation' and e.get('tags', {}).get('ref') in ('1', '2', '3', '4')]
    arq_nomes = os.path.join(aqui, 'osm', 'vlt_paradas.json')
    nomes = {(e['type'], e['id']): e.get('tags', {}).get('name', '') for e in json.load(open(arq_nomes))['elements']} if os.path.exists(arq_nomes) else {}
    jogo = lambda g: (lambda p: (round(p[0], 2), round(-p[1], 2)))(proj(g))
    out = []
    for r in sorted(rels, key=lambda e: (e['tags']['ref'], e['id'])):
        # trilho: os ways sem papel, na ordem da relação, virados pra emendar um no outro
        trechos = [[jogo(g) for g in m['geometry']] for m in r['members']
                   if m['type'] == 'way' and m.get('role', '') == '' and m.get('geometry')]
        pts = []
        for k, w in enumerate(trechos):
            if not pts:
                # primeiro trecho: o sentido é o que emenda no segundo
                if len(trechos) > 1:
                    prox = trechos[1]
                    if min(math.dist(w[0], prox[0]), math.dist(w[0], prox[-1])) < min(math.dist(w[-1], prox[0]), math.dist(w[-1], prox[-1])): w = w[::-1]
                pts = list(w); continue
            if math.dist(pts[-1], w[-1]) < math.dist(pts[-1], w[0]): w = w[::-1]
            pts += w[1:] if math.dist(pts[-1], w[0]) < 1 else w
        if len(pts) < 2: continue
        acum = [0.0]
        for a, b in zip(pts, pts[1:]): acum.append(acum[-1] + math.dist(a, b))
        def proj_s(p):
            melhor = (1e9, 0.0)
            for i, (a, b) in enumerate(zip(pts, pts[1:])):
                dx, dz = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dz * dz
                t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2)) if L2 else 0
                d = math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)
                if d < melhor[0]: melhor = (d, acum[i] + t * math.sqrt(L2))
            return melhor
        paradas = []
        for m in r['members']:
            if m['type'] != 'node' or not m.get('role', '').startswith('stop') or 'lat' not in m: continue
            p = jogo(m)
            d, s = proj_s(p)
            if d > 15: continue
            nome = nomes.get(('node', m['ref']), '')
            if not nome:   # parada sem nome: pega o da plataforma mais perto na relação
                plats = [(math.dist(p, jogo(q)), nomes.get((x['type'], x['ref']), '')) for x in r['members'] if x.get('role') == 'platform' and x.get('geometry') for q in x['geometry'][:1]]
                nome = min(plats)[1] if plats else ''
            paradas.append({'nome': nome or 'Parada', 'x': p[0], 'z': p[1], 's': round(s, 1)})
        paradas.sort(key=lambda q: q['s'])
        t = r['tags']
        out.append({'ref': t['ref'], 'nome': t.get('name', ''), 'de': t.get('from', ''), 'para': t.get('to', ''),
                    'pts': [list(p) for p in pts], 'comp': round(acum[-1], 1), 'paradas': paradas})
    return out
