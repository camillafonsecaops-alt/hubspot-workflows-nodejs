# Padrões de código para workflows de CRM em Node.js

> Exemplos genéricos, escritos para portfólio, com dados fictícios e sem chamadas a contas reais. Código de demonstração escrito com apoio de IA.

Automação de CRM falha em silêncio: limite de requisições, página esquecida, registro duplicado, lote inteiro perdido por um erro. Estes quatro padrões tratam isso.

| Padrão | Risco que evita |
|---|---|
| Nova tentativa com espera crescente | Perder registro por limite da API ou instabilidade |
| Leitura de todas as páginas | Processar só a primeira parte da base |
| Deduplicação por e-mail | Contar e abordar a mesma pessoa duas vezes |
| Lotes com fila de falhas | Um erro derrubar o processamento inteiro |

```mermaid
flowchart LR
  A[Buscar páginas] --> B[Tratar e deduplicar]
  B --> C[Enviar em lotes]
  C -- erro passageiro --> D[Esperar e tentar de novo]
  D --> C
  C -- erro definitivo --> E[Fila de tratativa]
  C -- sucesso --> F[Registro atualizado]
```

## Critério: nativo, código ou serviço externo

1. **Nativo do CRM** quando a regra cabe em condição e ação.
2. **Código customizado** quando há cálculo, comparação entre objetos ou tratamento de erro.
3. **Orquestrador externo (n8n ou similar)** quando há vários sistemas, espera longa ou volume alto.

## Executar

```bash
node --test padroes.test.js
```

## Segurança

Nenhum token no código. Em produção, a credencial fica no cofre de segredos da plataforma, com o menor escopo possível.
