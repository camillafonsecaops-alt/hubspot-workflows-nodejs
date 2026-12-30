# Workflows de HubSpot que não falham em silêncio

> Exemplos escritos para portfólio, com dados fictícios e sem chamadas a contas reais. Código escrito com apoio de IA.

## Em um minuto

O pior erro de automação é o que ninguém vê: o fluxo mostra "concluído" e parte da base ficou para trás. Estes padrões tratam os quatro casos em que isso mais acontece.

| Situação | O que costuma acontecer | O que este código faz |
|---|---|---|
| Um contato inválido em um lote de 100 | O lote inteiro é recusado | Divide o lote e isola o registro: **99 entram, 1 vai para a fila, em até 15 chamadas** |
| A API pede para esperar | O código insiste e piora | Espera o tempo pedido. Se não couber na ação, devolve o erro |
| Mais de uma página de resultado | Só a primeira é processada | Lê até o fim |
| Mesma pessoa com dois e-mails | Passa como dois contatos | Compara telefone e nome com domínio da empresa |

```mermaid
flowchart LR
  A[Ler todas as páginas] --> B[Achar duplicados]
  B -- sem conflito --> C[Enviar em lotes]
  B -- conflito --> P[Pessoa decide]
  C -- limite ou queda --> D[Esperar e tentar de novo] --> C
  C -- registro inválido --> E[Dividir o lote] --> C
  E -- sobrou um --> F[Fila de tratativa com motivo]
```

## Decisões técnicas

- **Duplicado por e-mail não é o problema.** O HubSpot já impede dois contatos com o mesmo e-mail. O que escapa é a pessoa que entrou com o pessoal e com o corporativo. Nome igual em provedor aberto, como Gmail, não conta: seria juntar pessoas diferentes.
- **Quem sobrevive é quem tem mais negócios.** Manter o mais antigo parece natural, mas pode descartar o registro que o time usa.
- **Mescla é sugestão.** Não dá para desfazer no HubSpot. Dono ou nome diferente vai para uma pessoa.
- **Erro de permissão não divide o lote.** Falharia igual em cada metade e só gastaria chamadas.

## Nativo, código ou serviço externo

| Escolha | Quando uso | Quem mantém |
|---|---|---|
| Recurso nativo | A regra cabe em condição e ação | Qualquer admin |
| Código personalizado | Cálculo, comparação entre registros ou tratamento de erro | Admin com base técnica |
| n8n ou similar | Vários sistemas, espera longa ou volume alto | Time de automação |

A pergunta que decide costuma ser a última coluna: quem conserta isso quando eu não estiver?

## No HubSpot

[`hubspot/avisar-duplicado.js`](hubspot/avisar-duplicado.js) roda na criação do contato, procura o mesmo telefone e marca o registro para revisão. Usa um token só de leitura, porque a ação não precisa de mais do que isso.

## Antes de ligar em produção

1. Testar com cinco registros escolhidos: normal, vazio, duplicado, muito longo e com acento.
2. Ligar para uma lista pequena e comparar o total que entrou com o total que deveria.
3. Criar o alerta de falha antes do fluxo, não depois.
4. Escrever quem é o dono e como desligar.

## Executar

```bash
npm test   # 9 testes, sem acesso à internet
```

Node.js 20 ou mais novo, sem dependências.

## Limites

- Telefone igual pode ser o número geral de uma empresa. Por isso nome diferente vai para uma pessoa decidir.
- O mesmo celular com e sem o nono dígito não é reconhecido como igual.
- Se a API cair depois de gravar parte do lote, a nova tentativa pode repetir registros. Para criar contatos, use a operação de criar ou atualizar por e-mail.

## Situação

Os padrões e a ação foram testados com respostas simuladas da API. Nenhum deles rodou em portal real neste repositório.

Referências: [tratamento de erros da API](https://developers.hubspot.com/docs/api-reference/latest/error-handling) e [código personalizado em workflows](https://developers.hubspot.com/docs/api-reference/latest/automation/workflow-actions/custom-code-actions).
