import { Heart } from 'lucide-react';
import { APOIO } from '../dados';
import { useIdioma } from '../idiomas';
import { linkDeApoio } from '../lib/apoio';
import './apoiar.css';

const BASE: string = import.meta.env.VITE_APOIO_URL || APOIO;

// Usado no rodapé do portfólio e no do Pig Head. "origem" marca de onde veio o apoio no Stripe;
// sem ela, vale o idioma da página (portfolio-pt, portfolio-en, portfolio-es).
export default function Apoiar({ origem }: { origem?: string }) {
  const { t, idioma } = useIdioma();
  const href = linkDeApoio(BASE, origem ?? `portfolio-${idioma}`);
  if (!href) return null;
  return (
    <a className="apoiar" href={href} target="_blank" rel="noopener noreferrer" aria-label={t.contato.apoiarRotulo}>
      <Heart size={16} aria-hidden /> {t.contato.apoiar}
    </a>
  );
}
