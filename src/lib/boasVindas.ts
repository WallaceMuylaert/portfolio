// Abertura do site: as iniciais <WB /> viram o nome inteiro, digitado, e aparece o "bem-vindo".
// Fica separado do DOM para ser testado sem navegador.

export const NOME = 'Wallace Barbosa';
export const SIGLA = 'WB';

// Quadros da digitação, das iniciais até o nome: "WB" -> "Wa B" -> ... -> "Wallace B" -> "Wallace Ba" -> ... -> "Wallace Barbosa".
// As iniciais ficam paradas no lugar; cada palavra se completa depois da sua inicial, uma de cada vez.
export function expande(nome: string = NOME): string[] {
  const palavras = nome.split(' ');
  const quanto = palavras.map(() => 1);
  const quadros: string[] = [];
  const junta = () => (quanto.every((q) => q === 1) ? palavras.map((p) => p[0]).join('') : palavras.map((p, i) => [...p].slice(0, quanto[i]).join('')).join(' '));
  quadros.push(junta());
  palavras.forEach((p, i) => {
    while (quanto[i] < [...p].length) {
      quanto[i]++;
      quadros.push(junta());
    }
  });
  return quadros;
}

// Quem vê as boas-vindas: só quem chega por uma página do portfólio, uma vez por aba (sessionStorage).
// O jogo (/porco) e o painel (/admin) abrem direto, porque lá a pessoa quer usar, não conhecer.
// Quem pediu menos movimento e quem esperou demais pela internet também vão direto.
export type Contexto = { caminho: string; jaViu: boolean; quieto: boolean; demorou: boolean };

export function mostraBoasVindas({ caminho, jaViu, quieto, demorou }: Contexto): boolean {
  if (jaViu || quieto || demorou) return false;
  return !/^\/(porco|admin)(\/|$)/.test(caminho);
}

// Tempos, em ms. O total fica abaixo de 2 s; um toque ou uma tecla pula para o fim a qualquer momento.
export const TEMPO = {
  letra: 34, // cada letra nova do nome
  fecha: 140, // pausa antes do "/>"
  recado: 180, // depois do "/>", entra o "bem-vindo"
  fica: 760, // quanto tempo o nome inteiro fica na tela antes de abrir
  saida: 450, // a tela some (igual ao CSS de #carga.pronta)
};

export const duracao = (nome: string = NOME) => (expande(nome).length - 1) * TEMPO.letra + TEMPO.fecha + TEMPO.recado + TEMPO.fica + TEMPO.saida;
