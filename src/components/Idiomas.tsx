import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, ChevronDown } from 'lucide-react';
import { IDIOMAS, monta, useIdioma, type Idioma } from '../idiomas';

// Desenhadas aqui porque o Windows não mostra as bandeiras em emoji.
const BANDEIRAS: Record<Idioma, ReactNode> = {
  pt: (
    <>
      <path fill="#009c3b" d="M0 0h28v20H0z" />
      <path fill="#ffdf00" d="M14 2.4 25.2 10 14 17.6 2.8 10z" />
      <circle cx="14" cy="10" r="4.4" fill="#002776" />
      <path d="M9.9 8.9q4.6-.7 8.3 2.4" fill="none" stroke="#fff" strokeWidth="1.1" />
    </>
  ),
  en: (
    <>
      <path fill="#fff" d="M0 0h28v20H0z" />
      <path stroke="#b22234" strokeWidth="1.54" d="M0 .77h28M0 3.85h28M0 6.92h28M0 10h28M0 13.08h28M0 16.15h28M0 19.23h28" />
      <path fill="#3c3b6e" d="M0 0h12.5v10.77H0z" />
      <path stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="0 2.6" d="M1.7 2h10M3 4.3h8M1.7 6.6h10M3 8.9h8" />
    </>
  ),
  es: (
    <>
      <path fill="#aa151b" d="M0 0h28v20H0z" />
      <path fill="#f1bf00" d="M0 5h28v10H0z" />
      <path fill="#aa151b" d="M7 7.6h4v3.2q0 2-2 2.4-2-.4-2-2.4z" />
    </>
  ),
};
const Bandeira = ({ id }: { id: Idioma }) => <svg className="bandeira" viewBox="0 0 28 20" aria-hidden="true">{BANDEIRAS[id]}</svg>;

// Menu de idiomas. São links de verdade, para o Google achar as outras versões; trocar mantém a pessoa no mesmo ponto da página.
export default function Idiomas({ aoTrocar }: { aoTrocar?: () => void }) {
  const { idioma, caminho, t } = useIdioma();
  const { hash } = useLocation();
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useId();
  const atual = IDIOMAS.find((i) => i.id === idioma)!;

  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e: Event) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); };
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // fecha só esta lista, e não o menu do celular junto
      setAberto(false);
      botao.current?.focus();
    };
    document.addEventListener('pointerdown', fora);
    document.addEventListener('focusin', fora);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fora);
      document.removeEventListener('focusin', fora);
      document.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  return (
    <div className="idiomas" ref={caixa}>
      <button ref={botao} type="button" className="idioma-btn" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-controls={lista} aria-label={`${t.topo.idioma}: ${atual.nome}`}>
        <Bandeira id={idioma} /> {atual.nome} <ChevronDown size={17} aria-hidden />
      </button>
      <ul id={lista} hidden={!aberto}>
        {IDIOMAS.map((i) => (
          <li key={i.id}>
            <Link to={monta(i.id, caminho + hash)} lang={i.codigo} hrefLang={i.codigo} aria-current={i.id === idioma || undefined} onClick={() => { setAberto(false); botao.current?.focus({ preventScroll: true }); aoTrocar?.(); }}>
              <Bandeira id={i.id} /> {i.nome} {i.id === idioma && <Check size={17} aria-hidden />}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
