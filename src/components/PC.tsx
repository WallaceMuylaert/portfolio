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
import escuroP from '../assets/pc-600.webp';
import claraP from '../assets/pc-claro-600.webp';

const TROCA = 8000; // tempo de cada nicho enquanto ninguém escolhe: dá para ver a tela se arrumar e ler

// O PC em 3D. Ele nasce por baixo da tela de abertura, já aceso e na cor certa, e só então a abertura sai.
// Em aparelho fraco a abertura não espera mais que uns segundos: a foto do mesmo PC segura o lugar e o 3D entra por cima com um fade.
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
  // Os nichos só começam a passar depois do primeiro gesto da pessoa, junto com a animação do 3D.
  const [mexeu, setMexeu] = useState(false);

  // Os nichos passam sozinhos até a pessoa escolher um. Fora da tela param, para o site não mudar durante a leitura.
  const passa = aberto && mexeu && visivel && ligado && !escolheu && !quieto;
  useEffect(() => {
    if (!passa) return undefined;
    const t = setTimeout(() => setQual((qual + 1) % NICHOS.length), TROCA);
    return () => clearTimeout(t);
  }, [passa, qual]);

  useEffect(() => {
    document.documentElement.style.setProperty('--luz', cor);
    pc.current?.luz(cor);
    pc.current?.pinta();
  }, [cor, pronto]);
  useEffect(() => { pc.current?.tema(claro); pc.current?.pinta(); }, [claro, pronto]);
  useEffect(() => { pc.current?.ligar(ligado); pc.current?.pinta(); }, [ligado, pronto]);
  // O 3D carrega em paralelo; estas referências dizem a ele como a página já está quando ele fica pronto.
  const agora = useRef({ ligado, cor });
  agora.current = { ligado, cor };

  useEffect(() => {
    const canvas = tela.current!;
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const limpa: (() => void)[] = [];
    let fora = false;
    const ouve = (alvo: EventTarget, nome: string, fn: (e: any) => void) => { alvo.addEventListener(nome, fn, { passive: true }); limpa.push(() => alvo.removeEventListener(nome, fn)); };
    const GESTOS = ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'keydown']; // sem 'scroll': o próprio site rola sozinho ao abrir
    let acordou = false, decide = () => {}, solta = () => {};
    const gesto = new Promise<void>((ok) => { solta = ok; });
    const acorda = () => { acordou = true; setMexeu(true); solta(); GESTOS.forEach((g) => window.removeEventListener(g, acorda)); decide(); };
    GESTOS.forEach((g) => window.addEventListener(g, acorda, { passive: true }));
    limpa.push(() => GESTOS.forEach((g) => window.removeEventListener(g, acorda)));
    if (quieto) return () => limpa.forEach((f) => f());
    // Começa já, durante a tela de abertura: ela espera o 3D ficar pronto (com teto de tempo, em carga.ts).
    // Sem placa de vídeo, a cena levaria segundos para montar e seguraria a abertura: aí a página abre com a foto
    // e o 3D monta no primeiro gesto da pessoa, entrando por cima da foto com um fade, no mesmo lugar.
    import('../lib/qualidade').then(async ({ nivelInicial, sondaAparelho, semPlaca }) => {
      const aparelho = sondaAparelho();
      if (semPlaca(aparelho)) { pronta('pc'); await gesto; }
      const { criaPC } = await import('../lib/pc3d');
      if (fora) return;
      // Todo aparelho recebe o 3D; o nível de detalhe é que muda, e continua se ajustando pelo tempo de cada quadro.
      const p = criaPC(canvas, { cor: NICHOS[0].cor, claro: document.documentElement.dataset.tema === 'claro', nivel: nivelInicial(aparelho) });
      p.ligar(agora.current.ligado);
      p.luz(agora.current.cor);
      pc.current = p;
      limpa.push(() => { pc.current = null; p.fim(); });
      ouve(window, 'pointermove', (e: PointerEvent) => e.pointerType === 'mouse' && p.olha(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5));
      let y = window.scrollY;
      ouve(window, 'scroll', () => { p.acelera(Math.abs(window.scrollY - y) / 14); y = window.scrollY; });
      // O primeiro quadro é o mais pesado: os shaders compilam antes, sem travar a página, onde o aparelho permite.
      // Ele já sai no estado final (aceso, na cor e no tema da página), igual à foto que estava no lugar.
      p.firme();
      await p.prepara().catch(() => p.quadroUnico());
      if (fora) return;
      // Dois quadros depois o desenho já está na tela: aí o canvas aparece e a abertura pode sair.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (fora || p.renderer.getContext().isContextLost()) return;
        setPronto(true);
        pronta('pc');
      }));
      // Só anima com o PC na tela, e a partir do primeiro gesto da pessoa (mexer o mouse, tocar, usar a roda do mouse, teclar).
      // Até lá fica o quadro parado, já pronto; assim a página abre leve até em celular simples.
      let naTela = false;
      decide = () => { if (naTela && acordou) p.anda(); else p.para(); };
      const olho = new IntersectionObserver(([e]) => { naTela = e.isIntersecting; decide(); });
      olho.observe(canvas);
      limpa.push(() => olho.disconnect());
      // Se a placa de vídeo falhar, fica a foto.
      ouve(canvas, 'webglcontextlost', () => { olho.disconnect(); p.para(); setPronto(false); });
    }).catch(() => { /* sem WebGL: fica a foto */ });
    return () => { fora = true; limpa.forEach((f) => f()); };
  }, []);

  return (
    <div ref={caixa} className={`pc${pronto ? ' pronto' : ''}${ligado ? '' : ' desligado'}`}>
      <div className="pc-cena">
        {/* Tocar no próprio PC também liga e desliga; para o teclado existe o botão logo abaixo. */}
        <div className="pc-tela" onClick={() => setLigado(!ligado)}>
          <img src={claro ? clara : escuro} srcSet={claro ? `${claraP} 600w, ${clara} 1170w` : `${escuroP} 600w, ${escuro} 1170w`} sizes="(max-width: 900px) 92vw, 600px" alt="" width="1170" height="1170" {...{ fetchpriority: 'high' }} />
          <canvas ref={tela} aria-hidden="true" />
        </div>
        <Tela key={qual} cena={cena} textos={nicho} ligada={ligado} anda={visivel && aberto} />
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
