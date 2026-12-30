// Roteiro da digitação do topo: cada passo é o texto de todas as linhas naquele instante
// e quanto tempo esperar até o próximo. Fica separado do React para ser testado sem navegador.
//
// A brincadeira, em escada: a "pessoa" começa com a saudação do período anterior, percebe o erro,
// apaga até onde as duas frases começam iguais e escreve a certa. De manhã digita direto;
// de tarde "Bom dia" -> "Bo" -> "Boa tarde!"; de noite "Boa tarde" -> "Boa " -> "Boa noite!";
// de madrugada "Boa noite" -> "Boa " -> "Boa madrugada!".

export type Periodo = 'manha' | 'tarde' | 'noite' | 'madrugada';
export type Passo = { linhas: string[]; ativa: number; espera: number };

// Saudação com que a digitação começa em cada período: a do período anterior (de manhã, nenhuma).
export const ANTES: Record<Periodo, Periodo | null> = { manha: null, tarde: 'manha', noite: 'tarde', madrugada: 'noite' };

export function periodo(h: number): Periodo {
  if (h < 5) return 'madrugada';
  if (h < 12) return 'manha';
  return h < 18 ? 'tarde' : 'noite';
}

// Pontuação do fim fica de fora do engano: ninguém digita "Bom dia!" e depois apaga o "!".
const semFim = (s: string) => s.replace(/[!.?¡¿\s]+$/u, '');

function prefixoComum(a: string, b: string) {
  const x = [...a], y = [...b];
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  return x.slice(0, i).join('');
}

type Ritmo = { letra: [number, number]; espaco: number; percebe: number; apaga: number; pensa: number; troca: number };
const SAUDACAO: Ritmo = { letra: [55, 100], espaco: 50, percebe: 550, apaga: 45, pensa: 200, troca: 220 };
const TITULO: Ritmo = { letra: [30, 58], espaco: 30, percebe: 0, apaga: 0, pensa: 0, troca: 120 };

export function roteiro(engano: string | null, certa: string, titulo: string[], sorteio: () => number = Math.random): Passo[] {
  const passos: Passo[] = [];
  const linhas = ['', ...titulo.map(() => '')];
  const marca = (ativa: number, espera: number) => passos.push({ linhas: [...linhas], ativa, espera: Math.round(espera) });
  const pausa = (ms: number) => { if (passos.length) passos[passos.length - 1].espera += ms; };
  const tecla = (r: Ritmo, c: string) => r.letra[0] + sorteio() * (r.letra[1] - r.letra[0]) + (c === ' ' ? r.espaco : 0);

  const escreve = (i: number, ate: string, r: Ritmo) => {
    for (const c of [...ate].slice([...linhas[i]].length)) {
      linhas[i] += c;
      marca(i, tecla(r, c));
    }
  };
  const apaga = (i: number, ate: string, r: Ritmo) => {
    while ([...linhas[i]].length > [...ate].length) {
      linhas[i] = [...linhas[i]].slice(0, -1).join('');
      marca(i, r.apaga);
    }
  };

  if (!engano || engano === certa) escreve(0, certa, SAUDACAO);
  else {
    escreve(0, semFim(engano), SAUDACAO);
    pausa(SAUDACAO.percebe);
    apaga(0, prefixoComum(semFim(engano), certa), SAUDACAO);
    pausa(SAUDACAO.pensa);
    escreve(0, certa, SAUDACAO);
  }
  pausa(SAUDACAO.troca);
  titulo.forEach((linha, i) => {
    escreve(i + 1, linha, TITULO);
    pausa(TITULO.troca);
  });
  if (passos.length) passos[passos.length - 1].espera = 0;
  return passos;
}
