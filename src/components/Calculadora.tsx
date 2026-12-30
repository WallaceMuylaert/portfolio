import { useState, type CSSProperties } from 'react';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import { Surge } from './Casca';
import { zap } from '../dados';
import { IDIOMAS, useIdioma } from '../idiomas';
import { preenche } from '../lib/agenda';
import { DIAS_ANO, calcula } from '../lib/calculadora';

const MAIS_PESSOAS = 50;

export default function Calculadora() {
  const { idioma, t: { calculadora: t } } = useIdioma();
  const [horas, setHoras] = useState(5);
  const [pessoas, setPessoas] = useState(1);
  const { total, dias, porPessoa } = calcula(horas, pessoas);
  const numero = (n: number) => n.toLocaleString(IDIOMAS.find((i) => i.id === idioma)!.codigo);
  return (
    <section id="calculadora" className="calculadora">
      <div className="miolo">
        <Surge><h2>{t.titulo}</h2><p className="grande">{t.texto}</p></Surge>
        <div className="calc-grade">
          <div className="calc-controles">
            <label htmlFor="calc-horas">{t.horas}</label>
            <div className="calc-horas">
              <input id="calc-horas" type="range" min="1" max="40" value={horas} onChange={(e) => setHoras(+e.target.value)} style={{ '--p': `${((horas - 1) / 39) * 100}%` } as CSSProperties} aria-valuetext={`${horas} h`} />
              <output htmlFor="calc-horas">{horas} h</output>
            </div>
            <span id="calc-pessoas">{t.pessoas}</span>
            <div className="calc-pessoas" role="group" aria-labelledby="calc-pessoas">
              <button type="button" aria-label={t.menos} disabled={pessoas === 1} onClick={() => setPessoas(pessoas - 1)}><Minus size={20} aria-hidden /></button>
              <output aria-live="polite">{pessoas}</output>
              <button type="button" aria-label={t.mais} disabled={pessoas === MAIS_PESSOAS} onClick={() => setPessoas(pessoas + 1)}><Plus size={20} aria-hidden /></button>
            </div>
            <div className="calc-ano" aria-hidden="true">
              {Array.from({ length: DIAS_ANO }, (_, i) => <i key={i} className={i < porPessoa ? 'acesa' : ''} />)}
            </div>
            <p className="calc-nota">{t.pontos}</p>
          </div>
          <div className="calc-resultado">
            <div aria-live="polite">
              <p className="calc-total"><b>{numero(total)}</b> {t.total}</p>
              <p className="calc-dias">{preenche(t.dias, { dias: numero(dias) })}</p>
            </div>
            <p className="calc-estimativa">{t.estimativa}</p>
            <p>{t.depois}</p>
            <a className="btn luz" href={zap(preenche(t.zap, { horas, pessoas, total: numero(total) }))} target="_blank" rel="noopener noreferrer">{t.chamada} <ArrowRight size={19} aria-hidden /></a>
          </div>
        </div>
      </div>
    </section>
  );
}
