#!/usr/bin/env python3
"""Traz um material novo do Drive (pasta Concurso PGE) para a Trilha.

Cada assunto do Drive vem em dois HTML: a aula ("Bizu_..._Topico_NN_Assunto.html")
e o banco de questões ("Bizu_..._Topico_NN_50_Questoes.html"). Este script converte
os dois para o formato da Trilha e grava em trilha/conteudo/drive:

  l-<id>.gz  aula completa: {"css","html","js"}, aberta num iframe isolado
  q-<id>.gz  questões: [{"b","t","x","s","o","a","ce","e","w"}]

e registra os títulos das seções em indice.json. Uso:

  python3 trilha/scripts/drive.py por11 aula.html questoes.html --extra por "Crase"

Sem --extra, o id precisa ser de um capítulo que já existe em base.json (o banco
substitui o anterior). Com --extra, entra como caderno extra da matéria, fora da trilha.
Precisa de: pip install beautifulsoup4 lxml
"""
import argparse, gzip, json, re, sys
from pathlib import Path
from bs4 import BeautifulSoup

PASTA = Path(__file__).resolve().parent.parent / 'conteudo' / 'drive'
BANCAS = {'C': 'Cebraspe', 'F': 'FGV', 'X': 'FCC', 'CEBRASPE': 'Cebraspe', 'VUNESP': 'Vunesp', 'Instituto AOCP': 'AOCP'}


def grava(nome, valor):
    dados = json.dumps(valor, ensure_ascii=False, separators=(',', ':')).encode()
    (PASTA / nome).write_bytes(gzip.compress(dados, 9, mtime=0))


def aula(caminho):
    """Fica só com o <main> da aula, sem rodapé, menu e scripts que guardam dados no aparelho."""
    d = BeautifulSoup(Path(caminho).read_text(encoding='utf-8'), 'lxml')
    css = '\n'.join(x.get_text() for x in d.find_all('style'))
    css = re.sub(r'@media\s*\(prefers-color-scheme:\s*dark\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}', '', css).replace('color-scheme:light dark;', '')
    js = [x.get_text() for x in d.find_all('script') if not x.get('type') or x.get('type') == 'text/javascript']
    m = d.find('main') or d.body
    for x in m.find_all(['script', 'style', 'footer', 'nav']):
        x.decompose()
    for a in m.find_all('a', href=True):
        if re.match('https?:', a['href']):
            a['target'] = '_blank'; a['rel'] = 'noopener'
        elif not (a['href'].startswith('#') and m.find(id=a['href'][1:])):
            a.unwrap()
    titulos = []
    for i, h in enumerate(m.find_all('h2')):
        h['data-h'] = str(i)
        titulos.append(re.sub(r'\s+', ' ', h.get_text(' ')).strip())
    js = '\n'.join(f'<script>{x}</script>' for x in js if x.strip() and 'localStorage' not in x)
    return {'css': css, 'html': str(m), 'js': js}, titulos


def _dados(s):
    """Os bancos do Drive guardam as questões em JSON (<script type=application/json>) ou numa
    constante JavaScript (const X = [...] ou {questions: [...]}). Devolve todas as que achar."""
    d, dec = {}, json.JSONDecoder()
    for attrs, corpo in re.findall(r'<script([^>]*)>(.*?)</script>', s, re.S):
        if 'json' in attrs:
            try:
                d[(re.search(r'id="([\w-]+)"', attrs) or [None, f'j{len(d)}'])[1]] = json.loads(corpo)
            except ValueError:
                pass
            continue
        for m in re.finditer(r'const (\w+)\s*=\s*(?=[\[{])', corpo):
            try:
                v, _ = dec.raw_decode(corpo, m.end())
            except ValueError:
                continue
            if len(json.dumps(v)) > 3000:
                d[m[1]] = v
    return d


def _lista(d):
    """Acha a lista de questões e o que vem junto (textos de apoio)."""
    qs, aux = None, {}
    for k, v in d.items():
        if isinstance(v, list) and v and isinstance(v[0], dict) and qs is None:
            qs = v
        elif isinstance(v, dict) and isinstance(v.get('questions'), list):
            qs, aux = v['questions'], v
        elif k == 'passages':
            aux['passages'] = v
    return qs, aux


def questoes(caminho):
    qs, aux = _lista(_dados(Path(caminho).read_text(encoding='utf-8')))
    if not qs:
        sys.exit('Não achei os dados das questões em ' + str(caminho))
    saida = []
    for q in qs:
        b = q.get('board') or q.get('bank') or q.get('b') or q.get('style') or q.get('banca_estilo') or ''
        t = q.get('skill') or q.get('tag') or q.get('tema') or q.get('topic')
        n = {'b': BANCAS.get(b, b), 't': t if isinstance(t, str) else ''}
        x = None
        if isinstance(q.get('text'), int) and aux.get('texts'):
            T = aux['texts'][q['text']]; x = [T['title'], '\n\n'.join(T['paragraphs'])]
        if q.get('texto') and q['texto'] in aux.get('passages', {}):
            T = aux['passages'][q['texto']]; x = [T['titulo'], T['texto']]
        if q.get('context'):
            x = ['', q['context']]
        if x:
            n['x'] = x
        st = q.get('stem') or q.get('prompt') or q.get('question') or q.get('enunciado') or q.get('s') or q.get('t') or (q['text'] if isinstance(q.get('text'), str) else '')
        if q.get('task'):
            st += '\n\n' + re.sub(r' (?=(?:II|III|IV|V)\. )', '\n', q['task'])
        if q.get('claim'):
            st += '\n\n' + q['claim']
        n['s'] = st.strip()
        if q.get('asserts'):
            n['as'] = [[a[1], a[0] == 'C', a[2]] for a in q['asserts']]
        elif q.get('assertions'):
            n['as'] = [[a, None, fb] for a, fb in zip(q['assertions'], q.get('assertionFeedback') or [''] * 9)]
        O, E = [], []
        for op in q.get('options') or q.get('o') or q.get('alternativas') or ['Certo', 'Errado']:
            if isinstance(op, str):
                O.append(op)
            elif isinstance(op, list):
                O.append(op[0]); E.append(op[1])
            else:
                txt = op.get('label') if op.get('label') in ('Certo', 'Errado') else (op.get('text') or op.get('label'))
                O.append(txt); E.append(op.get('reason') or op.get('comment') or op.get('why') or '')
        if not E:
            E = list(q.get('feedback') or q.get('comments') or q.get('e') or [])
        if O and all(re.match(r'[A-E]\) ', z) for z in O):
            O = [z[3:] for z in O]
        a = next((q[k] for k in ('answer', 'correct', 'key', 'a', 'gabarito') if q.get(k) is not None), None)
        if isinstance(a, bool):
            a = 0 if a else 1
        if isinstance(a, str):
            a = {'Certo': 0, 'Errado': 1}.get(a, 'ABCDE'.find(a) if len(a) == 1 else -1)
        w = q.get('explanation') or q.get('reason') or q.get('why') or q.get('note') or q.get('explicacao') or ''
        if q.get('details'):
            w = (w + '\n' if w else '') + '\n'.join(f"{d['label']}. {'Correta' if d['truth'] else 'Incorreta'}. {d['reason']}" for d in q['details'])
        assert n['s'] and isinstance(a, int) and 0 <= a < len(O) and len(set(O)) == len(O), q
        n['o'], n['a'] = O, a
        if O == ['Certo', 'Errado']:
            n['ce'] = 1
        if E and len(E) == len(O) and any(E):
            n['e'] = E
        if w and not (n.get('e') and w.strip() == n['e'][a].strip()):
            n['w'] = w
        assert n.get('e') or n.get('w'), q
        saida.append(n)
    return saida


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('id'); p.add_argument('aula'); p.add_argument('questoes')
    p.add_argument('--extra', nargs=2, metavar=('MATERIA', 'TITULO'))
    a = p.parse_args()
    indice = json.loads((PASTA / 'indice.json').read_text(encoding='utf-8'))
    base = json.loads((PASTA.parent / 'base.json').read_text(encoding='utf-8'))
    if not a.extra and a.id not in {c['id'] for c in base['capitulos']}:
        sys.exit(f'{a.id} não é capítulo de base.json. Use --extra MATERIA "Título".')
    l, titulos = aula(a.aula); q = questoes(a.questoes)
    grava(f'l-{a.id}.gz', l); grava(f'q-{a.id}.gz', q)
    if a.extra:
        indice['extras'] = [x for x in indice['extras'] if x['id'] != a.id] + [{'id': a.id, 's': a.extra[0], 't': a.extra[1], 'h': titulos}]
    else:
        indice['capitulos'].setdefault(a.id, {})['h'] = titulos
    (PASTA / 'indice.json').write_text(json.dumps(indice, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{a.id}: aula com {len(titulos)} seções e {len(q)} questões')


if __name__ == '__main__':
    main()
