export const SEMANAS = 48;
export const HORAS_DIA = 8;
export const DIAS_ANO = (SEMANAS * 40) / HORAS_DIA; // 240 dias de trabalho de uma pessoa

export function calcula(horas: number, pessoas: number) {
  const total = horas * pessoas * SEMANAS;
  return { total, dias: total / HORAS_DIA, porPessoa: (horas * SEMANAS) / HORAS_DIA };
}
