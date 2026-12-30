// Dias e horas que a pessoa pode pedir. É só um pedido: quem confirma é o Wallace, no WhatsApp.
export const HORAS = [9, 10, 11, 14, 15, 16, 17, 18, 19];
const QUANTOS_DIAS = 10;
const FERIADOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']; // nacionais de data fixa

// Os próximos dias úteis, a partir de amanhã, sempre pelo calendário do Rio, mesmo para quem está em outro fuso.
export function proximosDias(agora = new Date()): Date[] {
  const [a, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora).split('-').map(Number);
  const dias: Date[] = [];
  for (let i = 1; dias.length < QUANTOS_DIAS; i++) {
    const dia = new Date(Date.UTC(a, m - 1, d + i, 12));
    if (dia.getUTCDay() % 6 && !FERIADOS.includes(dia.toISOString().slice(5, 10))) dias.push(dia);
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
