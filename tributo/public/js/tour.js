// Tour guiado de primeiro uso: destaca uma parte da tela de cada vez, com uma
// explicação curta, Próximo, Voltar e Pular. Lembra por aparelho que já foi visto.
// Sem dependências: um "buraco" com sombra gigante faz o destaque (box-shadow),
// e o cartão se posiciona embaixo ou em cima do que está destacado.
(function (K) {
  'use strict';

  const SEEN = 'tributo.tour.';
  function seen(key) { try { return localStorage.getItem(SEEN + key) === '1'; } catch (e) { return false; } }
  function markSeen(key) { try { localStorage.setItem(SEEN + key, '1'); } catch (e) { /* ok */ } }

  let active = null;

  // steps: [{ el: '#seletor' | () => Element, title, text, before() }]
  function run(key, steps, opts) {
    opts = opts || {};
    if (active) active.close(false);
    const root = document.createElement('div');
    root.id = 'tour';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.innerHTML = '<div class="tour-hole"></div><div class="tour-card" tabindex="-1">' +
      '<p class="tour-count"></p><h2 class="tour-title"></h2><p class="tour-text"></p>' +
      '<div class="tour-dots" aria-hidden="true"></div>' +
      '<div class="tour-btns"><button class="tour-skip" type="button">Pular</button>' +
      '<span class="flex-1"></span><button class="tour-back ghost" type="button">Voltar</button>' +
      '<button class="tour-next btn" type="button">Próximo</button></div></div>';
    document.body.appendChild(root);
    const hole = root.querySelector('.tour-hole');
    const card = root.querySelector('.tour-card');
    let i = 0, target = null, raf = 0;

    function find(s) {
      if (!s.el) return null;
      const e = typeof s.el === 'function' ? s.el() : document.querySelector(s.el);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? e : null; // escondido: cartão no centro
    }
    function place() {
      const vw = window.innerWidth, vh = window.innerHeight, pad = 8;
      if (!target) {
        hole.style.cssText = 'left:50%;top:50%;width:0;height:0';
        card.style.left = Math.max(12, (vw - card.offsetWidth) / 2) + 'px';
        card.style.top = Math.max(12, (vh - card.offsetHeight) / 2) + 'px';
        return;
      }
      const r = target.getBoundingClientRect();
      const x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad);
      const w = Math.min(vw - x - 4, r.width + pad * 2), h = Math.min(vh - y - 4, r.height + pad * 2);
      hole.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px';
      const cw = card.offsetWidth, ch = card.offsetHeight;
      let top = y + h + 12;
      if (top + ch > vh - 12) top = y - ch - 12;           // não cabe embaixo: vai para cima
      if (top < 12) top = Math.max(12, Math.min(vh - ch - 12, y + h / 2 - ch / 2)); // nem em cima: do lado
      let left = r.left + r.width / 2 - cw / 2;
      left = Math.max(12, Math.min(vw - cw - 12, left));
      card.style.left = left + 'px';
      card.style.top = top + 'px';
    }
    function loop() { place(); raf = requestAnimationFrame(loop); } // acompanha rolagem e telas que mudam
    async function show(n) {
      i = Math.max(0, Math.min(steps.length - 1, n));
      const s = steps[i];
      if (s.before) { try { await s.before(); } catch (e) { /* segue */ } }
      await new Promise((r) => setTimeout(r, s.before ? 120 : 0));
      target = find(s);
      if (target && target.scrollIntoView) target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      root.querySelector('.tour-count').textContent = (i + 1) + ' de ' + steps.length;
      root.querySelector('.tour-title').textContent = s.title;
      root.querySelector('.tour-text').textContent = s.text;
      root.querySelector('.tour-dots').innerHTML = steps.map((_, k) => '<i' + (k === i ? ' class="on"' : '') + '></i>').join('');
      root.querySelector('.tour-back').hidden = i === 0;
      root.querySelector('.tour-next').textContent = i === steps.length - 1 ? (opts.last || 'Começar') : 'Próximo';
      card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
      card.focus({ preventScroll: true });
    }
    function close(done) {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey, true);
      root.remove();
      active = null;
      markSeen(key);
      if (opts.onClose) opts.onClose(done);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
      e.stopPropagation();
    }
    function next() { if (i >= steps.length - 1) close(true); else show(i + 1); }
    root.querySelector('.tour-next').onclick = next;
    root.querySelector('.tour-back').onclick = () => show(i - 1);
    root.querySelector('.tour-skip').onclick = () => close(false);
    hole.onclick = next; // tocar no destaque também avança
    document.addEventListener('keydown', onKey, true);
    active = { close };
    show(0);
    loop();
  }

  K.Tour = { run, seen, reset(key) { try { localStorage.removeItem(SEEN + key); } catch (e) { /* ok */ } }, get open() { return !!active; } };
})(window.K = window.K || {});
