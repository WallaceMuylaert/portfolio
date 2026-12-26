#!/usr/bin/env node
// Copia o Tributo (tributo/public) para dist/tributo depois do build do portfólio,
// para o Netlify servir o karaokê em /tributo/. Roda sozinho no "postbuild".
'use strict';
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..', '..');
const origem = path.join(raiz, 'tributo', 'public');
const destino = path.join(raiz, 'dist', 'tributo');

if (!fs.existsSync(path.join(raiz, 'dist'))) {
  console.error('Tributo: a pasta dist não existe; rode o build do portfólio antes.');
  process.exit(1);
}
fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(origem, destino, { recursive: true });
console.log('Tributo copiado para dist/tributo');
