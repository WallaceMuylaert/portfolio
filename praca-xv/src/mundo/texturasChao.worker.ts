// Thread de fundo (Web Worker) que desenha as texturas do chão: a conta é pesada para o primeiro
// quadro do celular (o JavaScript ainda "frio"), então sai da thread do jogo. Recebe o nome do
// chão e o nível de detalhe, devolve os três mapas transferindo os buffers (sem cópia).
import { gerarChao, type NomeChao } from './texturasChao.ts';

interface Pedido { id: number; nome: NomeChao; detalhe: 1 | 2 }

const escopo = self as unknown as {
  onmessage: ((e: MessageEvent<Pedido>) => void) | null;
  postMessage(mensagem: unknown, transferir: Transferable[]): void;
};

escopo.onmessage = (e) => {
  const { id, nome, detalhe } = e.data;
  const mapas = gerarChao(nome, detalhe);
  escopo.postMessage({ id, mapas }, [mapas.cor.buffer, mapas.normal.buffer, mapas.rug.buffer]);
};
