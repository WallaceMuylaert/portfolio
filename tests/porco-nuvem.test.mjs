import test from 'node:test';
import assert from 'node:assert/strict';
import { DONO_EXPIRA, donoAceito, entrada, origemOk, roteia } from '../porco/nuvem/src/regras.js';

const SITES = 'https://wbarbosa.dev.br,https://*--wallacebarbosa.netlify.app';

test('só entra quem vem do site, com código e papel válidos', () => {
  assert.deepEqual(entrada('https://x/sala/ABCD?papel=dono&segredo=segredo-123', 'https://wbarbosa.dev.br', SITES), { codigo: 'ABCD', papel: 'dono', segredo: 'segredo-123' });
  assert.equal(entrada('https://x/sala/ABCD?papel=dono', 'https://wbarbosa.dev.br', SITES).erro, 400, 'dono sem segredo não entra');
  assert.deepEqual(entrada('https://x/sala/ABCD?papel=ver&id=aparelho-1', 'https://deploy-preview-36--wallacebarbosa.netlify.app', SITES), { codigo: 'ABCD', papel: 'ver', id: 'aparelho-1' });
  assert.equal(entrada('https://x/sala/ABCD?papel=ver&id=aparelho-1', 'https://outro.site', SITES).erro, 403);
  assert.equal(entrada('https://x/sala/AB0O?papel=dono&segredo=segredo-123', 'https://wbarbosa.dev.br', SITES).erro, 404);
  assert.equal(entrada('https://x/sala/ABCD?papel=ver&id=<x>', 'https://wbarbosa.dev.br', SITES).erro, 400);
  assert.equal(entrada('https://x/sala/ABCD?papel=rei', 'https://wbarbosa.dev.br', SITES).erro, 400);
});

test('o curinga das prévias não aceita outro domínio disfarçado', () => {
  assert.ok(origemOk('https://deploy-preview-9--wallacebarbosa.netlify.app', SITES));
  assert.ok(!origemOk('https://evil.com/--wallacebarbosa.netlify.app', SITES));
  assert.ok(!origemOk('https://a.b--wallacebarbosa.netlify.app', SITES));
  assert.ok(!origemOk(null, SITES));
});

test('o servidor põe quem mandou e repassa só JSON pequeno', () => {
  assert.deepEqual(roteia('ver', 'aparelho-1', '{"t":"ola","id":"aparelho-1"}'), { para: 'dono', corpo: { de: 'aparelho-1', m: { t: 'ola', id: 'aparelho-1' } } });
  assert.deepEqual(roteia('dono', 'dono', '{"para":"aparelho-1","m":{"t":"placar"}}'), { para: 'aparelho-1', corpo: { m: { t: 'placar' } } });
  assert.equal(roteia('dono', 'dono', '{"m":1}').para, '*');
  assert.equal(roteia('ver', 'a', 'x'.repeat(20000)), null);
  assert.equal(roteia('ver', 'a', 'não é json'), null);
});

test('só quem abriu a sala volta a ser o dono, até 12 horas parada', () => {
  const agora = Date.now();
  assert.ok(donoAceito(undefined, 'qualquer', agora), 'sala nova: o primeiro é o dono');
  assert.ok(donoAceito({ segredo: 'meu-segredo', quando: agora }, 'meu-segredo', agora));
  assert.ok(!donoAceito({ segredo: 'meu-segredo', quando: agora }, 'outro-segredo', agora), 'quem só sabe o código não toma a sala');
  assert.ok(donoAceito({ segredo: 'meu-segredo', quando: agora - DONO_EXPIRA - 1 }, 'outro-segredo', agora), 'código esquecido volta a ficar livre');
});
