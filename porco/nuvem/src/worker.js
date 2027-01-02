// Pig Head · servidor da sala ao vivo (Cloudflare Workers + Durable Objects, WebSocket com hibernação).
//   GET /sala/ABCD?papel=dono          o celular que marca os pontos (um só; o novo substitui o antigo)
//   GET /sala/ABCD?papel=ver&id=...    quem acompanha; o id é o do aparelho
// O servidor só repassa: do dono para quem assiste ({para?, m} vira m) e de quem assiste para o dono
// ({de, m}, com o "de" posto aqui, nunca pelo aparelho). Não guarda placar nem nomes.
// Com hibernação, a sala parada não gasta: o Cloudflare só cobra quando chega mensagem.
import { DurableObject } from 'cloudflare:workers';

import { MAX_PESSOAS, donoAceito, entrada, roteia } from './regras.js';

export default {
  async fetch(req, env) {
    if (req.headers.get('upgrade') !== 'websocket') return new Response('Pig Head: sala ao vivo. Use WebSocket em /sala/CODIGO.', { status: 426 });
    const e = entrada(req.url, req.headers.get('origin'), env.ALLOWED_ORIGINS);
    if (e.erro) return new Response(null, { status: e.erro });
    return env.SALAS.get(env.SALAS.idFromName(e.codigo)).fetch(req);
  },
};

export class Sala extends DurableObject {
  async fetch(req) {
    const u = new URL(req.url);
    const papel = u.searchParams.get('papel');
    const id = papel === 'dono' ? 'dono' : u.searchParams.get('id');
    const todos = this.ctx.getWebSockets();
    if (papel === 'ver' && todos.length >= MAX_PESSOAS) return new Response(null, { status: 429 });
    const [cliente, servidor] = Object.values(new WebSocketPair());
    if (papel === 'dono') {
      // Só o celular que abriu a sala volta a ser o dono: quem só sabe o código não toma o placar
      // nem recebe as inscrições de aviso de quem está assistindo.
      const segredo = u.searchParams.get('segredo');
      const guardado = await this.ctx.storage.get('dono');
      if (!donoAceito(guardado, segredo, Date.now())) {
        servidor.accept();
        servidor.close(4003, 'a sala é de outro celular');
        return new Response(null, { status: 101, webSocket: cliente });
      }
      await this.ctx.storage.put('dono', { segredo, quando: Date.now() });
    }
    // Um dono só: quem recarrega a página substitui a conexão antiga. Um id de aparelho também só uma vez.
    for (const w of this.ctx.getWebSockets(id)) { try { w.close(4000, 'substituído'); } catch { /* já fechado */ } }
    this.ctx.acceptWebSocket(servidor, [papel, id]);
    if (papel === 'dono') this.paraQuemAssiste({ dono: true });
    else servidor.send(JSON.stringify({ dono: this.ctx.getWebSockets('dono').length > 0 }));
    return new Response(null, { status: 101, webSocket: cliente });
  }

  async webSocketMessage(ws, texto) {
    const [papel, id] = this.ctx.getTags(ws);
    if (papel === 'dono') {
      const g = await this.ctx.storage.get('dono');
      if (g && Date.now() - g.quando > 600_000) await this.ctx.storage.put('dono', { ...g, quando: Date.now() });
    }
    const r = roteia(papel, id, texto);
    if (!r) return;
    const corpo = JSON.stringify(r.corpo);
    const alvos = r.para === 'dono' ? this.ctx.getWebSockets('dono') : r.para === '*' ? this.ctx.getWebSockets('ver') : this.ctx.getWebSockets(r.para);
    for (const w of alvos) { try { w.send(corpo); } catch { /* caiu */ } }
  }

  webSocketClose(ws, codigo) {
    // Responde o fechamento de quem saiu, para a conexão não ficar pendurada do outro lado.
    try { ws.close(codigo === 1005 ? 1000 : codigo, 'até mais'); } catch { /* já fechada */ }
    const [papel, id] = this.ctx.getTags(ws);
    // Se a conexão foi substituída (página recarregada), o novo já está aqui: ninguém saiu.
    if (this.ctx.getWebSockets(id).some((w) => w !== ws && w.readyState === WebSocket.OPEN)) return;
    if (papel === 'dono') this.paraQuemAssiste({ dono: false });
    else for (const w of this.ctx.getWebSockets('dono')) { try { w.send(JSON.stringify({ de: id, saiu: true })); } catch { /* caiu */ } }
  }

  // Erro fecha a conexão; o aviso de saída fica por conta do webSocketClose, uma vez só.
  webSocketError(ws) { try { ws.close(1011, 'erro'); } catch { /* já fechada */ } }

  paraQuemAssiste(d) {
    const t = JSON.stringify(d);
    for (const w of this.ctx.getWebSockets('ver')) { try { w.send(t); } catch { /* caiu */ } }
  }
}
