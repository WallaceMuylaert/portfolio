import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { Surge } from './Casca';
import { zap } from '../dados';
import { IDIOMAS, useIdioma } from '../idiomas';
import { HORAS, formata, horasDoDia, formataHora, preenche, proximosDias } from '../lib/agenda';

// Monta um pedido de horário e abre o WhatsApp com a mensagem pronta. Nada fica guardado no site.
// "sobre" entra no assunto nas páginas por público.
export function PedidoDeHorario({ sobre }: { sobre?: string }) {
  const { idioma, t: { agenda: t } } = useIdioma();
  const codigo = IDIOMAS.find((i) => i.id === idioma)!.codigo;
  const [dias] = useState(() => proximosDias());
  const [assunto, setAssunto] = useState(0);
  const [dia, setDia] = useState<number | null>(null);
  const [hora, setHora] = useState<number | null>(null);
  const [nome, setNome] = useState('');
  // Antes de escolher o dia, mostra todas; depois, só as do horário de atendimento daquele dia.
  const livres = dia === null ? HORAS : horasDoDia(dias[dia]);
  const escolheDia = (i: number) => {
    setDia(i);
    if (hora !== null && !horasDoDia(dias[i]).includes(hora)) setHora(null);
  };

  const quando = dia !== null && hora !== null
    ? preenche(t.quando, { dia: formata(dias[dia], codigo, { weekday: 'long', day: 'numeric', month: 'long' }), hora: formataHora(hora, codigo) })
    : '';
  const mensagem = quando && preenche(t.zap, { quando, assunto: t.assuntos[assunto] + (sobre ? ` (${sobre})` : '') }) + (nome.trim() && preenche(t.sou, { nome: nome.trim() }));

  return (
    <div className="agenda-passos">
      <fieldset>
        <legend>{t.assunto}</legend>
        <div className="fichas">
          {t.assuntos.map((a, i) => <button key={i} type="button" aria-pressed={assunto === i} onClick={() => setAssunto(i)}>{a}</button>)}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t.dia}</legend>
        <div className="dias">
          {dias.map((d, i) => (
            <button key={i} type="button" aria-pressed={dia === i} onClick={() => escolheDia(i)}>
              {/* O leitor de tela lê a data por extenso; a abreviação na tela fica só para os olhos. */}
              <span className="so-leitor">{formata(d, codigo, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
              <span aria-hidden="true">{formata(d, codigo, { weekday: 'short' }).replace('.', '')}</span><b aria-hidden="true">{d.getUTCDate()}</b><span aria-hidden="true">{formata(d, codigo, { month: 'short' }).replace('.', '')}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t.hora} <small>{t.fuso}</small></legend>
        <div className="fichas">
          {HORAS.map((h) => <button key={h} type="button" aria-pressed={hora === h} disabled={!livres.includes(h)} onClick={() => setHora(h)}>{formataHora(h, codigo)}</button>)}
        </div>
      </fieldset>
      <label className="agenda-nome">{t.nome}<input type="text" autoComplete="given-name" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <div className="agenda-fim">
        <p className="agenda-escolha" aria-live="polite">{quando || t.falta}</p>
        {mensagem
          ? <a className="btn luz" href={zap(mensagem)} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} aria-hidden /> {t.enviar}</a>
          : <button type="button" className="btn luz" disabled><MessageCircle size={20} aria-hidden /> {t.enviar}</button>}
        <p>{t.aviso}</p>
      </div>
    </div>
  );
}

export default function Agenda({ sobre }: { sobre?: string }) {
  const { agenda: t } = useIdioma().t;
  return (
    <section id="agendar" className="agenda">
      <div className="miolo agenda-grade">
        <Surge><h2>{t.titulo}</h2><p className="grande">{t.texto}</p></Surge>
        <PedidoDeHorario sobre={sobre} />
      </div>
    </section>
  );
}
