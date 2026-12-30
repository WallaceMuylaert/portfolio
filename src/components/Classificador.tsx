import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight, Construction, FileText, HeartPulse, IdCard, Pause, Play, Receipt, UserRound, type LucideIcon } from 'lucide-react';
import { useIdioma } from '../idiomas';
import { COMUNS_EN, COMUNS_ES, EXEMPLOS_EN, EXEMPLOS_ES } from '../idiomas/exemplos';
import { classifica, palavras, treina, type Assunto, type Pista } from '../lib/classificador';

type Destino = Assunto | 'pessoa';

// Cada idioma aprende com as próprias frases.
const TREINOS = { pt: () => treina(), en: () => treina(EXEMPLOS_EN, new Set(COMUNS_EN)), es: () => treina(EXEMPLOS_ES, new Set(COMUNS_ES)) };
const ICONES: Record<Destino, LucideIcon> = { saude: HeartPulse, tributos: Receipt, servidor: IdCard, cidade: Construction, contratos: FileText, pessoa: UserRound };
const DESTINOS = Object.keys(ICONES) as Destino[];
const POR_PALAVRA = 70;
const VIAGEM = 650;
const LEITURA = 3200;

// As palavras acendem na ordem da leitura; as que pesaram na escolha ficam marcadas.
function Mensagem({ texto, pistas, lendo }: { texto: string; pistas: Pista[]; lendo: boolean }) {
  const raizes = new Set(pistas.map((p) => p.raiz));
  let n = 0;
  return texto.split(/(\s+)/).map((t, i) => {
    if (!t.trim()) return t;
    const forte = palavras(t).some((p) => raizes.has(p.raiz));
    const estilo = lendo ? { animationDelay: `${n++ * POR_PALAVRA}ms` } : undefined;
    return forte ? <mark key={i} style={estilo}>{t}</mark> : <span key={i} style={estilo}>{t}</span>;
  });
}

export default function Classificador() {
  const { idioma, t: { triagem: t } } = useIdioma();
  const modelo = useMemo(TREINOS[idioma], [idioma]);
  const quieto = useReducedMotion();
  const caixa = useRef<HTMLDivElement>(null);
  const visivel = useInView(caixa, { amount: 0.15 });
  const [vez, setVez] = useState(0);
  const [proprio, setProprio] = useState('');
  const [chegou, setChegou] = useState(false);
  const [sozinho, setSozinho] = useState(true);
  const [contagem, setContagem] = useState<Partial<Record<Destino, number>>>({});

  const escreveu = proprio.trim() !== '';
  const texto = escreveu ? proprio : t.fila[vez % t.fila.length];
  const r = useMemo(() => classifica(texto, modelo), [texto, modelo]);
  const destino: Destino = !r || r.duvida ? 'pessoa' : r.ordem[0].id;
  const anda = sozinho && !quieto && !escreveu;
  const mostra = escreveu || quieto || chegou;

  // Lê, manda para a gaveta e, no modo automático, chama a próxima.
  useEffect(() => {
    if (escreveu || !visivel) return undefined;
    setChegou(false);
    const espera = setTimeout(() => {
      setChegou(true);
      setContagem((c) => ({ ...c, [destino]: (c[destino] ?? 0) + 1 }));
    }, quieto ? 0 : t.fila[vez % t.fila.length].split(' ').length * POR_PALAVRA + VIAGEM);
    return () => clearTimeout(espera);
  }, [vez, escreveu, visivel, quieto, destino, t]);
  useEffect(() => {
    if (!anda || !chegou || !visivel) return undefined;
    const espera = setTimeout(() => setVez((v) => v + 1), LEITURA);
    return () => clearTimeout(espera);
  }, [anda, chegou, visivel]);

  const lugar = DESTINOS.indexOf(destino);
  const meio = ((lugar + 0.5) / DESTINOS.length) * 100;
  const espera = escreveu ? 0 : (texto.split(' ').length * POR_PALAVRA) / 1000;
  const linhas = (caminhos: string[]) => (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">{caminhos.map((d) => <path key={d} d={d} />)}</svg>
  );
  const fio = (d: string, classe: string, todos: string[]) => (
    <div className={`fios ${classe}`} aria-hidden="true">
      {linhas(todos)}
      {visivel && <div className="aceso" key={escreveu ? `p${destino}` : vez} style={{ animationDelay: `${espera}s` }}>{linhas([d])}</div>}
    </div>
  );
  const alturas = DESTINOS.map((_, i) => ((i + 0.5) / DESTINOS.length) * 100);
  const curva = (y: number) => `M0 50C55 50 45 ${y} 100 ${y}`;
  const desce = (y: number) => `M30 0V${y}H100`;

  let resultado: ReactNode = t.nenhuma;
  if (r && !r.duvida) resultado = <>{t.vai}<b>{t.assuntos[r.ordem[0].id]}</b>{t.certeza.replace('{p}', r.ordem[0].p > 0.99 ? t.quaseTudo : `${Math.round(r.ordem[0].p * 100)}%`)}</>;
  else if (r) resultado = <>{t.parece}<b>{t.assuntos[r.ordem[0].id]}</b>{t.duvida}</>;

  return (
    <div className="demo triagem">
      <div className="triagem-palco" ref={caixa}>
        <div className="mensagem">
          <p className={escreveu ? 'mensagem-texto' : 'mensagem-texto lendo'} key={escreveu ? 'proprio' : vez}>
            <Mensagem texto={texto} pistas={r?.pistas ?? []} lendo={!escreveu} />
          </p>
          <p className="veredito" aria-live={anda || escreveu ? 'off' : 'polite'}>
            {mostra ? resultado : <span className="lendo-aviso">{t.lendo}</span>}
          </p>
        </div>
        {fio(curva(meio), 'deitado', alturas.map(curva))}
        <div className="gavetas-area">
          {fio(desce(meio), 'em-pe', alturas.map(desce))}
          <ul className="gavetas">
            {DESTINOS.map((id) => {
              const Icone = ICONES[id];
              return (
                <li key={id} className={mostra && id === destino ? 'recebeu' : ''}>
                  <Icone size={24} strokeWidth={1.8} aria-hidden />
                  <span>{t.assuntos[id]}</span>
                  {!!contagem[id] && <motion.b key={contagem[id]} initial={{ scale: 1.7 }} animate={{ scale: 1 }} aria-label={`${contagem[id]} ${t.recebidas}`}>{contagem[id]}</motion.b>}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="botoes">
        <button type="button" className="btn vazado" onClick={() => { setProprio(''); setSozinho(false); setVez(vez + 1); }}>{t.proxima} <ArrowRight size={19} aria-hidden /></button>
        {!quieto && (
          <button type="button" className="pausa" onClick={() => setSozinho(!sozinho)}>
            {sozinho ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}{sozinho ? t.pausar : t.continuar}
          </button>
        )}
      </div>
      <div className="triagem-sua">
        <label htmlFor="cl-texto">{t.tente}</label>
        <textarea id="cl-texto" rows={2} maxLength={400} value={proprio} placeholder={t.dica} onChange={(e) => setProprio(e.target.value)} />
        <p className="sua-resposta" aria-live="polite">{escreveu && resultado}</p>
      </div>
      <p className="demo-nota">{t.nota}</p>
    </div>
  );
}
