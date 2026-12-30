import { useEffect } from 'react';
import { IDIOMAS, SITE, monta, useIdioma } from '../idiomas';

// Mantém título, descrição e idioma certos quando a pessoa muda de página ou de idioma sem recarregar.
// Na primeira visita eles já vêm prontos do servidor (scripts/paginas.mjs).
export function useCabeca(titulo: string, descricao: string) {
  const { idioma, caminho } = useIdioma();
  useEffect(() => {
    document.title = titulo;
    document.documentElement.lang = IDIOMAS.find((i) => i.id === idioma)!.codigo;
    document.querySelector('meta[name=description]')?.setAttribute('content', descricao);
    document.querySelector('link[rel=canonical]')?.setAttribute('href', SITE + monta(idioma, caminho));
  }, [titulo, descricao, idioma, caminho]);
}
