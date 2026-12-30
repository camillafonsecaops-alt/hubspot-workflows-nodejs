'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { comNovaTentativa, lerTodasAsPaginas, encontrarDuplicados, processarEmLotes } = require('./padroes');
const acao = require('./hubspot/avisar-duplicado');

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

test('respeita o tempo pedido pela API e desiste quando ele não cabe na ação', async () => {
  const esperas = [];
  let n = 0;
  await comNovaTentativa(async () => { n += 1; if (n === 1) throw Object.assign(erro(429), { esperarMs: 3000 }); }, { pausa: async (ms) => esperas.push(ms) });
  assert.deepStrictEqual(esperas, [3000]);
  await assert.rejects(comNovaTentativa(async () => { throw Object.assign(erro(429), { esperarMs: 3600000 }); }, { pausa: async () => assert.fail('não deveria esperar') }));
});

test('acha a mesma pessoa com e-mails diferentes, inclusive em cadeia', () => {
  const r = encontrarDuplicados([
    { id: 1, nome: 'Ana Lima', email: 'ana@gmail.com', telefone: '+55 (21) 90000-0001', criadoEm: '2026-01-01', negocios: 0 },
    { id: 2, nome: 'Ana Lima', email: 'ana.lima@exemplo.com', telefone: '21900000001', criadoEm: '2026-02-01', negocios: 3, cargo: 'Gerente' },
    { id: 3, nome: 'ANA  LIMA', email: 'alima@exemplo.com', telefone: '', criadoEm: '2026-03-01', negocios: 0 },
    { id: 4, nome: 'Ana Lima', email: 'outra@gmail.com', telefone: '', criadoEm: '2026-03-01', negocios: 0 },
  ]);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].principal, 2);
  assert.deepStrictEqual(r[0].repetidos, [1, 3]);
  assert.strictEqual(r[0].revisar, false);
});

test('conflito entre registros vai para uma pessoa, campo vazio é completado', () => {
  const [m] = encontrarDuplicados([
    { id: 1, nome: 'Bia Reis', telefone: '1130000000', email: 'a@gmail.com', criadoEm: '2026-01-01', dono: 'X' },
    { id: 2, nome: 'Bia Reis', telefone: '1130000000', email: 'b@gmail.com', criadoEm: '2026-02-01', dono: 'Y', cargo: 'Sócia' },
  ]);
  assert.deepStrictEqual([m.conflitos, m.completar, m.revisar], [['dono'], { cargo: 'Sócia' }, true]);
});

test('um registro ruim não derruba os outros 99', async () => {
  const itens = Array.from({ length: 100 }, (_, i) => i);
  const r = await processarEmLotes(itens, async (l) => { if (l.includes(37)) throw erro(400); }, { pausa: semPausa });
  assert.strictEqual(r.enviados, 99);
  assert.deepStrictEqual(r.falhas.map((f) => f.item), [37]);
  assert.ok(r.chamadas <= 15, `usou ${r.chamadas} chamadas`);
});

test('chave sem permissão não é dividida: falharia sempre', async () => {
  const r = await processarEmLotes([1, 2, 3, 4], async () => { throw erro(401); }, { pausa: semPausa });
  assert.strictEqual(r.chamadas, 1);
  assert.strictEqual(r.falhas.length, 4);
});

test('ação do HubSpot: sugere, nunca mescla sozinha', async () => {
  const resposta = { results: [{ id: '9', properties: { firstname: 'Ana', lastname: 'Lima', phone: '21900000001' } }, { id: '7', properties: {} }, { id: '5', properties: { phone: '21900000002' } }] };
  const buscar = async (url, op) => { assert.doesNotMatch(url, /merge/); assert.match(op.body, /21900000001/); return { ok: true, json: async () => resposta }; };
  const evento = { object: { objectId: 7 }, inputFields: { phone: '+55 21 90000-0001' } };
  assert.deepStrictEqual(await acao.executar(evento, { buscar, env: { TOKEN: 'x' } }), { possivel_duplicado: true, ids_parecidos: '9' });
  const limite = async () => ({ ok: false, status: 429 });
  await assert.rejects(acao.executar(evento, { buscar: limite, env: { TOKEN: 'x' } }), /429/);
});
