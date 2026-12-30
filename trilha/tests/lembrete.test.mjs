import test from 'node:test';
import assert from 'node:assert/strict';
import webpush from 'web-push';
import { agoraEm, chaveDo, guardar, inscricaoValida, mensagem, ofensiva, rodada, vence } from '../../netlify/lib/lembrete.mts';

const sub = (endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') => ({ endpoint, keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' } });

// Gaveta de mentira, com o mesmo jeito de listar do Netlify Blobs
function gaveta() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null; },
    async setJSON(k, v) { m.set(k, JSON.stringify(v)); },
    async delete(k) { m.delete(k); },
    async list({ prefix = '', directories = false } = {}) {
      const ks = [...m.keys()].filter((k) => k.startsWith(prefix));
      if (!directories) return { blobs: ks.map((key) => ({ key })), directories: [] };
      const dirs = new Set(), blobs = [];
      for (const k of ks) { const r = k.slice(prefix.length), i = r.indexOf('/'); if (i < 0) blobs.push({ key: k }); else dirs.add(prefix + r.slice(0, i)); }
      return { blobs, directories: [...dirs] };
    },
  };
}

test('só aceita inscrições de serviços de push conhecidos', () => {
  assert.ok(inscricaoValida(sub()));
  assert.ok(inscricaoValida(sub('https://web.push.apple.com/QGx')));
  assert.ok(inscricaoValida(sub('https://updates.push.services.mozilla.com/wpush/v2/x')));
  for (const e of ['http://fcm.googleapis.com/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x', 'https://fcm.googleapis.com:8443/x', 'nada']) assert.ok(!inscricaoValida(sub(e)), e);
  assert.ok(!inscricaoValida({ endpoint: sub().endpoint, keys: { p256dh: '<script>', auth: 'x' } }));
});

test('hora local no fuso da pessoa', () => {
  const a = agoraEm('America/Sao_Paulo', new Date('2026-12-30T22:10:00Z'));
  assert.deepEqual(a, { dia: '2026-12-30', min: 19 * 60 + 10, sem: 3 });
  assert.equal(agoraEm('Europe/Lisbon', new Date('2026-12-30T23:30:00Z')).min, 23 * 60 + 30);
  assert.equal(chaveDo({ fuso: 'America/Sao_Paulo', min: 19 * 60 + 15 }, 'x'), 'aviso/America~Sao_Paulo/19/x');
});

test('dias seguidos iguais aos do app, com protetor', () => {
  const dias = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`2026-12-${String(20 + i).padStart(2, '0')}`, 1]));
  assert.equal(ofensiva(dias, '2026-12-26').n, 7);
  assert.equal(ofensiva(dias, '2026-12-28').n, 7, 'o protetor salva um dia perdido');
  assert.equal(ofensiva(dias, '2026-12-29').n, 0, 'dois dias sem estudar zeram');
  assert.equal(ofensiva({}, '2026-12-29').n, 0);
});

test('vence só no horário, no dia escolhido, uma vez e se ainda não estudou', () => {
  const a = { sub: sub(), min: 19 * 60, dias: [3], fuso: 'America/Sao_Paulo', so: true };
  const as = (h, m) => agoraEm('America/Sao_Paulo', new Date(`2026-12-30T${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`));
  assert.ok(!vence(a, as(18, 50)));
  assert.ok(vence(a, as(19, 0)));
  assert.ok(vence(a, as(19, 45)));
  assert.ok(!vence(a, as(20, 0)), 'mais de uma hora depois, espera o outro dia');
  assert.ok(!vence({ ...a, enviado: '2026-12-30' }, as(19, 15)));
  assert.ok(!vence({ ...a, dias: [1] }, as(19, 15)));
  assert.ok(!vence(a, as(19, 15), '2026-12-30'), 'já estudou hoje');
  assert.ok(vence({ ...a, so: false }, as(19, 15), '2026-12-30'));
});

test('mensagem fala da sequência quando existe', () => {
  assert.match(mensagem(12, false, '2026-12-30').titulo, /12 dias/);
  assert.match(mensagem(0, false, '2026-12-30').url, /#hoje$/);
  assert.match(mensagem(3, true, '2026-12-30').url, /#revisao$/);
});

test('a rodada manda para quem venceu, uma vez, e apaga inscrição vencida', async () => {
  process.env.VAPID_PUBLIC_KEY = 'x'; process.env.VAPID_PRIVATE_KEY = 'y';
  const st = gaveta(), enviados = [];
  const original = webpush.sendNotification;
  webpush.sendNotification = async (s, corpo) => { if (s.endpoint.endsWith('morta')) throw Object.assign(new Error('gone'), { statusCode: 410 }); enviados.push([s.endpoint, JSON.parse(corpo)]); };
  try {
    await guardar(st, 'a1', { sub: sub(), min: 19 * 60, dias: [0, 1, 2, 3, 4, 5, 6], fuso: 'America/Sao_Paulo', so: true, ult: '2026-12-29', seq: 4 });
    await guardar(st, 'a2', { sub: sub('https://fcm.googleapis.com/fcm/send/morta'), min: 19 * 60, dias: [3], fuso: 'America/Sao_Paulo', so: true });
    await guardar(st, 'a3', { sub: sub('https://fcm.googleapis.com/fcm/send/cedo'), min: 21 * 60, dias: [3], fuso: 'America/Sao_Paulo', so: true });
    await guardar(st, 'a4', { sub: sub('https://fcm.googleapis.com/fcm/send/conta'), min: 19 * 60, dias: [3], fuso: 'America/Sao_Paulo', so: true, uid: 'u1' });
    await st.setJSON('estado/u1', { days: { '2026-12-30': 3 } }); // a conta já estudou hoje: nada de aviso
    const agora = new Date('2026-12-30T22:05:00Z');
    assert.deepEqual(await rodada(st, agora), { enviados: 1, removidos: 1 });
    assert.equal(enviados[0][0], sub().endpoint);
    assert.match(enviados[0][1].titulo, /4 dias/);
    assert.ok(!st.m.has('insc/a2'));
    assert.deepEqual(await rodada(st, new Date('2026-12-30T22:20:00Z')), { enviados: 0, removidos: 0 }, 'não repete no mesmo dia');
    await guardar(st, 'a1', { sub: sub(), min: 19 * 60 + 30, dias: [3], fuso: 'America/Sao_Paulo', so: true });
    assert.deepEqual(await rodada(st, new Date('2026-12-30T22:35:00Z')), { enviados: 0, removidos: 0 }, 'mudar a hora no mesmo dia não manda de novo');
  } finally { webpush.sendNotification = original; }
});
