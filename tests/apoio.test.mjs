import test from 'node:test';
import assert from 'node:assert/strict';
import { linkDeApoio } from '../src/lib/apoio.ts';

test('sem link, ou com link que não é https, o botão não aparece', () => {
  for (const base of [undefined, '', '   ', 'nada', 'http://buy.stripe.com/abc', 'javascript:alert(1)', 'https://buy-stripe.com/abc', 'https://wbarbosa.dev.br.golpe.com/x']) {
    assert.equal(linkDeApoio(base, 'porco'), null, String(base));
  }
});

test('marca de onde veio o apoio sem perder o que já estava no link', () => {
  assert.equal(linkDeApoio(' https://buy.stripe.com/abc ', 'porco'), 'https://buy.stripe.com/abc?client_reference_id=porco');
  assert.equal(
    linkDeApoio('https://buy.stripe.com/abc?utm_source=site&client_reference_id=velho', 'portfolio-en'),
    'https://buy.stripe.com/abc?utm_source=site&client_reference_id=portfolio-en',
  );
});

test('origem fora da regra do Stripe fica de fora, e o link continua valendo', () => {
  assert.equal(linkDeApoio('https://buy.stripe.com/abc', 'com espaço'), 'https://buy.stripe.com/abc');
  assert.equal(linkDeApoio('https://buy.stripe.com/abc', 'x'.repeat(201)), 'https://buy.stripe.com/abc');
});

test('aceita os domínios do Stripe e o próprio em wbarbosa.dev.br', () => {
  assert.equal(linkDeApoio('https://donate.stripe.com/abc', 'porco'), 'https://donate.stripe.com/abc?client_reference_id=porco');
  assert.equal(linkDeApoio('https://pagar.wbarbosa.dev.br/b/abc', 'porco'), 'https://pagar.wbarbosa.dev.br/b/abc?client_reference_id=porco');
});

test('o link padrão do site é aceito', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/dados.ts', import.meta.url), 'utf8');
  const [, padrao] = src.match(/export const APOIO = '([^']+)'/);
  assert.ok(linkDeApoio(padrao, 'portfolio-pt'));
});
