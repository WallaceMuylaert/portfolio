# README.md

## 📚 Visão Geral
Este é um **portfólio pessoal** construído com **React**, **TypeScript**, **Vite**, e **Framer Motion**. O projeto inclui:
- PC gamer em 3D na página inicial (three.js, em `src/lib/pc3d.ts`), fontes **Saira** e **Barlow**.
- Animações suaves usando **Framer Motion**.
- Layout completamente **responsivo** e **acessível** (focus outlines, contrastes, aria‑labels).
- Dockerfile para build e servir com **Nginx**.
- Configuração para publicação no **Netlify** via `netlify.toml`.
- Testes automatizados usando **Playwright** + **pytest**.

## 🚀 Como executar localmente
```bash
# Instalar dependências
npm ci

# Desenvolvimento (hot‑reload)
npm run dev

# Conferir os tipos (o build também confere, e para se houver erro)
npm run typecheck

# Build de produção
npm run build
```

## 🐳 Executar com Docker
```bash
# Build da imagem Docker
docker build -t portfolio .

# Rodar o container
docker run -p 8080:80 portfolio
```
Acesse `http://localhost:8080`.

## 📦 Deploy no Netlify
1. Crie um novo site no Netlify e conecte ao repositório Git.
2. Netlify usa o comando `npm run build` (já definido no `netlify.toml`).
3. O diretório `dist` será publicado automaticamente.

## 🧪 Testes automatizados
### Pré‑requisitos
```bash
pip install -r requirements.txt  # instala pytest e playwright
playwright install                # instala browsers usados nos testes
```
### Executar os testes
```bash
pytest
npm run test:js   # nomes de usuário da Trilha e classificador, sem instalar nada além do npm ci
```
Os testes verificam que a página carrega, verifica a presença dos elementos principais e roda uma checagem de acessibilidade com **axe‑core**.

## 🛠️ Estrutura de pastas
```
portfolio/
├─ src/                # Código fonte React
│   ├─ App.tsx         # Rotas: /, /casos e /admin
│   ├─ dados.ts        # Todos os textos e casos de sucesso (edite aqui)
│   ├─ pages/          # Home e Casos
│   ├─ lib/            # Classificador de textos da demonstração
│   ├─ index.css
│   └─ main.tsx
├─ public/             # (vazio, Vite serve index.html na raiz)
├─ trilha/             # App de estudos com conta, publicado em /trilha/
├─ tributo/            # Karaokê, publicado em /tributo/
├─ tests/              # Testes Playwright + pytest
│   └─ test_app.py
├─ Dockerfile
├─ netlify.toml
├─ package.json
└─ README.md
```

## 🎨 Design System
- Fontes: **Saira** (títulos) e **Barlow** (texto), do Google Fonts.
- Cores: variáveis em `:root`, em `src/index.css`.
- Radius, transições e sombras consistentes.
- Focus-visible com contorno de alto contraste.

## 📈 Próximos passos
- Adicionar mais projetos na seção "Projetos".
- Integrar GitHub Actions para CI/CD (build, lint, testes).
- Otimizar SEO (meta tags, Open Graph).

## 🚋 Trilha PGE-RJ (`/trilha/`)
App de estudos em forma de jogo. As aulas e questões são próprias, em `trilha/conteudo/`. `trilha/scripts/montar.mjs` monta tudo em `dist/trilha` durante o build.

- **Contas:** Netlify Identity. É preciso ligar uma vez no painel do Netlify: projeto, *Identity*, *Enable Identity*. Sem isso, o modo visitante continua funcionando.
- **Progresso:** `netlify/functions/trilha-api.mts`, guardado em Netlify Blobs. Prévias usam um espaço separado do site publicado.
- **Sem ranking, de propósito:** cada pessoa vê só o próprio progresso.
