'use strict';
// Ação de código personalizado (workflow de contato): procura outro contato com o mesmo telefone e avisa.
// Não mescla. A mescla no HubSpot não pode ser desfeita, então a decisão fica com uma pessoa.
// Entrada: phone. Segredo: TOKEN, de um aplicativo privado só com leitura de contatos.

// Só DDD e número: é assim que o HubSpot padroniza o telefone para busca.
const local = (v) => String(v || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');

async function executar(event, { buscar = fetch, env = process.env } = {}) {
  const telefone = local(event.inputFields.phone);
  if (telefone.length < 10) return { possivel_duplicado: false, ids_parecidos: '' };
  const resposta = await buscar('https://api.hubapi.com/crm/v3/objects/contacts/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.TOKEN}` },
    // hs_searchable_calculated_phone_number guarda o telefone já normalizado pelo HubSpot.
    body: JSON.stringify({
      filterGroups: [{ filters: [{ propertyName: 'hs_searchable_calculated_phone_number', operator: 'CONTAINS_TOKEN', value: `*${telefone}` }] }],
      properties: ['firstname', 'lastname', 'phone'], limit: 10,
    }),
  });
  // Erro lançado aqui faz o workflow registrar a falha e, se for limite de requisições, tentar de novo.
  if (!resposta.ok) throw Object.assign(new Error(`HubSpot respondeu ${resposta.status}`), { status: resposta.status });
  // A busca pode trazer números parecidos, então o telefone é comparado de novo aqui.
  const outros = (await resposta.json()).results
    .filter((r) => String(r.id) !== String(event.object.objectId) && local(r.properties.phone) === telefone)
    .map((r) => r.id);
  return { possivel_duplicado: outros.length > 0, ids_parecidos: outros.join(';') };
}

exports.main = async (event, callback) => callback({ outputFields: await executar(event) });
exports.executar = executar;
