// Dias e horas que a pessoa pode pedir. É só um pedido: quem confirma é o Wallace, no WhatsApp.

// Horário de atendimento, no horário de Brasília. É a fonte única: a agenda, a seção de contato
// e os dados para o Google (index.html, conferido em tests/agenda.test.mjs) saem daqui.
// Índice = dia da semana (0 é domingo). [abre, fecha] em horas cheias; null é fechado.
export type Expediente = readonly [abre: number, fecha: number] | null;
export const EXPEDIENTE: readonly Expediente[] = [null, [9, 18], [9, 18], [10, 19], [9, 18], [10, 19], null];

// Horas de início de conversa. O almoço fica de fora, e cada dia só mostra as que terminam até a hora de fechar.
export const HORAS = [9, 10, 11, 14, 15, 16, 17, 18];
export const horasDoDia = (dia: Date) => {
  const e = EXPEDIENTE[dia.getUTCDay()];
  return e ? HORAS.filter((h) => h >= e[0] && h + 1 <= e[1]) : [];
};

// Junta os dias com o mesmo horário, na ordem da semana a partir de segunda: [[1, 2, 4], [9, 18]], [[3, 5], [10, 19]], [[6, 0], null].
export function gruposDoExpediente(): [number[], Expediente][] {
  const grupos: [number[], Expediente][] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const e = EXPEDIENTE[d];
    const g = grupos.find(([, x]) => String(x) === String(e));
    if (g) g[0].push(d); else grupos.push([[d], e]);
  }
  return grupos;
}
const QUANTOS_DIAS = 10;
const FERIADOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']; // nacionais de data fixa

// Os próximos dias de atendimento, a partir de amanhã, sempre pelo calendário do Rio, mesmo para quem está em outro fuso.
export function proximosDias(agora = new Date()): Date[] {
  const [a, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora).split('-').map(Number);
  const dias: Date[] = [];
  for (let i = 1; dias.length < QUANTOS_DIAS; i++) {
    const dia = new Date(Date.UTC(a, m - 1, d + i, 12));
    if (EXPEDIENTE[dia.getUTCDay()] && !FERIADOS.includes(dia.toISOString().slice(5, 10))) dias.push(dia);
  }
  return dias;
}

export const formata = (dia: Date, idioma: string, opcoes: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(idioma, { ...opcoes, timeZone: 'UTC' }).format(dia);
export function formataHora(hora: number, idioma: string) {
  if (idioma === 'pt-BR') return `${hora}h`;
  return idioma === 'en' ? `${hora % 12 || 12} ${hora < 12 ? 'AM' : 'PM'}` : `${hora}:00`;
}

// Troca {nome} pelo valor. Usa função para um "$" digitado pela pessoa não virar comando.
export const preenche = (texto: string, valores: Record<string, string | number>) => texto.replace(/\{(\w+)\}/g, (_, n: string) => String(valores[n]));

// Uma linha por grupo de dias, no idioma da página: "Segunda, terça e quinta: 9h às 18h".
export function descreveExpediente(idioma: string, t: { faixa: string; fechado: string }) {
  const domingo = Date.UTC(2027, 0, 3, 12); // um domingo qualquer, só para o Intl dar o nome dos dias
  const nome = (d: number) => formata(new Date(domingo + d * 864e5), idioma, { weekday: 'long' }).replace(/-feira$/, '');
  const lista = new Intl.ListFormat(idioma, { type: 'conjunction' });
  return gruposDoExpediente().map(([dias, e]) => {
    const quais = lista.format(dias.map(nome));
    const quando = e ? preenche(t.faixa, { abre: formataHora(e[0], idioma), fecha: formataHora(e[1], idioma) }) : t.fechado;
    return `${quais[0].toLocaleUpperCase(idioma)}${quais.slice(1)}: ${quando}`;
  });
}
