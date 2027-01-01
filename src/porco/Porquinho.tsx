import type { Pose } from './motor';

// Um porquinho desenhado aqui mesmo, em SVG, em cada posição em que pode cair.
// Sem foto: é leve, fica nítido em qualquer tela e segue a cor do tema.
const GIRO: Record<Pose, string> = {
  ladoPinta: '',
  ladoLiso: '',
  trotter: '',
  razorback: 'rotate(180 32 26)',
  snouter: 'rotate(58 40 30)',
  jowler: 'rotate(100 38 28)',
};

export default function Porquinho({ pose, className }: { pose: Pose; className?: string }) {
  const deitado = pose === 'ladoPinta' || pose === 'ladoLiso';
  // Deitado, as patas ficam de lado, esticadas para a frente do corpo.
  const pata = (x: number) =>
    deitado
      ? <rect key={x} x={x - 1} y={33} width={4} height={9} rx={2} transform={`rotate(-62 ${x + 1} 33)`} />
      : <rect key={x} x={x} y={32} width={4.4} height={10} rx={2.2} />;
  return (
    <svg className={className} viewBox="0 0 64 52" aria-hidden="true" focusable="false">
      <line className="chao" x1="4" y1="49" x2="60" y2="49" />
      <g transform={`${deitado ? 'translate(0 5)' : ''} ${GIRO[pose]}`}>
        <g className="pele">
          <path className="rabo" d="M11 21c-4-1-6 2-4 4s5 0 3-3" fill="none" />
          {[15, 21, 33, 39].map(pata)}
          <ellipse cx="27" cy="25" rx="17" ry="11.5" />
          <circle cx="45" cy="20" r="9" />
          <path d="M40 13.5l2.5-7 5 6.2z" />
          <ellipse className="focinho" cx="53" cy="22" rx="4.2" ry="3.6" />
        </g>
        <circle className="olho" cx="47.5" cy="17.5" r="1.3" />
        <circle className="narina" cx="52" cy="22" r=".8" />
        <circle className="narina" cx="54.4" cy="22" r=".8" />
        {pose !== 'ladoLiso' && <circle className="pinta" cx="25" cy="21" r="3" />}
      </g>
    </svg>
  );
}
