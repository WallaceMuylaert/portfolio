import React, { useEffect, useState } from 'react';
import foto from '../assets/wallace.webp';
import { Pas } from './Ventoinha';
import TelaCodigo from './TelaCodigo';

// O computador liga sozinho quando a página abre. Tocar nele liga e desliga.
export default function Computador() {
  const [ligado, setLigado] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLigado(true), 350);
    return () => clearTimeout(t);
  }, []);
  return (
    <button type="button" className={ligado ? 'pc ligado' : 'pc'} onClick={() => setLigado(!ligado)} aria-label={ligado ? 'Desligar o computador' : 'Ligar o computador'}>
      <svg viewBox="0 0 620 456" role="img" aria-label="Computador com três ventoinhas. Na tela, Wallace Barbosa em uma janela de vídeo, código sendo escrito e um terminal">
        <defs>
          <clipPath id="tela"><rect x="38" y="14" width="256" height="366" rx="5" /></clipPath>
          <clipPath id="camera"><rect x="50" y="46" width="136" height="130" rx="6" /></clipPath>
          <clipPath id="vidro"><rect x="356" y="52" width="178" height="356" rx="8" /></clipPath>
        </defs>

        {/* monitor em pé */}
        <path d="M146 385h40v40h-40z" fill="#2b3945" /><path d="M96 418h140q12 0 12 14H84q0-14 12-14Z" fill="#3a4a58" />
        <rect x="24" y="0" width="284" height="394" rx="16" fill="#2b3945" /><rect x="38" y="14" width="256" height="366" rx="5" fill="#0b1218" />
        <g clipPath="url(#tela)">
          <g className="tela-foto">
            <rect x="38" y="14" width="256" height="24" fill="#1a242d" />
            {['#ff5a45', '#ffb52e', '#3ddc84'].map((c, i) => <circle key={c} cx={52 + i * 15} cy="26" r="4.500" fill={c} />)}
            <g clipPath="url(#camera)"><image href={foto} x="48" y="36" width="140" height="186" preserveAspectRatio="xMidYMid slice" /></g>
            <text x="200" y="68" fill="#fff" fontSize="19" fontWeight="700">Wallace</text>
            <circle className="led" cx="206" cy="85" r="5" fill="#3ddc84" /><text x="217" y="90" fill="#c9d4dd" fontSize="14">online</text>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => <rect key={n} className="som" x={200 + n * 11} y="124" width="7" height="48" rx="2" style={{ animationDelay: `${-((n * 5) % 7) * 0.21}s` }} />)}
            <TelaCodigo ligado={ligado} />
          </g>
          <g className="tela-boot" fill="#ffb52e">
            {[96, 150, 74, 128].map((w, i) => <rect key={w} x="60" y={64 + i * 24} width={w} height="9" rx="3" style={{ animationDelay: `${0.15 + i * 0.16}s` }} />)}
          </g>
        </g>
        <circle className="luz" cx="166" cy="387" r="3" />

        {/* gabinete com lateral de vidro */}
        <g transform="translate(66 6)">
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
        </g>

        {/* teclado, mesa e caneca */}
        <rect x="52" y="399" width="208" height="37" rx="7" fill="#0b1218" stroke="#46586a" strokeWidth="2" />
        {[0, 1, 2].map((l) => Array.from({ length: 13 }, (_, n) => (
          <rect key={`${l}-${n}`} className="tecla" x={59 + n * 15} y={404 + l * 10} width="12" height="7" rx="2" strokeOpacity="0" style={{ animationDelay: `${-n * 0.28 - l * 0.15}s` }} />
        )))}
        <rect y="436" width="620" height="14" rx="5" fill="#46586a" />
        <g>
          {[[326, 0], [340, 0.9], [354, 1.8]].map(([x, d]) => (
            <path key={x} className="fumaca" d={`M${x} 388c-12-16 12-24 0-40s12-24 0-40`} stroke="#c9d4dd" strokeWidth="5" fill="none" strokeLinecap="round" style={{ animationDelay: `${d}s` }} />
          ))}
          <path d="M362 404c17-3 17 21-1 20" stroke="#ffb52e" strokeWidth="7" fill="none" /><path d="M316 394h48v35q0 7-7 7h-34q-7 0-7-7Z" fill="#ffb52e" /><path d="M316 394h48v6h-48z" fill="#5a3420" />
        </g>
      </svg>
    </button>
  );
}
