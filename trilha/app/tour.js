/* Trilha: tour guiado de primeiro uso. Mesmo padrão do tour do Tributo (tributo/public/js/tour.js), sem biblioteca:
   um "buraco" com sombra gigante destaca uma parte da tela por vez e o cartão fica embaixo ou em cima dela.
   Carregado só quando precisa (primeira visita ou o botão "?"), para não pesar na abertura.
   Acessível: diálogo com título e texto ligados, foco preso no cartão, Esc fecha, setas navegam, o resto da tela fica inerte
   e o foco volta para onde estava. Com "reduzir movimento", nada desliza. */
const VISTO = 'trilha.tour.v1';
export const visto = () => { try { return localStorage.getItem(VISTO) === '1'; } catch { return true; } };
const marca = () => { try { localStorage.setItem(VISTO, '1'); } catch {} };
const parado = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const visivel = (sel) => {
  for (const s of [].concat(sel || [])) {
    const e = typeof s === 'function' ? s() : document.querySelector(s);
    if (!e) continue;
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (r.width > 0 && r.height > 0 && cs.visibility !== 'hidden') return e;
  }
  return null;
};

const CSS = `#tour{position:fixed;inset:0;z-index:90}
#tour .th{position:fixed;border-radius:16px;box-shadow:0 0 0 9999px #04121ecc,0 0 0 3px var(--lime) inset;pointer-events:auto;cursor:pointer;transition:left .25s,top .25s,width .25s,height .25s}
#tour.c{background:#04121ecc}#tour.c .th{display:none}
#tour .tc{position:fixed;width:min(380px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:var(--bg);color:var(--ink);border:2px solid var(--line);border-radius:20px;padding:20px;box-shadow:0 18px 50px #0007;display:grid;gap:10px}
#tour .tc:focus,#tour .tc:focus-visible{outline:none}
#tour .tn{font:600 13px Lexend,Inter,sans-serif;color:var(--mut);margin:0}
#tour h2{font-size:21px;margin:0}#tour p{margin:0}
#tour .tp{display:flex;gap:6px}#tour .tp i{width:8px;height:8px;border-radius:50%;background:var(--line)}#tour .tp i.on{width:22px;border-radius:8px;background:var(--act)}
#tour .tb{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px}#tour .tb .lk{margin-right:auto}
@media(prefers-reduced-motion:no-preference){#tour .tc.in{animation:tsobe .28s cubic-bezier(.2,.8,.3,1)}@keyframes tsobe{from{opacity:0;transform:translateY(10px)}}}
@media(prefers-reduced-motion:reduce){#tour .th{transition:none}}`;

let ativo = null;

/* passos: [{ el: seletor | função | lista (o primeiro visível vale), titulo, texto }] */
export function rodar(passos, { fim = 'Começar', aoFechar } = {}) {
  if (ativo) ativo.fecha(false);
  if (!document.getElementById('tour-css')) { const st = document.createElement('style'); st.id = 'tour-css'; st.textContent = CSS; document.head.append(st); }
  const antes = document.activeElement;
  const fundo = [...document.body.children].filter((e) => e.tagName !== 'SCRIPT' && e.tagName !== 'STYLE' && !e.inert && e.id !== 'toast');
  const raiz = document.createElement('div');
  raiz.id = 'tour';
  raiz.innerHTML = `<div class="th" aria-hidden="true"></div><div class="tc" role="dialog" aria-modal="true" aria-labelledby="tour-t" aria-describedby="tour-x" tabindex="-1">
<p class="tn" id="tour-n"></p><h2 id="tour-t"></h2><p id="tour-x"></p><div class="tp" aria-hidden="true"></div>
<div class="tb"><button type="button" class="lk" data-t="pula">Pular o tour</button><button type="button" class="btn" data-t="volta">Voltar</button><button type="button" class="btn p" data-t="vai">Próximo</button></div></div>`;
  document.body.append(raiz);
  fundo.forEach((e) => { e.inert = true; });
  const furo = raiz.querySelector('.th'), card = raiz.querySelector('.tc'), bVolta = raiz.querySelector('[data-t=volta]'), bVai = raiz.querySelector('[data-t=vai]');
  let i = 0, alvo = null, raf = 0;

  const poe = () => {
    const vw = innerWidth, vh = innerHeight, m = 12, pad = 8;
    if (alvo && !alvo.isConnected) alvo = visivel(passos[i].el); /* a tela foi redesenhada (ex.: progresso chegou da conta) */
    if (!alvo) {
      raiz.classList.add('c'); /* passo sem destaque: a tela toda escurece */
      furo.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0`;
      card.style.left = Math.max(m, (vw - card.offsetWidth) / 2) + 'px';
      card.style.top = Math.max(m, (vh - card.offsetHeight) / 2) + 'px';
      return;
    }
    raiz.classList.remove('c');
    const r = alvo.getBoundingClientRect();
    const x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad);
    const w = Math.min(vw - x - 4, r.width + pad * 2), h = Math.min(vh - y - 4, r.height + pad * 2);
    furo.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let top = y + h + m;
    if (top + ch > vh - m) top = y - ch - m;                                  /* não cabe embaixo: vai para cima */
    if (top < m) top = Math.max(m, Math.min(vh - ch - m, y + h / 2 - ch / 2)); /* nem em cima: por cima, no meio */
    card.style.left = Math.max(m, Math.min(vw - cw - m, r.left + r.width / 2 - cw / 2)) + 'px';
    card.style.top = top + 'px';
  };
  const laco = () => { poe(); raf = requestAnimationFrame(laco); }; /* acompanha rolagem, giro da tela e telas que mudam */

  const mostra = (n) => {
    i = Math.max(0, Math.min(passos.length - 1, n));
    const p = passos[i];
    alvo = visivel(p.el);
    if (alvo) {
      const r = alvo.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) alvo.scrollIntoView({ block: 'center', behavior: parado() ? 'auto' : 'smooth' });
    }
    raiz.querySelector('#tour-n').textContent = `Passo ${i + 1} de ${passos.length}`;
    raiz.querySelector('#tour-t').textContent = p.titulo;
    raiz.querySelector('#tour-x').textContent = p.texto;
    raiz.querySelector('.tp').innerHTML = passos.map((_, k) => `<i${k === i ? ' class="on"' : ''}></i>`).join('');
    bVolta.hidden = i === 0;
    bVai.textContent = i === passos.length - 1 ? fim : 'Próximo';
    card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
    poe();
    card.focus({ preventScroll: true }); /* o leitor de tela lê o título e o texto do passo */
  };
  const fecha = (feito) => {
    cancelAnimationFrame(raf);
    removeEventListener('keydown', tecla, true);
    fundo.forEach((e) => { e.inert = false; });
    raiz.remove();
    ativo = null;
    marca();
    const volta = antes && antes.isConnected && antes !== document.body ? antes : document.querySelector('[data-ajuda]');
    volta?.focus?.({ preventScroll: true });
    aoFechar?.(feito);
  };
  const vai = () => (i >= passos.length - 1 ? fecha(true) : mostra(i + 1));
  function tecla(e) {
    if (e.key === 'Escape') { e.preventDefault(); fecha(false); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); vai(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); mostra(i - 1); }
    else if (e.key === 'Enter' && e.target === card) { e.preventDefault(); vai(); }
    else if (e.key === 'Tab') { /* o foco fica dentro do cartão */
      const f = [...card.querySelectorAll('button')].filter((b) => !b.hidden);
      const a = f.indexOf(document.activeElement);
      if (e.shiftKey && a <= 0) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && (a === -1 || a === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
    e.stopPropagation(); /* as telas de questão também ouvem o teclado */
  }
  bVai.onclick = vai;
  bVolta.onclick = () => mostra(i - 1);
  raiz.querySelector('[data-t=pula]').onclick = () => fecha(false);
  furo.onclick = vai; /* tocar no destaque também avança */
  addEventListener('keydown', tecla, true);
  ativo = { fecha };
  mostra(0);
  laco();
}

/* os passos da Trilha: o que a pessoa vê na tela Hoje, no celular e no computador */
export const passosTrilha = () => [
  { titulo: 'Bem-vindo à Trilha', texto: 'Aqui você estuda para a PGE-RJ como em um jogo: uma viagem de bonde pelo Rio em que cada parada é um assunto do edital. Leva menos de um minuto para conhecer.' },
  { el: '#bora', titulo: 'Comece por aqui', texto: 'Este botão abre a sua próxima parada: um vídeo curto, 4 fases rápidas e o chefão no fim. Uma parada cabe em um bloco de 25 minutos.' },
  { el: ['.hud .placar', '#app .placar'], titulo: 'Seu placar', texto: 'A estrela é o seu nível, o fogo conta os dias seguidos de estudo e o raio mostra o XP de hoje. Uma questão por dia já mantém a sequência.' },
  { el: '.mis', titulo: 'Missões do dia', texto: 'Três missões novas por dia, cada uma vale 20 XP. Cumpra as três para abrir o baú do dia e ganhar mais 30.' },
  { el: ['#tab', '#tabs'], titulo: 'Para onde ir', texto: 'Trilha mostra o mapa das paradas. Revisão traz de volta o que você errou na hora certa. Conquistas guarda medalhas e níveis. Guia, Matérias, Simulados e Ajustes também estão aqui (no celular, em Mais).' },
  { el: ['.hud [data-tema]', '#nav [data-tema]'], titulo: 'Tema claro ou escuro', texto: 'Toque no sol ou na lua para trocar o tema quando quiser. A Trilha também segue o tema do aparelho.' },
  { el: '#dica:not([hidden])', titulo: 'Lembrete e Trilha no celular', texto: 'Ligue um lembrete diário para não perder a sequência e instale a Trilha na tela de início, como um aplicativo. Os dois ficam em Ajustes.' },
  { el: ['.hud [data-ajuda]', '#nav [data-ajuda]'], titulo: 'Rever quando quiser', texto: 'Este botão com ponto de interrogação abre o tour de novo. Os vídeos tocam aqui mesmo, sem sair da Trilha. Bons estudos!' },
];
