# Tributo · karaokê caseiro com pontuação pelas notas reais

> No portfólio: o build do site copia `tributo/public` para `/tributo/` (script `postbuild`).
> Publicado assim, tudo funciona sem servidor: música, YouTube, placar e a sala.

## Sala pela internet (sem servidor)

Quando o Tributo abre sem o servidor de casa (por exemplo, publicado no Netlify), a sala
liga os aparelhos direto pela internet (WebRTC, com a biblioteca PeerJS em `public/vendor`;
o serviço público do PeerJS só apresenta um aparelho ao outro).

- **Todo mundo numa TV:** a TV mostra o QR code; os celulares entram de qualquer rede e
  quem aperta "Quero cantar" vira microfone, como no servidor de casa.
- **Cada um na sua casa:** na TV (ou no PC), aperte "Chamar quem está longe" e mande o
  link (`…/tributo/?sala=1234`). O convidado abre, põe o nome e toca em "Entrar na sala":
  a música toca no aparelho dele junto com a sala, ele pontua com o microfone dele e os
  pontos entram no placar de todo mundo. Quem escolhe a música e dá play é a sala (o
  convidado pode pedir pelo próprio aparelho). Fone de ouvido ajuda muito.

Com o servidor de casa rodando, a sala continua pelo Wi-Fi, como antes.

## Do jeito que a sala usa (testado em casa)

| O que | Como funciona |
|---|---|
| **Tela de entrada** | Três caminhos: *Cantar agora*, *Festa na TV* e *Entrar numa sala* (com "Estou junto" ou "Estou longe"). O logo volta para ela. |
| **Levar para a TV** | Com Chromecast, o Chrome abre o Tributo direto na TV (Presentation API) e o celular vira controle e microfone, no estilo Just Dance. Sem Chromecast, mostra o passo a passo (navegador da Smart TV, transmitir aba ou HDMI). |
| **Celular em abas** | Cantar, Músicas, Conversa e Controle, como num app. O ajuste de atraso fica escondido em "Ajuste fino". |
| **Guia de nota** | No celular de quem canta: a nota que é para cantar agora, a nota em que você está e uma seta (▲ suba, ▼ desça, ✓ certo). Vale qualquer oitava. |
| **Ponteiro estável** | Filtro com histerese (entra com confiança 0,8, fica com 0,6), segura 120 ms nas consoantes, corrige erro de oitava e tira a mediana de 5 leituras. Em 6 s de canto simulado: 55 cortes viraram 0 e o tremido caiu de 1,4 para 0,07 semitom. |
| **Conversa e reações** | Mensagens de até 140 letras e 👏❤️🔥😂. A TV confere, carimba o nome e repassa; na tela elas sobem e somem. Limite de uma por 0,6 s por pessoa. |
| **Já cantadas e sugestões** | A TV guarda as últimas 40 músicas (vezes e recorde) e manda para os celulares. Um toque repete. As sugestões viram busca no YouTube. |
| **Notebook só como tela** | Quem abre a sala é a tela do karaokê: toca a música, mostra letra e placar e recebe a voz. Na tela inicial, "Este aparelho" escolhe entre *Só a tela* (padrão) e *Também canto aqui*. Microfone com fio ou sem fio no PC continua em Cantores. Um "Cantor 1" automático de versões antigas sai sozinho quando um celular pede para cantar. |
| **Letra no celular** | Quem canta vê no próprio celular a linha atual (acendendo sílaba por sílaba) e a próxima, em cima do guia de nota. |
| **Controle da fila** | O notebook toca, pausa, pula (botão Próxima) e tira ou adianta músicas da fila; o celular também pula, na aba Controle. Os celulares buscam e pedem músicas, que entram na fila. |
| **Tour guiado** | Na primeira vez em cada aparelho, um passeio de 8 passos destaca cada parte da tela (QR, só a tela ou canto aqui, música, Cantar, faixa de notas, controles). No celular, começa logo depois de entrar na sala. O "?" no topo mostra de novo. Feito sem biblioteca: um recorte com sombra gigante faz o destaque (`js/tour.js`). |
| **Telas mais simples** | Em Músicas a busca vem primeiro e o avançado (arquivo de notas, áudio do computador) fica recolhido. No celular, antes de entrar só aparece a entrada na sala; depois, um cartão "tocando agora" no topo. |
| **Temas e tamanho** | As cores são variáveis CSS (tokens) e o Tailwind lê delas (`rgb(var(--rosa) / <alpha-value>)`), então trocar o tema é trocar um atributo no `<html>`, sem recompilar. Temas: Neon (padrão), Pôr do sol e Oceano. O tamanho (Automático, Compacto, Normal, Grande) muda a fonte da raiz e tudo em `rem` acompanha: compacto no notebook, maior na TV. `js/theme.js` roda no `<head>` para não piscar. Um tema novo é só mais um bloco no CSS. |
| **Acervo livre** | 47 músicas com notas: 13 cantigas brasileiras em domínio público e 34 com licença aberta (CC) ou sem direitos autorais, descritas em `public/acervo/catalog.json` com áudio, capa, licença e créditos. A TV, o celular e quem canta de casa tocam o mesmo áudio. Detalhes e licenças em `public/acervo/LEIA-ME.md`. Uma música nova é só mais uma pasta e mais uma entrada no manifesto. |
| **Meu acervo** | A família guarda no próprio aparelho as músicas UltraStar que já tem (arquivos soltos, uma pasta ou um .zip, aberto no navegador com `DecompressionStream`). Fica no IndexedDB, toca sem internet, aparece no celular para pedir e nunca vai para o site. Código em `public/js/meuacervo.js`. |
| **Sugestões que crescem** | 222 músicas em grupos que abrem e fecham (MPB, Belchior, Zeca Baleiro, rock nacional, samba e pagode, sertanejo, Nordeste, internacional) e 60 artistas, numa lista só de dados em `public/js/sugestoes.js`. Com a chave do YouTube, entram "Em alta no Brasil" e "Em alta lá fora" (`videos.list chart=mostPopular`, categoria Música: 1 unidade da cota, guardado 6 horas), e cada artista de um vídeo cantado aqui entra na fileira. Tudo toca pelo player oficial. |
| **Toque e cante** | 25 músicas brasileiras e internacionais ligadas direto a vídeos de karaokê do YouTube (com um vídeo reserva cada), que tocam com um toque, sem chave. Dados em `public/js/sugestoes.js`. |
| **Lista compartilhada** | As músicas do YouTube cantadas em qualquer Tributo entram numa lista sem repetir ("Mais cantadas no Tributo"), que toca com um toque, mesmo sem a chave do YouTube. Roda no próprio Netlify do portfólio (`netlify/tributo-api.mjs`, Netlify Functions + Blobs), que também faz a busca e o "em alta" com a chave guardada no site (`YT_API_KEY`). Título confirmado pelo YouTube, limite por endereço e só o próprio site grava. Alternativa: servidor em `cloud/` (Cloudflare Worker + Durable Object SQLite). |
| **Busca sem chave** | No site, a busca usa a busca interna do YouTube (InnerTube) pela função do Netlify, sem chave, e confere pelo oEmbed oficial se o vídeo pode tocar fora do YouTube. A chave oficial (`YT_API_KEY`) fica de reserva. A busca interna não é uma API pública: vai contra os termos do YouTube e pode parar sem aviso; foi escolha do dono do site, para uso da família. |
| **Uma chave só** | O celular pede a busca para a TV, que usa a chave dela. Ninguém precisa colar a chave no celular. |

## Recursos de karaokê de verdade

- **Voz na caixa:** quem canta pelo celular sai no alto-falante da TV ou do notebook,
  junto com a música (WebRTC com atraso de reprodução mínimo: `playoutDelayHint = 0`).
  Opcional também para microfones ligados no próprio aparelho (receptor sem fio, com fio).
- **Voz de palco:** filtro de grave, compressor e reverberação de sala por convolução,
  com a resposta da sala gerada na hora (sem arquivo de áudio).
- **Fila de músicas:** o que for pedido durante uma música entra na fila; depois do
  resultado, a próxima começa sozinha em 15 segundos.
- **Tom:** sobe ou desce a música em semitons sem mudar o andamento (AudioWorklet de
  pitch shift, no fio de áudio do navegador), e a pontuação acompanha. Vale para a faixa
  guia e arquivos do computador; o YouTube não deixa mexer no som.
- **Tirar a voz original** de arquivos do computador (cancelamento do centro do estéreo).
- **Aplausos no fim**, sintetizados, mais fortes quanto maior a nota.

## App instalável e histórico

- **PWA:** `manifest.webmanifest` (TV e PC) e `manifest-mic.webmanifest` (celular, abre
  direto no microfone), ícones em `public/icons` e `sw.js`. O service worker guarda o app
  no aparelho (stale-while-revalidate), busca as músicas na rede primeiro e nunca guarda
  `api/`, a sala nem o YouTube. Para soltar uma versão nova do cache, mude `VERSION`.
- **Histórico:** `js/history.js` grava cada rodada no IndexedDB do aparelho (a TV guarda a
  sala toda). O resultado mostra recorde ou evolução desde a última vez, e em Cantores
  aparece o recorde, a média recente e se cada um está subindo.

## Detecção de tom fora da tela (AudioWorklet + WebAssembly SIMD)

O YIN roda num AudioWorklet, no fio de áudio do navegador, compilado de
`src/yin.ts` (AssemblyScript) para WebAssembly com SIMD (4 contas por instrução):

```
npx asc src/yin.ts -O3 --runtime stub --enable simd --noAssert -o yin.wasm
```

O `.wasm` (1,3 KB) vai embutido em `public/js/pitch.js`. Sem AudioWorklet ou sem SIMD,
o Tributo cai no YIN em JavaScript, com o mesmo resultado.

| Medida | Antes (JS no fio principal) | Agora (WASM no AudioWorklet) |
|---|---|---|
| Tempo por leitura (Node) | 0,715 ms | 0,113 ms (6,3x) |
| Leituras por segundo (Chromium) | 33 | 86 |
| Script no fio principal | 10,7 ms/s | 5,3 ms/s |
| Diferença de tom entre os dois | | 0,000 cent |

## Pontuação por decisão (atraso automático)

Em vez de classificar cada leitura como certa ou errada no instante exato, o `Scorer`
decide a que nota ela pertence:

1. **Atraso aprendido:** a cada 1,5 s, correlação cruzada entre as últimas leituras e a
   melodia, testando atrasos de 0 a 900 ms. Só muda com um pico claro (acima de 1,4× a
   média) e anda 70% por vez, então voz aleatória não puxa o atraso.
2. **Alinhamento monotônico** (versão online e gulosa de DTW/Viterbi): cada leitura
   escolhe, entre as notas próximas, a de menor custo (semitons de distância + tempo fora
   da nota dividido pela folga de ritmo) e nunca volta para uma nota que já passou.

Com cantores simulados (média de 5 rodadas, `scripts` de teste fora do repositório):

| Caso | Antes | Agora |
|---|---|---|
| Atraso certo | 9.352 | 9.352 |
| Atraso real 350 ms, ajuste em 150 | 6.344 | 9.273 |
| Chromecast 550 ms, ajuste em 150 | 3.711 | 8.835 |
| Humano: ritmo ±100 ms, tom ±0,35 | 6.678 | 8.472 |
| Voz aleatória | 1.539 | 1.980 |

Você canta, o navegador detecta o tom da sua voz (algoritmo YIN) e compara com a
nota certa de cada sílaba. A faixa de notas rola como num jogo de cantar, a letra
acende sílaba por sílaba e o placar vai até 10.000 pontos.

Sem dependências: só Node 18 ou mais novo.

## Rodar

```bash
cd karaoke
npm start            # http://localhost:8080
```

Abra `http://localhost:8080`, ligue o microfone e aperte **Cantar** na música demo.

## De onde vêm as notas

A pontuação "de verdade" precisa saber a melodia. Ela vem de um arquivo
**UltraStar `.txt`** (o formato do UltraStar Deluxe / Vocaluxe): cada linha diz
quando começa a sílaba, quanto dura e qual é a nota.

- Coloque os `.txt` em `public/songs/`; eles aparecem na biblioteca.
- Para tocar com um vídeo do YouTube, acrescente no arquivo a linha
  `#YOUTUBE:https://www.youtube.com/watch?v=...` (tag própria do Tributo), ou
  escolha o vídeo pela busca ou pelo link depois de abrir as notas.
- Se o `.txt` tiver `#MP3:arquivo.mp3` e o arquivo estiver na mesma pasta, ele toca o áudio.
- Sem vídeo nem áudio, o app toca a própria melodia como **faixa guia**.
- `#CHORDS:0:C 32:G ...` (tag própria) acrescenta acordes à faixa guia.

**Sem arquivo de notas** (só o vídeo), o app entra no **modo livre**: mostra o
traço da sua voz e mede só a afinação geral (se você fica perto de alguma nota
da escala). Ele não sabe a melodia, então não diz se você cantou a nota certa.

O vídeo do YouTube toca pelo player oficial incorporado; nada é baixado. Por isso
o app também não consegue ler o áudio do vídeo para criar as notas sozinho.

Um vídeo e um arquivo de notas raramente começam no mesmo ponto: use **← / →**
(ou "Letra − / +") até a letra bater com o vídeo. O ajuste fica salvo por música.

## Buscar no YouTube (opcional)

A busca usa a YouTube Data API v3 com uma chave sua (grátis, com cota diária):

1. No Google Cloud Console, crie um projeto, ative a **YouTube Data API v3** e
   crie uma **chave de API** (dá para restringir a chave a essa API).
2. Ponha a chave **no servidor**, e todos os aparelhos buscam sem guardar nada:
   - `YT_API_KEY=suachave npm start`, ou
   - salve a chave num arquivo `youtube-key.txt` na pasta `karaoke/`.
   Ou cole a chave em **Ajustes** (fica só naquele navegador).

Colar o link continua funcionando sem chave.

## Na TV

O microfone precisa estar no aparelho que roda a detecção de tom. Duas formas:

### 1. Tudo no computador + Chromecast/HDMI (mais simples)
Abra `http://localhost:8080` no Chrome do PC/notebook, ligue o microfone e use
**Transmitir › Transmitir guia** (Chromecast) ou um cabo HDMI. A transmissão tem
atraso: depois da primeira música o app mostra o atraso que mediu e oferece
ajustar com um toque (ou use **↑ / ↓**). Com Chromecast costuma ficar entre 300 e 600 ms.

### 2. TV mostra, celular é o microfone e o controle
1. Uma vez: `npm run cert` (precisa do `openssl`; no Windows vem com o Git for Windows).
   O celular só libera o microfone em página **https**, por isso o certificado.
2. `npm start`. O terminal mostra os endereços.
3. Na TV (navegador da Smart TV): `http://IP-DO-PC:8080/?tv`. Aperte OK uma vez
   para liberar o som. A TV mostra a sala e um QR code.
4. No celular: abra o endereço `https://IP-DO-PC:8443/mic.html?sala=XXXX`
   (aceite o aviso do certificado, que é seu), ligue o microfone e escolha a
   música pela lista, pela busca ou colando o link.

O celular manda só o **tom** detectado (poucos bytes, ~30 vezes por segundo), não o
áudio. A TV pontua pelo relógio do próprio vídeo, então o Wi-Fi quase não atrapalha.
Deixe a tela do celular ligada (o app pede para ela não apagar).

Se o navegador da TV for antigo e o YouTube não tocar, use a forma 1.

**Por que não um app de Chromecast "de verdade"?** O receptor próprio do Google
Cast exige cadastro pago de desenvolvedor e registrar o aparelho, e o player do
YouTube dentro de um receptor próprio tem limitações. Transmitir a guia do
Chrome dá o mesmo resultado sem nada disso.

## Vários cantores (até 4)

Cada cantor tem cor, traço da voz e placar próprios, e no fim sai o ranking.

- **Celulares:** todo mundo pode entrar na sala pelo QR code da tela inicial e fica
  na plateia (escolhe música, toca, pausa). Quem quiser cantar aperta **Quero cantar**
  e entra no placar; **Sair do palco** volta para a plateia.
- **Microfones ligados no PC:** em **Cantores › Adicionar cantor**, escolha o microfone.
  Dá para ter mais de um (por exemplo dois microfones USB).
- **Receptor sem fio com 2 microfones:** a maioria manda o microfone 1 no canal
  esquerdo e o 2 no direito. Adicione um cantor no canal **Esquerdo** e outro no
  **Direito** do mesmo receptor.

### Onde o microfone precisa estar ligado
O app só ouve microfones ligados no aparelho que roda a página (PC ou celular).
Um microfone ligado **só na caixa de som ou na TV** não chega ao app, porque a
caixa toca a voz mas não manda o áudio de volta. Saídas:
- microfone sem fio com receptor USB no PC;
- cabo da saída "line out"/"rec out" da caixa até a entrada de microfone/linha do PC
  (nesse caso todas as vozes chegam misturadas: vale para um cantor por vez);
- celulares como microfone.

## Pontuação

- Tolerante a oitava: homem e mulher cantam a mesma música.
- Dificuldade: Fácil aceita 2 semitons de diferença, Normal 1, Difícil só a nota exata.
- 9.000 pontos pelas notas (as douradas valem o dobro) + 1.000 de bônus pelas linhas.
- Notas "F" (livres) não contam; notas de rap contam se houver voz.

## Visual (Tailwind)

O visual usa Tailwind CSS. O CSS já vem compilado em `public/css/tributo.css`,
então o app roda sem internet e sem instalar nada. Para mudar o visual:

```bash
npm i -D tailwindcss@3
npm run css      # lê src/tailwind.css e tailwind.config.js
```

Testado de 360 px (celular pequeno) até 1920 px (TV), sem nada vazando da tela.
O ponto de quebra `tv:` (1600 px ou mais) aumenta letra, placar e tela inicial.

## Atalhos
Espaço toca/pausa · R recomeça · ← → letra · ↑ ↓ atraso da voz · F tela cheia · M painel

## Arquivos
- `src/tailwind.css` + `tailwind.config.js`: fonte do visual (gera `public/css/tributo.css`)
- `server.js`: servidor local (arquivos, lista de músicas, busca do YouTube, WebSocket TV↔celular)
- `public/index.html` + `js/stage.js`: palco (PC ou TV)
- `public/mic.html` + `js/micpage.js`: celular como microfone e controle (cada celular é um cantor)
- `js/pitch.js` (YIN), `js/scoring.js`, `js/ultrastar.js`, `js/lane.js`, `js/media.js`, `js/ytsearch.js`
- `public/songs/demo-acende-a-luz.txt`: demo com a melodia da "Ode à Alegria"
  (Beethoven, domínio público) e letra original

Uso pessoal, em casa.
