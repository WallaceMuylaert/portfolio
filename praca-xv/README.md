# Praça Viva

Jogo de mundo aberto no navegador, na Praça XV, Centro do Rio. Por enquanto é a **engine**: pessoas com
rotina e reações, trânsito com física, o jogador a pé e de carro, e o mapa do *Detetive Cidadão*.
Fica em `/praca-xv/` no portfólio e está todo nesta pasta para virar um repositório próprio depois.

```bash
npm run dev:praca          # http://localhost:5175/praca-xv/
npm run test:js            # testes (incluem a simulação das pessoas e a física dos carros)
```

Endereços úteis: `?debug` (fps, chamadas de desenho, posição), `?webgl` (força WebGL 2), `?hora=19` (começa à noite),
`?esboco` (mapa provisório, sem os blocos 3D).

## Como está montado

```
main.ts ── laço: física a 60 Hz fixo · simulação a 30 Hz · desenho na taxa da tela
 ├─ mundo/    mapa → física (paredes), grade de navegação, rede de ruas, blocos 3D por perto
 ├─ npc/      população em ECS (bitECS) + mente com IA de utilidade
 ├─ humanos/  modelo humano CC0 com animações de captura (corpo por código como reserva) e multidão com LOD
 ├─ veiculos/ física do carro (Rapier) e motoristas de IA
 ├─ jogador/  controlador de personagem e entrar/sair do carro
 └─ motor/    física, entrada (teclado, toque, controle), câmera, eventos, som
```

| Peça | Técnica | Por quê |
| --- | --- | --- |
| Gráficos | Three.js com `WebGPURenderer` (cai para WebGL 2 sozinho) | WebGPU é a API nova das placas de vídeo; o mesmo código roda nos dois |
| Física | Rapier em WebAssembly, versão SIMD quando o aparelho suporta | Motor em Rust, determinístico e rápido; SIMD faz 4 contas por instrução |
| Carros | Veículo de raios (`DynamicRayCastVehicleController`) | Mola, amortecedor e atrito por roda, estável com vários carros; batidas viram dano pela força de contato |
| Pessoas | ECS: cada pessoa é um número, os dados ficam em arrays tipados | Centenas de pessoas percorridas em sequência, sem objetos por pessoa |
| Decisões | IA de utilidade (`npc/mente.ts`): nota de 0 a 1 por ação, vence a maior | Comportamento emerge das necessidades (energia, fome, vontade de conversar, medo, curiosidade) e da personalidade |
| Caminhos | Campos de fluxo na grade (`mundo/grade.ts`) | Um Dijkstra por destino serve a todo mundo: cada pessoa só lê a célula vizinha |
| Reações | Eventos com raio (`motor/eventos.ts`) | Batida, atropelamento e buzina assustam ou atraem quem está perto, cada um com seu atraso |
| Gente | Corpos com rosto, olhos e cabelo da Quaternius (CC0, 65 ossos) e 28 animações de captura (`humanos/modelo.ts`); corpo gerado por código como reserva (`?procedural`) | Movimento de gente de verdade; a roupa é pintada por vértice e misturada com a pele na placa de vídeo (TSL), então cada pessoa se veste diferente com a mesma malha |
| Queda | Corpo mole de 11 peças com juntas no Rapier (`humanos/boneco.ts`), que assenta e levanta com a animação de levantar do chão | Quem é derrubado cai, rola e bate no chão e nos degraus pela física; esbarrão andando abre caminho, correndo faz tropeçar, em disparada derruba |
| Colisão | Malha de triângulos tirada de cada bloco 3D (`mundo/colisao.ts`) + cápsulas para as pessoas perto do jogador (`npc/corposFisicos.ts`) | O que se vê é o que bate: troncos, escadas, meio-fios, grades, bancos; testes no mapa inteiro garantem que nada é atravessado |
| A pé | Controlador de personagem do Rapier para paredes + raio para o chão (`jogador/jogador.ts`) | Acelera e freia com peso, gira para onde você aponta, sobe meio-fio e não afunda parado |
| Veículos | 8 modelos inventados (`veiculos/fisicaCarro.ts`): compacto Pulga, sedã Guanabara, Táxi carioca, picape Mutirão, van Lotação, ônibus Circular, moto Corisco e bicicleta Magrela | Cada um com massa, motor, aderência, mola e esterço próprios; um de cada fica estacionado perto do começo; moto e bicicleta não tombam e o piloto inclina na curva |
| Interação | Cadastro único guiado por dados (`src/motor/interacoes.ts`): cada tipo de lugar diz o verbo, as vagas, a animação, quantos usam por vez e se as pessoas da rua também usam. Sentar no banco, lanche no quiosque, olhar a baía nos mirantes (saem da linha da costa do mapa, `mundo/orla.ts`), ligar do orelhão e ler a banca (achados na arte 3D de cada bloco, `mundo/objetosDaArte.ts`) |
| Desempenho | `src/motor/desempenho.ts`: mede cada quadro (p50, p95, travões, memória) e um governador baixa ou sobe a qualidade (resolução, gente, corpos moles) para ficar na meta de 30 fps no p95 num celular simples. `?medir` mostra o relatório; o teste mede a simulação no mapa real e o tamanho do download |
| Agenda viva | `src/motor/agenda.ts`: compromissos em dados por hora e dia da semana. A barca chega de 2 em 2 horas e desce gente; o bonde (`veiculos/vlt.ts`) anda no trilho real do mapa, para para quem está no caminho, para no ponto da Praça XV e leva quem esperava; sábado das 9h às 17h tem feira de antiguidades com 10 barracas; dia útil tem hora do rush. `?dia=sabado` para testar |
| Crime e consequência | `src/justica/`: ficha, polícia e processo. Tomar o carro de alguém (roubo), pegar a viatura (furto), atropelar e fugir do local viram crime com testemunhas; guardas a pé correm pelo mapa até você. Preso, você passa pelos direitos do preso, audiência de custódia, denúncia do Ministério Público e sentença pelas provas (prisão, serviço à comunidade ou absolvição). Bater em algo é prejuízo para o dono: o Estado cobra pela PGE, a Prefeitura pela PGM e o particular por conta própria. O crime não dá prêmio |
| Caderno e missões | `src/educativo/missoes.ts`: o botão do caderno abre as missões de descoberta. Uma pista (com seta e distância na tela) leva a um lugar histórico; lá aparece uma pergunta com explicação, e depois a próxima pista. Três missões: Império à República, Água e barcas, Quem faz o quê (PGE, MP e juiz) |
| Pombos e ambulantes | `mundo/pombos.ts`: bandos perto dos quiosques e bancos que ciscam, levantam voo quando alguém passa correndo ou um carro chega, voam em bando e pousam de novo (80 pombos custam menos de 0,1 ms). `npc/ambulantes.ts`: três vendedores rodam a praça anunciando e param para atender (Comprar) |
| Chuva e abrigo | `mundo/clima.ts`: de vez em quando o céu fecha e chove, aos poucos (`?chuva=1` para testar). Gotas instanciadas em volta da câmera, céu e sol mais escuros, chiado da chuva. Quem não tem guarda-chuva corre para os abrigos (quiosques, barcas, pontos do bonde, Arco do Teles) e sai quando passa; quem tem abre o guarda-chuva |
| Vida de perto | `humanos/vida.ts`: piscam, respiram (mais forte depois de correr), viram a cabeça para quem fala com elas, para o jogador e para o que as assustou, dão olhadas em volta, acenam a cabeça falando; humor muda postura e sobrancelhas. O jogador também |
| Semáforos | `veiculos/semaforos.ts`: dois grupos por cruzamento, amarelo e todo vermelho; carros param na retenção, pedestres atravessam com o verde da sua direção |
| Interpolação | `motor/interpolacao.ts`: física em passos fixos, desenho entre os passos (câmera, jogador, carros e pessoas sem tranco) |
| Carro sólido | `veiculos/contatoPessoa.ts`: carro do trânsito parado bloqueia, devagar empurra, acima de 3 m/s derruba o jogador |
| Roubo de carro | `jogador/roubo.ts`: vai até a porta do motorista, abre, puxa o motorista (cai, levanta, foge ou reclama) e entra; conta como crime |
| Dano no carro | `visualCarro.amassar` afunda a lataria do lado da pancada; `veiculos/fumaca.ts` solta fumaça clara, escura e fogo pelo dano; motor para no fim |
| Direção | Volante que endurece com a velocidade, controle de estabilidade e pressão aerodinâmica (`veiculos/fisicaCarro.ts`) | Estável em alta, derrapa de propósito no freio de mão; a carroceria inclina nas curvas e afunda na freada |
| Visual | Tons de cinema (ACES), céu em degradê feito na placa de vídeo (TSL) e luz ambiente de uma foto 360° (HDRI) | Cores naturais e reflexos de cidade com um arquivo de 180 KB |
| Multidão | LOD: pool de humanos animados perto, poses "assadas" com instâncias longe | Perto, animação completa; longe, centenas de pessoas em 9 chamadas de desenho |
| Mundo | Blocos de 200 × 200 m carregados por perto (`mundo/blocos.ts`) e comprimidos com meshoptimizer | Só o que está em volta fica na memória; os blocos ficam ~3x menores |

### O ciclo de vida das pessoas

Cada pessoa nasce numa saída do mapa ou desce da barca, com aparência, idade, personalidade e um tempo para ficar.
Passeia, senta nos bancos quando cansa, come no quiosque, conversa com quem encontra, olha os monumentos,
espera a rua ficar livre (ou corre se um carro vem), foge de batidas, socorre quem foi atropelado e, quando o
tempo acaba, vai embora ou pega a barca. A quantidade de gente segue a hora do dia.

## Mapa e créditos

- O mapa vem do *Detetive Cidadão* (`mapa/`), gerado do **OpenStreetMap**: © colaboradores do OpenStreetMap,
  [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). `scripts/preparar-mapa.mjs` recorta a área jogável
  (`gerado/mapa-jogo.json`) e comprime os blocos dela no build. Os 279 blocos originais ficam em `mapa/cenario`.
- Materiais e texturas dos blocos são desenhados por código (`mundo/materiais.ts`), sem fotos.
- Gente: *Universal Base Characters* e *Universal Animation Library* 1 e 2 (versões gratuitas) da
  [Quaternius](https://quaternius.com), **CC0** (domínio público), prontos em `assets/humanos/` (1,3 MB ao todo).
- Luz ambiente: HDRI *city* da [Poly Haven](https://polyhaven.com/hdris) (CC0), pelo pacote `@pmndrs/assets`.
- Carros, cabelo, roupas e sons são feitos por código neste projeto: nenhum modelo, som ou código de outros jogos.

## Próximos passos

1. Semáforos funcionando (os dados já estão no mapa) e faixa de pedestre com prioridade.
2. Roupas modeladas (camisa solta, saia, calça larga) por cima do corpo, e mais rostos e penteados.
3. Rapier com o `.wasm` separado (hoje vem embutido no JS e pesa ~1,6 MB com gzip).
4. Simulação das pessoas num Web Worker, para o celular sobrar mais tempo para desenhar.
5. Missões educativas sobre a história de cada lugar.
