#!/usr/bin/env python3
"""Olha a pasta Concurso PGE do Drive e traz para a Trilha os assuntos novos.

Roda toda sexta pela Action .github/workflows/trilha-drive.yml, sem chave nenhuma: a pasta
está aberta para quem tem o link. Uso local:

  python3 trilha/scripts/sincroniza.py            # traz e grava em trilha/conteudo/drive
  python3 trilha/scripts/sincroniza.py --simular  # só lista o que traria

Um assunto novo é um par de arquivos na pasta (ou nas subpastas):
  Bizu_<Matéria>_PGE_RJ_Topico_NN_<Assunto>.html     aula
  Bizu_<Matéria>_PGE_RJ_Topico_NN_50_Questoes.html   questões
Ele entra como caderno extra da matéria, com o id <matéria><NN>, se esse id ainda não existir.
Assunto que já existe na Trilha não é trocado, para não bagunçar o progresso de quem já respondeu.
"""
import argparse, datetime, html, json, os, re, sys, tempfile, time, unicodedata, urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import drive  # noqa: E402

PASTA = '1laUvFlPBl8ZNxTRLXt_7zlVpfm58u1J-'
# palavra do nome do arquivo -> matéria da Trilha
MATERIAS = {'portugues': 'por', 'informatica': 'inf', 'administrativo': 'adm', 'constitucional': 'con',
            'analise': 'ana', 'desenvolvimento': 'des', 'banco': 'bd', 'inteligencia': 'bi', 'bi': 'bi',
            'seguranca': 'seg', 'infraestrutura': 'red', 'redes': 'red', 'governanca': 'gov', 'governancia': 'gov',
            'contratacoes': 'ctr', 'contratacao': 'ctr', 'ia': 'ia'}
NOME = re.compile(r'^Bizu_(.+?)_PGE_RJ_Topico_(\d+)_(.+)\.html$', re.I)


def baixar(url):
    for tentativa in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Trilha PGE-RJ)'})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read().decode('utf-8')
        except Exception:
            if tentativa == 2:
                raise
            time.sleep(5)


def listar(fid):
    """Arquivos e subpastas de uma pasta aberta por link: [(nome, id, é_pasta)]."""
    pagina = baixar(f'https://drive.google.com/embeddedfolderview?id={fid}')
    itens = []
    for bloco in re.split(r'<div class="flip-entry"', pagina)[1:]:
        h = re.search(r'href="([^"]+)"', bloco); t = re.search(r'flip-entry-title">([^<]*)', bloco)
        if not (h and t):
            continue
        url, nome = html.unescape(h[1]), html.unescape(t[1]).strip()
        pasta = re.search(r'/folders/([\w-]+)', url); arq = re.search(r'/d/([\w-]+)', url)
        if pasta:
            itens.append((nome, pasta[1], True))
        elif arq:
            itens.append((nome, arq[1], False))
    return itens


def percorrer(fid):
    arquivos, fila = [], [fid]
    while fila:
        for nome, i, pasta in listar(fila.pop()):
            (fila.append(i) if pasta else arquivos.append((nome, i)))
    return arquivos


def simples(t):
    return unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode().lower()


def materia(trecho):
    for p in simples(trecho).split('_'):
        if p in MATERIAS:
            return MATERIAS[p]
    return None


def aviso(t):
    print(f'::warning title=Material do Drive::{t}' if os.environ.get('GITHUB_ACTIONS') else t)


def titulo(caminho, reserva):
    from bs4 import BeautifulSoup
    h1 = BeautifulSoup(Path(caminho).read_text(encoding='utf-8'), 'lxml').find('h1')
    t = re.sub(r'\s+', ' ', h1.get_text(' ')).strip() if h1 else ''
    return t if 3 <= len(t) <= 80 else reserva


def main():
    a = argparse.ArgumentParser(description='Traz assuntos novos do Drive para a Trilha.')
    a.add_argument('--simular', action='store_true')
    args = a.parse_args()
    indice = json.loads((drive.PASTA / 'indice.json').read_text(encoding='utf-8'))
    base = json.loads((drive.PASTA.parent / 'base.json').read_text(encoding='utf-8'))
    existentes = {c['id'] for c in base['capitulos']} | {x['id'] for x in indice['extras']}

    arquivos = percorrer(PASTA)
    if not arquivos:
        sys.exit('A pasta do Drive veio vazia. Ela pode ter deixado de estar aberta por link.')
    pares = {}
    for nome, fid in arquivos:
        m = NOME.match(nome)
        if not m or not materia(m[1]):
            continue
        chave = (materia(m[1]), int(m[2]))
        lado = 'q' if simples(m[3]).startswith('50_questoes') else 'l'
        pares.setdefault(chave, {})[lado] = (fid, m[3].replace('_', ' '))

    novos = []
    with tempfile.TemporaryDirectory() as tmp:
        for (s, n), p in sorted(pares.items()):
            cid = f'{s}{n}'
            if cid in existentes or 'q' not in p or 'l' not in p:
                continue
            caminhos = {}
            for lado, (fid, _) in p.items():
                caminhos[lado] = Path(tmp, f'{cid}-{lado}.html')
                caminhos[lado].write_text(baixar(f'https://drive.usercontent.google.com/download?id={fid}&export=download'), encoding='utf-8')
            try:
                l, secoes = drive.aula(caminhos['l']); q = drive.questoes(caminhos['q'])
            except (SystemExit, AssertionError, KeyError, ValueError, TypeError) as e:
                aviso(f'{cid}: não deu para converter ({str(e)[:200]}). Fica de fora.'); continue
            if len(q) < 5 or not secoes:
                aviso(f'{cid}: material incompleto. Fica de fora.'); continue
            t = titulo(caminhos['l'], p['l'][1])
            print(f'{cid}: {t}, aula com {len(secoes)} seções e {len(q)} questões')
            if not args.simular:
                drive.grava(f'l-{cid}.gz', l); drive.grava(f'q-{cid}.gz', q)
                indice['extras'].append({'id': cid, 's': s, 't': t, 'h': secoes})
            novos.append({'id': cid, 's': s, 't': t})

    resumo = f'{len(arquivos)} arquivos no Drive, {len(novos)} assuntos novos' + (': ' + ', '.join(f"{x['id']} {x['t']}" for x in novos) if novos else '')
    print(f'::notice title=Material do Drive::{resumo}' if os.environ.get('GITHUB_ACTIONS') else resumo)
    if novos and not args.simular:
        dia = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)).date().isoformat()
        indice['novidades'] = ([{'d': dia, 't': 'Assuntos novos do Drive.', 'itens': novos}] + indice.get('novidades', []))[:10]
        (drive.PASTA / 'indice.json').write_text(json.dumps(indice, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as f:
            f.write(f"novos={len(novos) if not args.simular else 0}\n")
            f.write('lista=' + ', '.join(x['t'] for x in novos)[:500].replace('\n', ' ') + '\n')


if __name__ == '__main__':
    main()
