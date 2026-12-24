'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { comNovaTentativa, lerTodasAsPaginas, encontrarDuplicados, processarEmLotes } = require('./padroes');

const semPausa = async () => {};
const erro = (status) => Object.assign(new Error('falha ' + status), { status });

test('tenta de novo em 429 e conclui', async () => {
  let n = 0;
  const r = await comNovaTentativa(async () => { n += 1; if (n < 3) throw erro(429); return 'ok'; }, { pausa: semPausa });
  assert.strictEqual(r, 'ok');
  assert.strictEqual(n, 3);
});

test('não insiste em erro de validação', async () => {
  let n = 0;
  await assert.rejects(comNovaTentativa(async () => { n += 1; throw erro(400); }, { pausa: semPausa }));
  assert.strictEqual(n, 1);
});

test('percorre todas as páginas', async () => {
  const paginas = { inicio: { resultados: [1, 2], proximo: 'b' }, b: { resultados: [3] } };
  assert.deepStrictEqual(await lerTodasAsPaginas(async (c) => paginas[c || 'inicio']), [1, 2, 3]);
});

test('duplicado mantém o registro mais antigo', () => {
  const r = encontrarDuplicados([
    { id: 2, email: 'Ana@exemplo.com ', criadoEm: '2026-02-01' },
    { id: 1, email: 'ana@exemplo.com', criadoEm: '2026-01-01' },
    { id: 3, email: '', criadoEm: '2026-01-01' },
  ]);
  assert.deepStrictEqual(r, [{ principal: 1, repetidos: [2] }]);
});

test('lote com falha vai para a fila e os outros seguem', async () => {
  const r = await processarEmLotes([1, 2, 3, 4], async (l) => { if (l.includes(1)) throw erro(400); }, { tamanho: 2, pausa: semPausa });
  assert.strictEqual(r.enviados, 2);
  assert.deepStrictEqual(r.falhas.map((f) => f.item), [1, 2]);
});
