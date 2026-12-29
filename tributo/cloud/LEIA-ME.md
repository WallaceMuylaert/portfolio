# Lista compartilhada do Tributo (Cloudflare, opcional)

O Tributo já usa a API do próprio Netlify do portfólio (`netlify/functions/tributo-api.mts`). Este servidor no Cloudflare é a alternativa para quem quiser a lista fora do Netlify; ele só é usado se o endereço estiver em `public/nuvem.json` ou em Ajustes.

Um servidor pequeno que guarda as músicas do YouTube cantadas em qualquer Tributo, sem repetir.
Guarda só o código do vídeo, o título e o canal (lidos do próprio YouTube), quantas vezes foi
cantada e o recorde. Nenhum áudio, letra ou arquivo passa por aqui.

- **Worker** (`src/worker.js`): a API em `/api/musicas`.
- **Durable Object com SQLite** (`Acervo`): o banco. Não precisa criar nada antes; o deploy cria.
- **Proteções:** só os sites listados em `ALLOWED_ORIGINS` gravam; o vídeo precisa existir e
  poder ser incorporado (o YouTube confirma pelo oEmbed); até 40 músicas por endereço por hora;
  o título vem do YouTube, nunca do texto que o app manda.

## Publicar (uma vez)

1. Crie uma conta grátis em https://dash.cloudflare.com/sign-up
2. No computador, na pasta do portfólio atualizada:

   ```
   cd tributo/cloud
   npm install
   npx wrangler login
   npx wrangler deploy
   ```

   O `login` abre o navegador para você autorizar. Na primeira vez, o `deploy` pede um nome
   para o seu endereço `workers.dev`. No fim, ele mostra o endereço, algo como
   `https://tributo-nuvem.SEU-NOME.workers.dev`.
3. Coloque esse endereço em `tributo/public/nuvem.json` (`{ "api": "https://..." }`) e publique
   o site. Para testar antes, dá para colar o endereço em Ajustes › Lista compartilhada.

## Tirar uma música da lista (opcional)

```
npx wrangler secret put ADMIN_TOKEN
curl -X DELETE -H "Authorization: Bearer SEU_TOKEN" https://tributo-nuvem.SEU-NOME.workers.dev/api/musicas/CODIGO_DO_VIDEO
```

## Rodar no computador

`npm run dev` sobe em http://127.0.0.1:8787. Crie um arquivo `.dev.vars` com `OEMBED=off` para
testar sem consultar o YouTube.

## Custo

O plano grátis do Cloudflare dá 100 mil requisições por dia no Workers e inclui Durable Objects
com SQLite, bem mais do que uma família usa.
