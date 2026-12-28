import React, { useEffect, useState } from 'react';
import foto from '../assets/wallace.webp';
import { Pas } from './Ventoinha';

// O computador liga sozinho quando a página abre. Tocar nele liga e desliga.
export default function Computador() {
  const [ligado, setLigado] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLigado(true), 350);
    return () => clearTimeout(t);
  }, []);
  return (
    <button type="button" className={ligado ? 'pc ligado' : 'pc'} onClick={() => setLigado(!ligado)} aria-label={ligado ? 'Desligar o computador' : 'Ligar o computador'}>
      <svg viewBox="0 0 580 480" role="img" aria-label="Foto de Wallace Barbosa na tela de um computador com três ventoinhas">
        <defs>
          <clipPath id="tela"><rect x="38" y="34" width="256" height="318" rx="5" /></clipPath>
          <clipPath id="vidro"><rect x="356" y="52" width="178" height="356" rx="8" /></clipPath>
        </defs>

        {/* monitor em pé */}
        <path d="M146 370h40v52h-40z" fill="#2b3945" /><path d="M96 418h140q12 0 12 14H84q0-14 12-14Z" fill="#3a4a58" />
        <rect x="24" y="20" width="284" height="356" rx="16" fill="#2b3945" /><rect x="38" y="34" width="256" height="318" rx="5" fill="#070b0f" />
        <g clipPath="url(#tela)">
          <g className="tela-foto">
            <image href={foto} x="38" y="22" width="256" height="341" preserveAspectRatio="xMidYMid slice" />
            <rect x="38" y="318" width="256" height="34" fill="#0b1218" />
            <circle className="led" cx="58" cy="335" r="6" fill="#3ddc84" />
            <text x="74" y="341" fill="#fff" fontSize="17" fontWeight="600">Wallace, online</text>
          </g>
          <g className="tela-boot" fill="#ffb52e">
            {[96, 150, 74, 128].map((w, i) => <rect key={w} x="60" y={64 + i * 24} width={w} height="9" rx="3" style={{ animationDelay: `${0.15 + i * 0.16}s` }} />)}
          </g>
        </g>
        <circle className="luz" cx="166" cy="364" r="4" />

        {/* gabinete com lateral de vidro */}
        <rect x="338" y="24" width="214" height="402" rx="16" fill="#2b3945" />
        <path d="M356 426h36v10h-36zM498 426h36v10h-36z" fill="#1a242d" />
        <rect x="356" y="52" width="178" height="356" rx="8" fill="#0b1218" />
        <g clipPath="url(#vidro)">
          {[111, 230, 349].map((cy, i) => (
            <g key={cy}>
              <circle className="brilho" cx="445" cy={cy} r="62" stroke="none" style={{ animationDelay: `${-i * 0.9}s` }} />
              <circle className="aro" cx="445" cy={cy} r="53" fillOpacity="0" strokeWidth="8" style={{ animationDelay: `${-i * 0.9}s` }} />
              <Pas cx={445} cy={cy} r={48} ritmo={ligado ? 0.9 : 0} rolagem />
            </g>
          ))}
          <path className="reflexo" d="M356 52h70L356 250z" fill="#fff" opacity=".05" />
        </g>
        <circle className="luz" cx="368" cy="38" r="5" /><rect x="384" y="35" width="34" height="6" rx="3" fill="#0b1218" /><rect x="426" y="35" width="34" height="6" rx="3" fill="#0b1218" />

        <rect className="fita" x="546" y="52" width="6" height="346" rx="3" strokeOpacity="0" />

        {/* teclado, mesa e caneca */}
        <rect x="52" y="394" width="208" height="42" rx="7" fill="#0b1218" stroke="#46586a" strokeWidth="2" />
        {[0, 1, 2].map((l) => Array.from({ length: 13 }, (_, n) => (
          <rect key={`${l}-${n}`} className="tecla" x={59 + n * 15} y={400 + l * 11} width="12" height="8" rx="2" strokeOpacity="0" style={{ animationDelay: `${-n * 0.28 - l * 0.15}s` }} />
        )))}
        <rect y="436" width="580" height="14" rx="5" fill="#46586a" />
        <g>
          <path className="fumaca" d="M280 390c-6-8 6-12 0-20M294 390c-6-8 6-12 0-20" stroke="#8fa3b5" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M306 404c14-3 14 18-1 17" stroke="#ffb52e" strokeWidth="6" fill="none" /><path d="M266 396h42v34q0 6-6 6h-30q-6 0-6-6Z" fill="#ffb52e" />
        </g>
      </svg>
    </button>
  );
}
