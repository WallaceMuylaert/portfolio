import React, { useEffect, useRef, useState } from 'react';
import imagem from '../assets/pc.webp';

const CORES = [['Azul', '#1fa8ff'], ['Violeta', '#a05cff'], ['Vermelho', '#ff2e55'], ['Âmbar', '#ffb01f'], ['Verde', '#19e68c']];
const TROCA = 8000;

// O PC em 3D. A foto pronta aparece na hora; o 3D entra por cima quando termina de carregar.
// A cor da luz vale para o site todo, pela variável --luz.
export default function PC() {
  const tela = useRef(null);
  const pc = useRef(null);
  const [pronto, setPronto] = useState(false);
  const [ligado, setLigado] = useState(true);
  const [cor, setCor] = useState(CORES[0][1]);
  const [escolhida, setEscolhida] = useState(false);

  useEffect(() => {
    document.documentElement.style.setProperty('--luz', cor);
    pc.current?.luz(cor);
  }, [cor, pronto]);
  useEffect(() => { pc.current?.ligar(ligado); }, [ligado, pronto]);

  // Troca de cor sozinho até a pessoa escolher uma.
  useEffect(() => {
    if (escolhida || !pronto || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const t = setInterval(() => setCor((c) => CORES[(CORES.findIndex((x) => x[1] === c) + 1) % CORES.length][1]), TROCA);
    return () => clearInterval(t);
  }, [escolhida, pronto]);

  useEffect(() => {
    const canvas = tela.current;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const limpa = [];
    let fora = false;
    const ouve = (alvo, nome, fn) => { alvo.addEventListener(nome, fn, { passive: true }); limpa.push(() => alvo.removeEventListener(nome, fn)); };
    if (quieto) return undefined;
    import('../lib/pc3d').then(({ criaPC }) => {
      if (fora) return;
      const p = criaPC(canvas, { cor: CORES[0][1] });
      pc.current = p;
      limpa.push(() => { pc.current = null; p.fim(); });
      const olho = new IntersectionObserver(([e]) => (e.isIntersecting ? p.anda() : p.para()));
      olho.observe(canvas);
      limpa.push(() => olho.disconnect());
      ouve(window, 'pointermove', (e) => e.pointerType === 'mouse' && p.olha(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5));
      let y = window.scrollY;
      ouve(window, 'scroll', () => { p.acelera(Math.abs(window.scrollY - y) / 14); y = window.scrollY; });
      ouve(canvas, 'webglcontextlost', () => setPronto(false));
      setTimeout(() => !fora && setPronto(true), 120);
    }).catch(() => { /* sem WebGL: fica a foto */ });
    return () => { fora = true; limpa.forEach((f) => f()); };
  }, []);

  return (
    <div className={`pc${pronto ? ' pronto' : ''}${ligado ? '' : ' desligado'}`}>
      <button type="button" className="pc-tela" onClick={() => setLigado(!ligado)} aria-label={ligado ? 'Desligar o computador' : 'Ligar o computador'}>
        <img src={imagem} alt="" width="1170" height="1170" fetchpriority="high" />
        <canvas ref={tela} aria-hidden="true" />
      </button>
      <div className="cores" role="group" aria-label="Cor da luz">
        {CORES.map(([nome, c]) => (
          <button key={c} type="button" aria-label={nome} aria-pressed={cor === c} style={{ '--c': c }} onClick={() => { setCor(c); setEscolhida(true); setLigado(true); }} />
        ))}
      </div>
    </div>
  );
}
