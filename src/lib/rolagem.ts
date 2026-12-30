import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { separa } from '../idiomas';

// Ao trocar de página, vai para a seção do endereço (#ia) ou volta ao topo.
// Trocar só o idioma deixa a pessoa onde ela estava.
// A página de casos chega depois do endereço, por isso cada página chama isto quando já está na tela.
export function useRolagem() {
  const { pathname, hash } = useLocation();
  const { caminho } = separa(pathname);
  useLayoutEffect(() => {
    const alvo = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!alvo) {
      const topo = () => window.scrollTo({ top: 0, behavior: 'instant' });
      topo();
      // Uma rolagem suave que ainda estava andando pode empurrar a página nova alguns pixels.
      const q = requestAnimationFrame(topo);
      return () => cancelAnimationFrame(q);
    }
    const vai = () => alvo.scrollIntoView({ behavior: 'instant' });
    vai();
    // As fontes mudam a altura do texto; ajusta de novo, a menos que a pessoa já tenha rolado.
    let ativo = true;
    const y = window.scrollY;
    document.fonts?.ready.then(() => ativo && Math.abs(window.scrollY - y) < 300 && requestAnimationFrame(vai));
    return () => { ativo = false; };
  }, [caminho, hash]);
}
