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


def questoes(caminho):
    s = Path(caminho).read_text(encoding='utf-8')
    bloco = re.search(r'<script[^>]*id="question-data"[^>]*>(.*?)</script>', s, re.S)
    if not bloco:
        sys.exit('Não achei os dados das questões (script question-data) em ' + str(caminho))
    saida = []
    for q in json.loads(bloco[1])['questions']:
        n = {'b': BANCAS.get(q.get('bank', ''), q.get('bank', '')), 't': q.get('tag') or ''}
        if q.get('context'):
            n['x'] = ['', q['context']]
        n['s'] = (q.get('prompt') or q.get('stem') or q.get('question') or '').strip()
        n['o'] = list(q.get('options') or ['Certo', 'Errado'])
        n['a'] = q['answer'] if isinstance(q['answer'], int) else {'Certo': 0, 'Errado': 1}.get(q['answer'], 'ABCDE'.find(str(q['answer'])))
        if n['o'] == ['Certo', 'Errado']:
            n['ce'] = 1
        if q.get('comments') and len(q['comments']) == len(n['o']):
            n['e'] = q['comments']
        if q.get('reason'):
            n['w'] = q['reason']
        assert n['s'] and 0 <= n['a'] < len(n['o']) and (n.get('e') or n.get('w')), q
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
