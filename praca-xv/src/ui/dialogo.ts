// Janela no meio da tela com título, texto e botões. Enquanto está aberta, o mundo espera
// (o jogo pausa a simulação). Usada pelo processo na justiça, pelas missões e pelo caderno.
const $ = (id: string) => document.getElementById(id)!;

export interface Botao { rotulo: string; acao?: () => void }

export function dialogo(titulo: string, texto: string, botoes: Botao[]) {
  const tela = $('processo');
  tela.style.display = 'grid';
  tela.querySelector('h2')!.textContent = titulo;
  tela.querySelector('p')!.textContent = texto;
  const opcoes = tela.querySelector('.opcoes')!;
  opcoes.innerHTML = '';
  for (const b of botoes.length ? botoes : [{ rotulo: 'Fechar' }]) {
    const el = document.createElement('button');
    el.className = 'principal'; el.textContent = b.rotulo;
    el.onclick = () => { fecharDialogo(); b.acao?.(); };
    opcoes.appendChild(el);
  }
}

export function fecharDialogo() { $('processo').style.display = 'none'; }
export const dialogoAberto = () => $('processo').style.display === 'grid';
