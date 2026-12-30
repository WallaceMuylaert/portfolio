import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, Power } from 'lucide-react';
import { NICHOS } from '../dados';
import { useIdioma } from '../idiomas';
import { pronta, useAberto } from '../lib/carga';
import type { PC3D } from '../lib/pc3d';
import Tela from './Tela';
import { useClaro } from '../lib/tema';
import escuro from '../assets/pc.webp';
import clara from '../assets/pc-claro.webp';

const TROCA = 8000; // tempo de cada nicho enquanto ninguém escolhe: dá para ver a tela se arrumar e ler

// O PC em 3D. A foto pronta aparece na hora; o 3D entra por cima quando termina de carregar.
// A cor da luz vale para o site todo, pela variável --luz.
export default function PC() {
  const tela = useRef<HTMLCanvasElement>(null);
  const pc = useRef<PC3D | null>(null);
  const [pronto, setPronto] = useState(false);
  const [ligado, setLigado] = useState(true);
  const aberto = useAberto();
  const claro = useClaro();
  const { t: { pc: t }, para } = useIdioma();
  const [qual, setQual] = useState(0);
  const { cor, cena, publico } = NICHOS[qual];
  const nicho = t.nichos[qual];
  const [escolheu, setEscolheu] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const visivel = useInView(caixa, { amount: 0.3 });
  const quieto = useReducedMotion();

  // Os nichos passam sozinhos até a pessoa escolher um. Fora da tela param, para o site não mudar durante a leitura.
  const passa = aberto && visivel && ligado && !escolheu && !quieto;
  useEffect(() => {
    if (!passa) return undefined;
    const t = setTimeout(() => setQual((qual + 1) % NICHOS.length), TROCA);
    return () => clearTimeout(t);
  }, [passa, qual]);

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
      const p = criaPC(canvas, { cor: NICHOS[0].cor, claro: document.documentElement.dataset.tema === 'claro' });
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
        <Tela key={qual} cena={cena} textos={nicho} ligada={ligado && aberto} anda={visivel} />
      </div>
      <div className="pc-painel">
        <button type="button" className="liga" onClick={() => setLigado(!ligado)}><Power size={19} aria-hidden /> {ligado ? t.desligar : t.ligar}</button>
        <p aria-live={passa ? 'off' : 'polite'}>
          {ligado ? nicho.frase : t.apagado}{' '}
          {ligado && <Link to={publico ? para(`/para-${publico}`) : '#solucoes'} aria-label={`${t.ver}: ${nicho.nome}`}>{t.ver} <ArrowRight size={16} aria-hidden /></Link>}
        </p>
        <div className="nichos" role="group" aria-label={t.cor}>
          {NICHOS.map((n, i) => (
            <button key={n.cor} type="button" aria-pressed={qual === i} style={{ '--c': n.cor } as CSSProperties} onClick={() => { setQual(i); setEscolheu(true); setLigado(true); }}>{t.nichos[i].nome}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
