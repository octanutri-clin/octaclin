# CV-02b lote 3: módulos da equipe respeitam o ciclo de vida da ficha (R4)

Continuação da CV-02b ([`food06-cv-02b-ciclo-vida-modulos.md`](food06-cv-02b-ciclo-vida-modulos.md)). A regra é a
mesma dos lotes 1 e 2 (decisão do proprietário de 2026-12-10):

- Em `DELETION_PENDING`, toda escrita é bloqueada com 409; leitura e listagem continuam.
- `DELETED` bloqueia tudo, com o mesmo 404 de ficha inexistente.

Risco: R4 (PHI/PII, tenancy, carteira). Sem migration. Workers continuam na CV-04. Mobile segue NO-GO.

## Decisões do proprietário (2026-12-17)

| Pergunta | Decisão |
| --- | --- |
| Retirar compartilhamento de receita já enviado em `DELETION_PENDING` | **Permitido.** Retirar só reduz o tratamento, como revogar o consentimento fotográfico (decisão de 2026-12-11). Compartilhar receita nova dá 409; em `DELETED`, tudo dá 404 |
| Rotas do portal do paciente sobre receitas (ver as compartilhadas, consentimento de avisos, push) | **Lote 4**, junto com o resto do portal legado. O lote 3 fica só no lado da equipe |
| Notificação interna de paciente com ficha `DELETED` | **Ocultar o paciente:** a notificação continua na lista, mas sem nome e sem `pacienteId` (o link daria 404). O texto da notificação não muda |

## Escopo (lado da equipe)

| Área | Serviço | Leitura | Escrita |
| --- | --- | --- | --- |
| Compartilhamento de receitas | `servico-compartilhamento-receitas.ts` | `obterConsentimentoParaEnvio`, `listarEnviosProfissional` | `compartilhar` (409 em `DELETION_PENDING`); `retirar` (permitido em `DELETION_PENDING`, 404 em `DELETED`) |
| Notificações internas | `servico-notificacoes.ts` | `listar`: paciente `DELETED` sem nome e sem `pacienteId` | marcar como lidas não é escrita na ficha |
| Dashboard clínico | `servico-dashboard-clinico.ts` | ficha `DELETED` fora dos indicadores e listas | só leitura |
| Comunicações manuais | `servico-comunicacoes.ts` | a mapear | a mapear |

## Estado

Em andamento. Fato observado em `origin/main` (`63323df3`): `compartilhar`, `obterConsentimentoParaEnvio`,
`listarEnviosProfissional` e `retirar` filtram só `arquivadoEm` (ou nada), sem o ciclo de vida da ficha.
