#!/usr/bin/env node
// Depois do build, escreve uma página pronta para cada idioma e endereço, com título, descrição e um resumo em texto.
// O Google e os aplicativos de mensagem leem isso sem precisar rodar o site. O React troca o resumo pela página de verdade.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = process.argv[2] || path.join(raiz, 'dist');
const SITE = 'https://wbarbosa.dev.br';
const { outputFiles } = await build({
  stdin: { contents: ['pt', 'en', 'es'].map((i) => `export { default as ${i} } from './${i}.ts';`).join('\n'), resolveDir: path.join(raiz, 'src', 'idiomas') },
  bundle: true, write: false, format: 'esm', logLevel: 'error',
});
const textos = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const IDIOMAS = { pt: ['pt-BR', 'pt_BR', ''], en: ['en', 'en_US', '/en'], es: ['es', 'es_ES', '/es'] };
const e = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const endereco = (id, pagina) => SITE + (IDIOMAS[id][2] + (pagina && `/${pagina}`) || '/');
// Endereços além do início (''). Cada um também precisa de uma linha em netlify.toml.
const PUBLICOS = Object.keys(textos.pt.publicos);
const PAGINAS = ['', 'casos', ...PUBLICOS.map((p) => `para-${p}`)];
const publico = (t, pagina) => t.publicos[pagina.replace('para-', '')];
const modelo = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const alternativas = (pagina) => [...Object.keys(IDIOMAS), 'pt'].map((id, i) => [i === 3 ? 'x-default' : IDIOMAS[id][0], endereco(id, pagina)]);

function resumo(id, pagina, t) {
  const link = (url, nome) => `<a href="${url.replace(SITE, '') || '/'}">${e(nome)}</a>`;
  const bloco = (titulo, texto) => `<h3>${e(titulo)}</h3><p>${e(texto)}</p>`;
  const casos = Object.values(t.topicos);
  const p = publico(t, pagina);
  const corpo = p
    ? `<h1>${e(p.titulo)}</h1><p>${e(p.texto)}</p><h2>${e(t.areas.dores)}</h2>${p.itens.map((x) => bloco(x.dor, x.feito)).join('')}<h2>${e(t.areas.pagina)}</h2><p>${e(p.landing)}</p>`
    : pagina === 'casos'
    ? `<h1>${e(t.casos.titulo)}</h1><p>${e(t.casos.texto)}</p>${casos.map((c) => `<h2>${e(c.nome)}</h2><p>${e(c.chamada)}</p>${c.casos.map((x) => bloco(x.nome, `${x.dor} ${x.feito}`)).join('')}`).join('')}`
    : `<h1>Wallace Barbosa, ${e(t.entrada.cargo)}</h1><p>${e(t.entrada.texto)}</p><h2>${e(t.solucoes.titulo)}</h2>${t.solucoes.itens.map((s) => bloco(s.titulo, s.texto)).join('')}<h2>${e(t.casos.titulo)}</h2>${casos.flatMap((c) => c.casos.filter((x) => x.depoimento)).map((x) => `<blockquote><p>${e(x.depoimento.texto)}</p><p>${e(x.depoimento.nome)}, ${e(x.depoimento.papel)}</p></blockquote>`).join('')}<ul>${casos.map((c) => `<li>${e(c.nome)}: ${e(c.casos.map((x) => x.nome).join(', '))}</li>`).join('')}</ul><h2>${e(t.historia.titulo)}</h2><p>${e(t.historia.texto)}</p><h2>${e(t.duvidas.titulo)}</h2>${t.duvidas.itens.map((d) => bloco(d.q, d.a)).join('')}`;
  return `<main>${corpo}<p>${PAGINAS.map((x) => link(endereco(id, x), publico(t, x)?.nome ?? (x ? t.casos.titulo : 'Wallace Barbosa'))).join(' ')}</p></main>`;
}

function pagina(id, qual) {
  const t = textos[id];
  const [codigo, local] = IDIOMAS[id];
  const url = endereco(id, qual);
  const titulo = e(publico(t, qual)?.seoTitulo ?? (qual ? t.seo.casosTitulo : t.seo.titulo));
  const descricao = e(publico(t, qual)?.seoDescricao ?? (qual ? t.seo.casosDescricao : t.seo.descricao));
  let html = modelo;
  // Cada troca precisa achar o seu lugar: se o index.html mudar, o build para aqui em vez de publicar errado.
  const troca = (padrao, novo) => {
    if (!padrao.test(html)) throw new Error(`Páginas: não achei ${padrao} no index.html`);
    html = html.replace(padrao, () => novo);
  };
  troca(/<html lang="[^"]*"/, `<html lang="${codigo}"`);
  troca(/<title>[^<]*<\/title>/, `<title>${titulo}</title>`);
  troca(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${descricao}"`);
  troca(/<link rel="canonical" href="[^"]*"/, `<link rel="canonical" href="${url}"`);
  troca(/(<link rel="alternate" hreflang="[^>]*>\s*)+/, alternativas(qual).map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${u}" />\n  `).join(''));
  troca(/<meta property="og:locale" content="[^"]*"/, `<meta property="og:locale" content="${local}"`);
  troca(/<meta property="og:title" content="[^"]*"/, `<meta property="og:title" content="${titulo}"`);
  troca(/<meta property="og:description" content="[^"]*"/, `<meta property="og:description" content="${descricao}"`);
  troca(/<meta property="og:url" content="[^"]*"/, `<meta property="og:url" content="${url}"`);
  troca(/<span data-lenta="[^"]*" data-tentar="[^"]*" data-ola="[^"]*">[^<]*</, `<span data-lenta="${e(t.seo.lenta)}" data-tentar="${e(t.seo.tentar)}" data-ola="${e(t.seo.ola)}">${e(t.seo.abrindo)}<`);
  troca(/<div id="root"><\/div>/, `<div id="root">${resumo(id, qual, t)}</div>`);
  return html;
}

const feitas = [];
for (const id of Object.keys(IDIOMAS)) {
  for (const qual of PAGINAS) {
    const arquivo = qual ? `${IDIOMAS[id][2]}/${qual}.html` : IDIOMAS[id][2] ? `${IDIOMAS[id][2]}.html` : '/index.html';
    fs.mkdirSync(path.dirname(path.join(dist, arquivo)), { recursive: true });
    fs.writeFileSync(path.join(dist, arquivo), pagina(id, qual));
    feitas.push([id, qual]);
  }
}
const mapa = feitas.map(([id, qual]) => `  <url>\n    <loc>${endereco(id, qual)}</loc>\n${alternativas(qual).map(([l, u]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>\n`).join('')}  </url>`);
mapa.push(`  <url>\n    <loc>${SITE}/trilha/</loc>\n  </url>`, `  <url>\n    <loc>${SITE}/tributo/</loc>\n  </url>`);
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${mapa.join('\n')}\n</urlset>\n`);
console.log(`Páginas prontas para busca: ${feitas.length}, em ${Object.keys(IDIOMAS).length} idiomas`);
