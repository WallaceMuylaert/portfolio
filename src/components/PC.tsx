import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { pronta, useAberto } from '../lib/carga';
import type { PC3D } from '../lib/pc3d';
import imagem from '../assets/pc.webp';

const CORES = [['Verde', '#19e68c'], ['Azul', '#1fa8ff'], ['Violeta', '#a05cff'], ['Vermelho', '#ff2e55'], ['Âmbar', '#ffb01f']];

// O PC em 3D. A foto pronta aparece na hora; o 3D entra por cima quando termina de carregar.
// A cor da luz vale para o site todo, pela variável --luz.
export default function PC() {
  const tela = useRef<HTMLCanvasElement>(null);
  const pc = useRef<PC3D | null>(null);
  const [pronto, setPronto] = useState(false);
  const [ligado, setLigado] = useState(true);
  const aberto = useAberto();
  const [cor, setCor] = useState(CORES[0][1]);

  useEffect(() => {
    document.documentElement.style.setProperty('--luz', cor);
    pc.current?.luz(cor);
  }, [cor, pronto]);
  // O PC acende quando a tela de abertura sai.
  useEffect(() => { pc.current?.ligar(ligado && aberto); }, [ligado, pronto, aberto]);

  useEffect(() => {
    const canvas = tela.current!;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const limpa: (() => void)[] = [];
    let fora = false;
    const ouve = (alvo: EventTarget, nome: string, fn: (e: any) => void) => { alvo.addEventListener(nome, fn, { passive: true }); limpa.push(() => alvo.removeEventListener(nome, fn)); };
    if (quieto) return undefined;
    import('../lib/pc3d').then(({ criaPC }) => {
      pronta('pcBaixou');
      if (fora) return;
      const p = criaPC(canvas, { cor: CORES[0][1] });
      p.ligar(false);
      pc.current = p;
      limpa.push(() => { pc.current = null; p.fim(); });
      const olho = new IntersectionObserver(([e]) => (e.isIntersecting ? p.anda() : p.para()));
      olho.observe(canvas);
      limpa.push(() => olho.disconnect());
      ouve(window, 'pointermove', (e: PointerEvent) => e.pointerType === 'mouse' && p.olha(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5));
      let y = window.scrollY;
      ouve(window, 'scroll', () => { p.acelera(Math.abs(window.scrollY - y) / 14); y = window.scrollY; });
      // Se a placa de vídeo falhar, fica a foto.
      ouve(canvas, 'webglcontextlost', () => { olho.disconnect(); p.para(); setPronto(false); });
      // O primeiro quadro é o mais pesado: o aparelho prepara a cena inteira nele.
      p.quadroUnico();
      requestAnimationFrame(() => requestAnimationFrame(() => { if (!fora && !p.renderer.getContext().isContextLost()) setPronto(true); pronta('pcLigou'); }));
    }).catch(() => { pronta('pcBaixou'); pronta('pcLigou'); /* sem WebGL: fica a foto */ });
    return () => { fora = true; limpa.forEach((f) => f()); };
  }, []);

  return (
    <div className={`pc${pronto ? ' pronto' : ''}${ligado ? '' : ' desligado'}`}>
      <button type="button" className="pc-tela" onClick={() => setLigado(!ligado)} aria-label={ligado ? 'Desligar o computador' : 'Ligar o computador'}>
        <img src={imagem} alt="" width="1170" height="1170" {...{ fetchpriority: 'high' }} />
        <canvas ref={tela} aria-hidden="true" />
      </button>
      <div className="cores" role="group" aria-label="Cor da luz">
        {CORES.map(([nome, c]) => (
          <button key={c} type="button" aria-label={nome} aria-pressed={cor === c} style={{ '--c': c } as CSSProperties} onClick={() => { setCor(c); setLigado(true); }} />
        ))}
      </div>
    </div>
  );
}
