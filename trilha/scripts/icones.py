# Desenha o ícone do bonde da Trilha em PNG (mesmo desenho do favicon em SVG, viewBox 32x32).
import sys
from PIL import Image, ImageDraw
dest = sys.argv[1]
def desenha(tam, margem=0.0, fundo=True, mono=False):
    S = 4  # desenha grande e reduz, para bordas lisas
    W = tam * S
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if fundo:
        if margem: d.rectangle([0, 0, W, W], fill='#0a4270')
        else: d.rounded_rectangle([0, 0, W - 1, W - 1], radius=W * 8 / 32, fill='#0a4270')
    esc = (1 - 2 * margem) * W / 32
    o = margem * W
    P = lambda x, y: (o + x * esc, o + y * esc)
    corpo = '#ffffff' if mono else '#ffc928'
    d.rectangle([*P(6, 10), *P(26, 21)], fill=corpo)
    janela = (0, 0, 0, 0) if mono else '#8fd3f0'
    d.rectangle([*P(8, 12), *P(15, 17)], fill=janela)
    d.rectangle([*P(17, 12), *P(24, 17)], fill=janela)
    for cx in (11, 21):
        d.ellipse([*P(cx - 3, 20), *P(cx + 3, 26)], fill='#ffffff')
        if not mono: d.ellipse([*P(cx - 1.2, 21.8), *P(cx + 1.2, 24.2)], fill='#0a4270')
    # trole e cabo
    d.line([P(16, 10), P(19, 5)], fill=corpo, width=int(1.4 * esc))
    d.line([P(12, 5), P(26, 5)], fill=corpo, width=int(1 * esc))
    return im.resize((tam, tam), Image.LANCZOS)
desenha(192).save(f'{dest}/icone-192.png', optimize=True)
desenha(512).save(f'{dest}/icone-512.png', optimize=True)
desenha(512, margem=0.14).save(f'{dest}/icone-mascara-512.png', optimize=True)
im = desenha(180, margem=0.08); bg = Image.new('RGB', im.size, '#0a4270'); bg.paste(im, mask=im); bg.save(f'{dest}/icone-180.png', optimize=True)
desenha(96, margem=0.04, fundo=False, mono=True).save(f'{dest}/selo-96.png', optimize=True)
