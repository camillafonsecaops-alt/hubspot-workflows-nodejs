'use strict';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Só vale tentar de novo quando o erro é passageiro: limite de requisições ou falha do servidor.
const passageiro = (e) => e.status === 429 || (e.status >= 500 && e.status < 600);

async function comNovaTentativa(fn, { tentativas = 3, esperaMs = 500, pausa = esperar } = {}) {
  for (let i = 1; ; i += 1) {
    try {
      return await fn();
    } catch (erro) {
      if (i >= tentativas || !passageiro(erro)) throw erro;
      await pausa(esperaMs * 2 ** (i - 1));
    }
  }
}

async function lerTodasAsPaginas(buscarPagina) {
  const itens = [];
  let cursor;
  do {
    const pagina = await comNovaTentativa(() => buscarPagina(cursor));
    itens.push(...pagina.resultados);
    cursor = pagina.proximo;
  } while (cursor);
  return itens;
}

const chaveEmail = (c) => String(c.email || '').trim().toLowerCase();

// Agrupa duplicados por e-mail e mantém o registro mais antigo como principal.
function encontrarDuplicados(contatos) {
  const grupos = new Map();
  for (const c of contatos) {
    const chave = chaveEmail(c);
    if (!chave) continue;
    grupos.set(chave, [...(grupos.get(chave) || []), c]);
  }
  return [...grupos.values()]
    .filter((g) => g.length > 1)
    .map((g) => {
      const [principal, ...repetidos] = [...g].sort((a, b) => new Date(a.criadoEm) - new Date(b.criadoEm));
      return { principal: principal.id, repetidos: repetidos.map((r) => r.id) };
    });
}

// Processa em lotes; o que falha vai para uma fila de tratativa, sem derrubar o restante.
async function processarEmLotes(itens, enviarLote, { tamanho = 100, pausa } = {}) {
  const falhas = [];
  let enviados = 0;
  for (let i = 0; i < itens.length; i += tamanho) {
    const lote = itens.slice(i, i + tamanho);
    try {
      await comNovaTentativa(() => enviarLote(lote), { pausa });
      enviados += lote.length;
    } catch (erro) {
      falhas.push(...lote.map((item) => ({ item, motivo: erro.message, status: erro.status })));
    }
  }
  return { enviados, falhas };
}

module.exports = { comNovaTentativa, lerTodasAsPaginas, encontrarDuplicados, processarEmLotes };
