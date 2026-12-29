import test from 'node:test';
import assert from 'node:assert/strict';
import admin from '../netlify/functions/admin.mts';
import metricas from '../netlify/functions/get-metrics.mts';
import { cookieNovo, DURACAO } from '../netlify/lib/sessao.mts';

const conta = (usuario, senha) => { process.env.ADMIN_USUARIO = usuario; process.env.ADMIN_SENHA = senha; };
const pede = (metodo, cookie, corpo) => new Request('https://site.test/api/admin', { method: metodo, headers: cookie ? { cookie } : {}, body: corpo && JSON.stringify(corpo) });
const so = (c) => c.split(';')[0];
const entra = (usuario, senha) => admin(pede('POST', null, { usuario, senha }));

test('sem variáveis, tudo fica fechado', async () => {
  delete process.env.ADMIN_USUARIO; delete process.env.ADMIN_SENHA;
  assert.equal((await entra('', '')).status, 503);
  assert.equal((await metricas(pede('GET'))).status, 401);
  assert.equal((await metricas(pede('GET', `portfolio_admin=${Date.now() + 1e6}.null`))).status, 401);
});

test('só a senha certa entra, e o cookie é protegido', async () => {
  conta('ana', 'segredo-de-teste');
  for (const [u, s] of [['ana', 'admin123'], ['outra', 'segredo-de-teste'], ['ana', '']]) assert.equal((await entra(u, s)).status, 401);
  assert.equal((await admin(pede('POST', null, { usuario: ['ana'], senha: {} }))).status, 400);
  const r = await entra('ana', 'segredo-de-teste');
  assert.equal(r.status, 200);
  for (const parte of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(r.headers.get('set-cookie').includes(parte), parte);
  assert.equal((await (await admin(pede('GET', so(r.headers.get('set-cookie'))))).json()).usuario, 'ana');
});

test('métricas só com sessão válida', async () => {
  conta('ana', 'segredo-de-teste');
  const bom = so(cookieNovo());
  assert.equal((await metricas(pede('GET'))).status, 401);
  assert.equal((await metricas(pede('GET', so(cookieNovo(Date.now() - DURACAO * 1000 - 1))))).status, 401, 'vencida');
  assert.equal((await metricas(pede('GET', bom.replace(/=(\d+)/, (_, n) => '=' + (Number(n) + 1e9))))).status, 401, 'validade adulterada');
  assert.equal((await metricas(pede('GET', bom))).status, 200);
  conta('ana', 'senha-nova');
  assert.equal((await metricas(pede('GET', bom))).status, 401, 'senha trocada derruba a sessão');
});
