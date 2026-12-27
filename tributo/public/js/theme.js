// Temas e tamanho da tela. Roda no <head>, antes de desenhar, para não piscar.
// As cores moram em variáveis CSS (tokens): trocar o tema é trocar um atributo
// no <html>, sem recompilar nada. Um tema novo é só mais um bloco no CSS.
(function (K) {
  'use strict';
  const THEMES = {
    neon: { name: 'Neon', bar: '#0b0d17' },
    sol: { name: 'Pôr do sol', bar: '#1a0f14' },
    oceano: { name: 'Oceano', bar: '#07141a' }
  };
  const SIZES = { auto: 'Automático', compacto: 'Compacto', normal: 'Normal', grande: 'Grande' };
  const root = document.documentElement;
  function get(k, d) { try { const v = localStorage.getItem('tributo.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem('tributo.' + k, JSON.stringify(v)); } catch (e) { /* ok */ } }

  // "Automático": compacto em notebook e monitor comum, normal no celular, grande na TV
  function autoSize() {
    const w = window.innerWidth;
    if (/[?&]tv\b/.test(location.search) || w >= 1600) return 'grande';
    return w >= 768 ? 'compacto' : 'normal';
  }
  function apply(theme, size) {
    theme = THEMES[theme] ? theme : 'neon';
    size = SIZES[size] ? size : 'auto';
    root.dataset.theme = theme;
    root.dataset.size = size === 'auto' ? autoSize() : size;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = THEMES[theme].bar;
    gold = null;
  }
  let gold = null;
  // cor de destaque das notas douradas, lida do tema (para o canvas da faixa)
  function goldColor() {
    if (!gold) gold = 'rgb(' + getComputedStyle(root).getPropertyValue('--ouro').trim().split(/\s+/).join(',') + ')';
    return gold;
  }
  apply(get('theme', 'neon'), get('size', 'auto'));
  window.addEventListener('resize', () => { if (get('size', 'auto') === 'auto') root.dataset.size = autoSize(); });

  K.Theme = {
    THEMES, SIZES, goldColor,
    get theme() { return root.dataset.theme; },
    get size() { return get('size', 'auto'); },
    setTheme(t) { set('theme', t); apply(t, get('size', 'auto')); },
    setSize(s) { set('size', s); apply(get('theme', 'neon'), s); }
  };
})(window.K = window.K || {});
