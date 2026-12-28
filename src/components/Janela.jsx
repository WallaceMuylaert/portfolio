import React, { useEffect, useState } from 'react';
import foto from '../assets/wallace.webp';

// A janela abre sozinha quando a página carrega. Tocar nela abre e fecha.
export default function Janela() {
  const [aberta, setAberta] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAberta(true), 450);
    return () => clearTimeout(t);
  }, []);
  return (
    <button
      type="button"
      className={aberta ? 'janela aberta' : 'janela'}
      onClick={() => setAberta(!aberta)}
      aria-label={aberta ? 'Fechar a janela' : 'Abrir a janela'}
    >
      <span className="moldura">
        <img src={foto} alt="Wallace Barbosa sorrindo, com o centro do Rio ao fundo" width="840" height="1118" fetchpriority="high" />
        <span className="folha esq" aria-hidden="true"><i /><i /></span>
        <span className="folha dir" aria-hidden="true"><i /><i /></span>
      </span>
      <span className="peitoril" aria-hidden="true">
        <svg viewBox="0 0 130 110" className="vaso">
          <g className="planta">
            <path d="M64 74C62 52 48 44 38 30M64 74C66 50 78 42 92 34M64 74C64 50 64 38 63 18" stroke="#1f6b55" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M52 50c-12 2-20-4-22-12 12-2 20 3 22 12ZM76 52c12 3 21-3 24-11-12-3-21 2-24 11Z" fill="#2f8a6b" />
            <g fill="#f0694f"><circle cx="38" cy="27" r="10" /><circle cx="93" cy="31" r="10" /><circle cx="63" cy="15" r="12" /></g>
            <g fill="#ffd45c"><circle cx="38" cy="27" r="4" /><circle cx="93" cy="31" r="4" /><circle cx="63" cy="15" r="5" /></g>
          </g>
          <path d="M40 72h48l-6 38H46Z" fill="#c9553c" /><path d="M36 68h56v10H36Z" fill="#dd6a4e" />
        </svg>
        <svg viewBox="0 0 90 80" className="xicara">
          <path className="fumaca" d="M34 30c-6-8 6-12 0-22M48 30c-6-8 6-12 0-22" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M66 46c16-3 16 20-2 18" stroke="#fff" strokeWidth="6" fill="none" />
          <path d="M16 40h52c0 24-8 36-26 36S16 64 16 40Z" fill="#fff" /><path d="M16 40h52v6H16Z" fill="#6a3f2b" />
        </svg>
      </span>
    </button>
  );
}
