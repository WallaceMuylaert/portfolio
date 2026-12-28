import React, { useEffect, useState } from 'react';

// Cada linha é uma lista de pedaços [texto, cor].
const AZUL = '#6cc7ff', AMBAR = '#ffb52e', VERDE = '#3ddc84', CLARO = '#e9eef2', APAGADO = '#8fa3b5';
const CODIGO = [
  [['// menos papelada, mais café', APAGADO]],
  [['const ', AZUL], ['dia = organizar({', CLARO]],
  [['  planilhas: ', CLARO], ["'em ordem'", AMBAR], [',', CLARO]],
  [['  mensagens: ', CLARO], ["'separadas'", AMBAR], [',', CLARO]],
  [['  cafe: ', CLARO], ['true', AZUL], [',', CLARO]],
  [['});', CLARO]],
];
const TERMINAL = [
  [['$ ', AMBAR], ['npm run ajudar', CLARO]],
  [['✓ planilhas em ordem', VERDE]],
  [['✓ mensagens separadas', VERDE]],
  [['✓ café passado', VERDE]],
];
const tamanho = (linha) => linha.reduce((n, [t]) => n + t.length, 0);
const N_CODIGO = CODIGO.reduce((n, l) => n + tamanho(l), 0);
const COMANDO = tamanho(TERMINAL[0]);
// passos: digita o código, digita o comando, mostra as respostas uma a uma e descansa antes de recomeçar
const RESPOSTAS = N_CODIGO + COMANDO;
const FIM = RESPOSTAS + TERMINAL.length - 1;

function Linhas({ linhas, letras, x, y, altura }) {
  let resta = letras;
  return linhas.map((linha, i) => {
    if (resta <= 0) return null;
    return (
      <text key={i} x={x} y={y + i * altura} fontSize="13" xmlSpace="preserve">
        {linha.map(([t, cor], j) => {
          const visto = t.slice(0, Math.max(0, resta));
          resta -= t.length;
          return visto && <tspan key={j} fill={cor}>{visto}</tspan>;
        })}
      </text>
    );
  });
}

export default function TelaCodigo({ ligado }) {
  const [passo, setPasso] = useState(0);
  useEffect(() => {
    if (!ligado) { setPasso(0); return undefined; }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPasso(FIM); return undefined; }
    const espera = passo === 0 ? 700 : passo < N_CODIGO ? 42 : passo < RESPOSTAS ? 75 : passo < FIM ? 650 : 7000;
    const t = setTimeout(() => setPasso(passo >= FIM ? 1 : passo + 1), espera);
    return () => clearTimeout(t);
  }, [ligado, passo]);
  const respostas = Math.max(0, passo - RESPOSTAS);
  const noTerminal = passo >= N_CODIGO;
  return (
    <g className="codigo">
      <Linhas linhas={CODIGO} letras={passo} x={50} y={196} altura={17} />
      <rect x="38" y="290" width="256" height="98" fill="#1a242d" />
      <Linhas linhas={TERMINAL.slice(0, 1)} letras={passo - N_CODIGO} x={50} y={307} altura={17} />
      {TERMINAL.slice(1, 1 + respostas).map((l, i) => <text key={i} x="50" y={324 + i * 17} fontSize="13" fill={l[0][1]}>{l[0][0]}</text>)}
      {noTerminal && <rect className="cursor" x={respostas ? 50 : 50 + Math.max(0, passo - N_CODIGO) * 7.8} y={respostas ? 314 + respostas * 17 : 296} width="8" height="13" fill={AMBAR} />}
    </g>
  );
}
