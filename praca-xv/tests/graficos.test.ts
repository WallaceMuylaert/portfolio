// Níveis de gráfico: cada um é mais pesado que o anterior, o botão dá a volta por todos e a
// escolha fica guardada no aparelho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORDEM, PERFIS, escolhaSalva, nivelDoDegrau, proxima, salvarEscolha, type Nivel } from '../src/motor/graficos.ts';

test('do Baixo ao Ultra, tudo só aumenta', () => {
  const niveis: Nivel[] = ['baixo', 'medio', 'maximo', 'ultra'];
  for (let i = 1; i < niveis.length; i++) {
    const a = PERFIS[niveis[i - 1]], b = PERFIS[niveis[i]];
    for (const k of ['resolucao', 'sombra', 'sombraArea', 'distancia', 'gente', 'bonecos', 'brilho', 'nitidez'] as const) assert.ok(b[k] >= a[k], `${k} diminui de ${a.rotulo} para ${b.rotulo}`);
  }
  assert.ok(PERFIS.ultra.oclusao && PERFIS.ultra.brilho > 0 && PERFIS.ultra.sombra >= 4096);
  assert.ok(!PERFIS.baixo.oclusao && PERFIS.baixo.brilho === 0);
});

test('o botão passa por todos e volta ao automático; a escolha fica guardada', () => {
  let e = ORDEM[0];
  const vistos = new Set<string>();
  for (let i = 0; i < ORDEM.length; i++) { vistos.add(e); e = proxima(e); }
  assert.equal(vistos.size, ORDEM.length);
  assert.equal(e, 'auto');
  const mem = new Map<string, string>();
  const guardado = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  assert.equal(escolhaSalva(guardado), 'auto');
  salvarEscolha('ultra', guardado);
  assert.equal(escolhaSalva(guardado), 'ultra');
  mem.set('praca-viva:grafico', 'lixo');
  assert.equal(escolhaSalva(guardado), 'auto');
  assert.equal(nivelDoDegrau(0), 'maximo');
  assert.equal(nivelDoDegrau(9), 'baixo');
});
