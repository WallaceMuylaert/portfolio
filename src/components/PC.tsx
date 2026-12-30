import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { Power } from 'lucide-react';
import { useIdioma } from '../idiomas';
import { pronta, useAberto } from '../lib/carga';
import type { PC3D } from '../lib/pc3d';
import Tela from './Tela';
import { useClaro } from '../lib/tema';
import escuro from '../assets/pc.webp';
import clara from '../assets/pc-claro.webp';

const TROCA = 5000; // tempo de cada cor enquanto ninguém escolhe
const CORES = ['#19e68c', '#1fa8ff', '#a05cff', '#ff2e55', '#ffb01f']; // verde, azul, violeta, vermelho e âmbar

// O PC em 3D. A foto pronta aparece na hora; o 3D entra por cima quando termina de carregar.
// A cor da luz vale para o site todo, pela variável --luz.
export default function PC() {
  const tela = useRef<HTMLCanvasElement>(null);
  const pc = useRef<PC3D | null>(null);
  const [pronto, setPronto] = useState(false);
  const [ligado, setLigado] = useState(true);
  const aberto = useAberto();
  const claro = useClaro();
  const { pc: t } = useIdioma().t;
  const [cor, setCor] = useState(CORES[0]);
  const [escolheu, setEscolheu] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const visivel = useInView(caixa, { amount: 0.3 });
  const quieto = useReducedMotion();

  // As cores passam sozinhas até a pessoa escolher uma. Fora da tela param, para o site não mudar durante a leitura.
  const passa = aberto && visivel && ligado && !escolheu && !quieto;
  useEffect(() => {
    if (!passa) return undefined;
    const t = setTimeout(() => setCor(CORES[(CORES.indexOf(cor) + 1) % CORES.length]), TROCA);
    return () => clearTimeout(t);
  }, [passa, cor]);

  useEffect(() => {
    document.documentElement.style.setProperty('--luz', cor);
    pc.current?.luz(cor);
  }, [cor, pronto]);
  useEffect(() => { pc.current?.tema(claro); }, [claro, pronto]);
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
      const p = criaPC(canvas, { cor: CORES[0], claro: document.documentElement.dataset.tema === 'claro' });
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
    <div ref={caixa} className={`pc${pronto ? ' pronto' : ''}${ligado ? '' : ' desligado'}`}>
      <div className="pc-cena">
        {/* Tocar no próprio PC também liga e desliga; para o teclado existe o botão logo abaixo. */}
        <div className="pc-tela" onClick={() => setLigado(!ligado)}>
          <img src={claro ? clara : escuro} alt="" width="1170" height="1170" {...{ fetchpriority: 'high' }} />
          <canvas ref={tela} aria-hidden="true" />
        </div>
        <Tela ligada={ligado && aberto} anda={visivel} />
      </div>
      <div className="pc-painel">
        <p aria-live="polite">{!ligado ? t.apagado : escolheu ? t.escolheu : t.escolha}</p>
        <button type="button" className="liga" onClick={() => setLigado(!ligado)}><Power size={19} aria-hidden /> {ligado ? t.desligar : t.ligar}</button>
        <div className="cores" role="group" aria-label={t.cor}>
          {CORES.map((c, i) => (
            <button key={c} type="button" aria-label={t.cores[i]} title={t.cores[i]} aria-pressed={cor === c} style={{ '--c': c } as CSSProperties} onClick={() => { setCor(c); setEscolheu(true); setLigado(true); }} />
          ))}
        </div>
      </div>
    </div>
  );
}
