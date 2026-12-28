import React, { useEffect, useRef } from 'react';

const parado = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Pás de uma ventoinha dentro de um <svg>. "ritmo" é quantas voltas por segundo; muda aos poucos, como a de verdade.
// Com "rolagem", acelera enquanto a pessoa rola a página.
export function Pas({ cx, cy, r, ritmo = 1, rolagem = false, cor = '#5d7183' }) {
  const g = useRef(null);
  const alvo = useRef(ritmo);
  alvo.current = ritmo;
  useEffect(() => {
    if (parado()) return undefined;
    let quadro, antes = performance.now(), angulo = 0, v = 0, y = window.scrollY, visivel = true;
    const gira = (t) => {
      const dt = Math.min(0.05, (t - antes) / 1000);
      antes = t;
      const passo = Math.abs(window.scrollY - y);
      y = window.scrollY;
      const quer = alvo.current + (rolagem && alvo.current ? Math.min(3, passo / 14) : 0);
      v += (quer - v) * Math.min(1, dt * 1.8);
      angulo = (angulo + v * 360 * dt) % 360;
      g.current?.setAttribute('transform', `rotate(${angulo} ${cx} ${cy})`);
      if (visivel) quadro = requestAnimationFrame(gira);
    };
    const olho = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(quadro);
      visivel = e.isIntersecting;
      if (visivel) { antes = performance.now(); quadro = requestAnimationFrame(gira); }
    });
    olho.observe(g.current.ownerSVGElement);
    return () => { cancelAnimationFrame(quadro); olho.disconnect(); };
  }, [cx, cy, rolagem]);
  const k = r / 50;
  return (
    <g ref={g}>
      <g transform={`translate(${cx} ${cy}) scale(${k})`}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <path key={i} transform={`rotate(${(i * 360) / 7})`} d="M-5-12C-14-26-10-42 6-46 18-45 25-40 28-34 12-34 6-24 7-11Z" fill={cor} />
        ))}
        <circle r="14" fill="#0e151b" /><circle r="5" fill="#ffb52e" />
      </g>
    </g>
  );
}

export default function Ventoinha({ ritmo, rolagem, className }) {
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true">
      <rect x="2" y="2" width="116" height="116" rx="16" fill="#1f2a34" />
      <circle cx="60" cy="60" r="52" fill="#0e151b" />
      <Pas cx={60} cy={60} r={49} ritmo={ritmo} rolagem={rolagem} />
      {[[13, 13], [107, 13], [13, 107], [107, 107]].map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r="4" fill="#5d7183" />)}
    </svg>
  );
}
