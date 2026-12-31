// Build da Praça Viva: um app separado do portfólio, servido em /praca-xv/.
// Fica todo nesta pasta para poder virar um repositório próprio depois.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/praca-xv/',
  // mapa-jogo.json e os blocos comprimidos (gerados por scripts/preparar-mapa.mjs) vão como arquivos estáticos
  publicDir: 'gerado',
  // O jogo usa o renderizador WebGPU do Three.js, que vem num pacote próprio (three/webgpu)
  // que já inclui o núcleo. Apontar "three" para ele evita carregar duas cópias da biblioteca.
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  build: {
    outDir: fileURLToPath(new URL('../dist/praca-xv', import.meta.url)),
    emptyOutDir: true,
    target: 'es2022',
    // Rapier traz o WebAssembly embutido no JS; o pedaço é grande de propósito e só carrega no jogo.
    chunkSizeWarningLimit: 2500,
  },
  server: { port: 5175 },
});
