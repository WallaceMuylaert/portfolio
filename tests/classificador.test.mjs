import test from 'node:test';
import assert from 'node:assert/strict';
import { classifica, treina, EXEMPLOS } from '../src/lib/classificador.ts';

const m = treina();
const vai = (t) => classifica(t, m);

test('acerta textos que não estão nos exemplos', () => {
  const casos = {
    saude: ['O hospital não tem o remédio da minha avó', 'Quero marcar uma consulta com médico de coração'],
    tributos: ['Meu IPVA veio com multa', 'Como faço para parcelar uma dívida de imposto?'],
    servidor: ['Quando sai minha aposentadoria? Sou servidora há 30 anos', 'Meu salário veio sem o adicional'],
    cidade: ['Tem um buraco na calçada e a rua está sem luz', 'A chuva causou deslizamento perto das casas'],
    contratos: ['O fornecedor não entregou o material da licitação', 'Queremos renovar o contrato da empresa de limpeza'],
  };
  for (const [certo, textos] of Object.entries(casos)) for (const t of textos) assert.equal(vai(t).ordem[0].id, certo, t);
});

test('diz que não sabe quando nenhuma palavra é conhecida', () => {
  assert.equal(vai('xilofone abracadabra'), null);
  assert.equal(vai(''), null);
});

test('percentuais somam 1 e textos mistos geram dúvida', () => {
  const r = vai('hospital contrato');
  assert.ok(Math.abs(r.ordem.reduce((s, x) => s + x.p, 0) - 1) < 1e-9);
  assert.equal(r.duvida, true);
});

test('deixando um exemplo de fora, acerta bem mais que o acaso', () => {
  let ok = 0, n = 0;
  for (const c of Object.keys(EXEMPLOS)) EXEMPLOS[c].forEach((t, i) => {
    const r = classifica(t, treina({ ...EXEMPLOS, [c]: EXEMPLOS[c].filter((_, j) => j !== i) }));
    n += 1; if (r?.ordem[0].id === c) ok += 1;
  });
  console.log(`# ${ok} de ${n}`);
  assert.ok(ok / n > 0.45);
});
