import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import pt, { type Textos } from './pt';

// O idioma vem do endereço: / é português, /en é inglês e /es é espanhol. Assim cada versão pode aparecer no Google.
export type Idioma = 'pt' | 'en' | 'es';
export const IDIOMAS: { id: Idioma; codigo: string; nome: string }[] = [
  { id: 'pt', codigo: 'pt-BR', nome: 'Português' },
  { id: 'en', codigo: 'en', nome: 'English' },
  { id: 'es', codigo: 'es', nome: 'Español' },
];
export const SITE = 'https://wbarbosa.dev.br';

const prontos: Partial<Record<Idioma, Textos>> = { pt };
const buscas: Partial<Record<Idioma, Promise<void>>> = {};

// Inglês e espanhol só são baixados por quem escolhe. Enquanto chegam, o Suspense segura a tela.
function textos(idioma: Idioma): Textos {
  const t = prontos[idioma];
  if (t) return t;
  throw (buscas[idioma] ??= (idioma === 'en' ? import('./en') : import('./es')).then(
    (m) => { prontos[idioma] = m.default; },
    () => { prontos[idioma] = pt; }, // sem internet: melhor em português do que nada
  ));
}

export function separa(pathname: string): { idioma: Idioma; caminho: string } {
  const [, prefixo, resto] = pathname.match(/^\/(en|es)(?=\/|$)(.*)$/) ?? [];
  const caminho = ((prefixo ? resto : pathname) || '/').replace(/(.)\/+$/, '$1');
  return { idioma: (prefixo as Idioma) ?? 'pt', caminho };
}

export function monta(idioma: Idioma, para: string) {
  if (idioma === 'pt') return para;
  return `/${idioma}${para.replace(/^\/(?=#|$)/, '')}`;
}

export function useIdioma() {
  const { pathname } = useLocation();
  const { idioma, caminho } = separa(pathname);
  const t = textos(idioma);
  return useMemo(() => ({ idioma, caminho, t, para: (p: string) => monta(idioma, p) }), [idioma, caminho, t]);
}
