# Sala ao vivo do Pig Head no Cloudflare (opcional)

Sem este servidor, a sala ao vivo do `/porco` liga os celulares direto entre si (WebRTC com PeerJS). Funciona bem no mesmo Wi-Fi, mas pode falhar em algumas redes de dados móveis e cai quando o celular de quem marca bloqueia a tela.

Com este servidor, a sala passa também por um Durable Object do Cloudflare com WebSocket: um objeto por sala, que só repassa as mensagens entre o celular que marca e quem assiste. Ele não guarda placar nem nomes. A ligação direta continua aberta ao mesmo tempo, como reserva: se o servidor cair, a sala segue pela ligação direta sem ninguém fazer nada.

Só o celular que abriu a sala pode voltar a ser o dono dela (ele guarda um segredo e o servidor confere). Quem só sabe o código entra para assistir. Um código parado por 12 horas fica livre de novo.

## Publicar (uma vez)

1. Crie uma conta grátis em https://dash.cloudflare.com/sign-up (se ainda não tiver; é a mesma do Tributo).
2. No computador, na pasta do portfólio atualizada:

   ```
   cd porco/nuvem
   npm install
   npx wrangler login
   npx wrangler deploy
   ```

   O `login` abre o navegador para você autorizar. No fim, o `deploy` mostra o endereço, algo como
   `https://pighead-sala.SEU-NOME.workers.dev`.
3. Coloque o endereço com `wss://` em `public/porco-nuvem.json`:

   ```json
   { "ws": "wss://pighead-sala.SEU-NOME.workers.dev" }
   ```

   e publique o site. A partir daí, as salas novas passam pelo servidor.

## Custo

O plano grátis do Cloudflare inclui Workers e Durable Objects com SQLite. Com a hibernação de WebSocket, uma sala parada não conta tempo: só as mensagens contam, bem menos do que o limite diário grátis para uma mesa de jogo.

## Testes

A parte que decide quem pode entrar e para onde vai cada mensagem está em funções puras, testadas em `tests/porco-nuvem.test.mjs`.
