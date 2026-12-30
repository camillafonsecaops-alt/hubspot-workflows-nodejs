'use strict';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Só vale tentar de novo quando o erro é passageiro: limite de requisições ou falha do servidor.
const passageiro = (e) => e.status === 429 || (e.status >= 500 && e.status < 600);

// Se a API disser quanto esperar (cabeçalho Retry-After), vale o que ela disse. Senão, a espera dobra a cada tentativa.
async function comNovaTentativa(fn, { tentativas = 3, esperaMs = 500, esperaMaximaMs = 10000, pausa = esperar } = {}) {
  for (let i = 1; ; i += 1) {
    try {
      return await fn();
    } catch (erro) {
      const espera = erro.esperarMs ?? esperaMs * 2 ** (i - 1);
      // Espera longa demais não cabe em uma ação de workflow: devolve o erro para quem chamou decidir.
      if (i >= tentativas || !passageiro(erro) || espera > esperaMaximaMs) throw erro;
      await pausa(espera);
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

const soNumeros = (v) => String(v || '').replace(/\D/g, '');
const semAcento = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const PROVEDORES = new Set(['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com']);

// O HubSpot já impede dois contatos com o mesmo e-mail. O que escapa é a mesma pessoa com e-mails diferentes.
function chavesDoContato(c) {
  const chaves = [];
  const telefone = soNumeros(c.telefone).replace(/^55(?=\d{10,11}$)/, '');
  if (telefone.length >= 10) chaves.push(`tel:${telefone}`);
  const dominio = semAcento(c.email).split('@')[1];
  const nome = semAcento(c.nome);
  if (nome.includes(' ') && dominio && !PROVEDORES.has(dominio)) chaves.push(`nome:${nome}@${dominio}`);
  return chaves;
}

// Une quem tem qualquer chave em comum, inclusive em cadeia: A e B pelo telefone, B e C pelo nome.
function encontrarDuplicados(contatos) {
  const pai = new Map(contatos.map((c) => [c.id, c.id]));
  const raiz = (id) => { let r = id; while (pai.get(r) !== r) r = pai.get(r); return r; };
  const dono = new Map();
  for (const c of contatos) {
    for (const chave of chavesDoContato(c)) {
      if (dono.has(chave)) pai.set(raiz(c.id), raiz(dono.get(chave)));
      else dono.set(chave, c.id);
    }
  }
  const grupos = new Map();
  for (const c of contatos) grupos.set(raiz(c.id), [...(grupos.get(raiz(c.id)) || []), c]);
  return [...grupos.values()].filter((g) => g.length > 1).map(planejarMescla);
}

// Quem sobrevive: mais negócios associados e, no empate, o mais antigo. Mescla não tem volta, então conflito vai para uma pessoa.
function planejarMescla(grupo) {
  const [principal, ...outros] = [...grupo].sort((a, b) => (b.negocios || 0) - (a.negocios || 0) || new Date(a.criadoEm) - new Date(b.criadoEm));
  const completar = {};
  const conflitos = [];
  for (const campo of ['nome', 'telefone', 'cargo', 'dono']) {
    const normal = campo === 'telefone' ? (v) => soNumeros(v).slice(-10) : semAcento;
    const valores = outros.map((o) => o[campo]).filter(Boolean);
    if (!principal[campo] && valores.length) completar[campo] = valores[0];
    else if (principal[campo] && valores.some((v) => normal(v) !== normal(principal[campo]))) conflitos.push(campo);
  }
  return { principal: principal.id, repetidos: outros.map((o) => o.id), completar, conflitos, revisar: conflitos.length > 0 };
}

// Lote com erro definitivo é dividido ao meio até sobrar só o registro com problema. Os outros seguem.
async function processarEmLotes(itens, enviarLote, { tamanho = 100, pausa } = {}) {
  const falhas = [];
  let enviados = 0;
  let chamadas = 0;
  async function enviar(lote) {
    try {
      await comNovaTentativa(() => { chamadas += 1; return enviarLote(lote); }, { pausa });
      enviados += lote.length;
    } catch (erro) {
      if (passageiro(erro) || erro.status === 401 || erro.status === 403 || lote.length === 1) {
        falhas.push(...lote.map((item) => ({ item, motivo: erro.message, status: erro.status })));
        return;
      }
      const meio = Math.ceil(lote.length / 2);
      await enviar(lote.slice(0, meio));
      await enviar(lote.slice(meio));
    }
  }
  for (let i = 0; i < itens.length; i += tamanho) await enviar(itens.slice(i, i + tamanho));
  return { enviados, falhas, chamadas };
}

module.exports = { comNovaTentativa, lerTodasAsPaginas, chavesDoContato, encontrarDuplicados, processarEmLotes };
