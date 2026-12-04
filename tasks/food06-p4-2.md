# FOOD06 P4-2 — conferência das restrições ao publicar o plano

## Objetivo e decisões do proprietário (2026-12-04)

O sistema ainda não compara alimentos com restrições: não existe ligação entre o texto da restrição ("Amendoim") e o catálogo,
nem regra clínica validada (ATV-1). Por isso a P4-2 não verifica alimentos; ela exige uma **conferência humana** registrada.

Decisões, tomadas depois da UX A (`docs/agents/ux/reports/FOOD06-P4-2-A-2026-12-04/`):

1. **Onde:** na **publicação** do plano, que cobre o editor livre e o simulador. Uma marcação por versão publicada.
2. **Sem a concessão** `restricoes.confirmar` (escopo autoria, Q6): se o paciente tem restrição clínica de outro autor, a
   publicação fica **bloqueada**, com aviso genérico ("peça a quem tem a permissão clínica"), sem conteúdo.
3. **Extras incluídos:** escolhas como linha informativa na conferência; ingredientes da receita na prévia do simulador.

## Fatias

| Fatia | Escopo | Risco | Estado |
| --- | --- | --- | --- |
| **P4-2a** backend | Leitura da conferência (rota sob a flag) e exigência na publicação | R4 | Esta PR |
| **P4-2b** web | BFF da conferência, diálogo de publicação com a lista, marcação, destaque do que mudou, falha com "Tentar de novo", escolhas | R4 | Depois da P4-2a |
| **P4-2c** web | Ingredientes da receita como texto na prévia de "inserir receita" | R3 | Depois |

**Ordem de ativação:** a web da P4-2b precisa estar no ambiente **antes** de ligar a flag `restricoes.clinicas`. Com a flag ligada
e a web antiga, publicar o plano de um paciente com restrição clínica confirmada responde 409 (a web antiga não envia a impressão).
A flag continua desligada; a ativação segue bloqueada por ATV-1..9.

## P4-2a — contrato

- `POST pacientes/:pacienteId/restricoes/conferencia-publicacao`, corpo `{}`. Guardas JWT, papel `Professional`, permissões
  `pacientes.ler` e `planos_alimentares.gerenciar`, flag `restricoes.clinicas`. No serviço, na transação do tenant: read committed,
  carteira provada por `autorizarPendenciaRestricao` (só `profissional`), concessão sob lock, leitura verificada contra o histórico
  (`lerRestricoesVerificadas`, extraída da listagem sem mudar o comportamento dela), uma auditoria `restricoes.conferencia_consultar`
  sem conteúdo. Resposta `private, no-store`:
  `{ escopo, exigeConferencia, registrosNaoVisiveis, clinicas[], escolhas[], paraConferir, impressao }`. Cada item:
  `{ id, estado, alvoDeclarado?, subtipoClinico?, gravidade?, classificacaoPeloPaciente? }`; sem observação, autor, revisão ou origem.
- O que exige conferência: restrição **clínica confirmada**, ativa ou em reavaliação. Escolhas confirmadas são informação.
  Pendentes só contam (`paraConferir`, só as visíveis). Rejeitadas, inativas e preferências ficam fora.
- **Impressão:** sha256 de `[id, revisao, estado, confirmacao, natureza]` das clínicas e escolhas que contam, **inclusive as que o
  usuário não vê**, ordenado por id, com a versão `food06-conferencia-publicacao-v1`. Não depende da ordem, da observação nem de
  pendências novas.
- **Publicação** (`POST .../publicacao`, DTO `PublicacaoPlanoDto` = pré-condição + `restricoesConferidas?`, 64 hexadecimais
  minúsculos; `null` recusado; revisar e demais transições não aceitam o campo). A flag é lida antes da transação. Ligada: depois da
  carteira, dos locks do plano e do rascunho, da revisão e do conteúdo, a mesma leitura roda na transação da publicação e:
  registros não visíveis → 409 "Há restrições registradas que você não vê. Peça a quem tem a permissão clínica para conferir e
  publicar."; exige conferência (ou impressão enviada) e a impressão difere → 409 "As restrições do paciente mudaram ou não foram
  conferidas. Confira a lista atual antes de publicar." A recusa não altera nada. A auditoria ganha só
  `conferenciaRestricoesAplicada: true` (nem o resultado, que revelaria se o paciente tem restrição clínica, nem a impressão).
- Desligada: publicação idêntica à anterior, sem ler restrições.
- `ConferenciaRestricoesPublicacao` é obrigatória na injeção do `ServicoPlanosAlimentares` (sem `@Optional`): no módulo, a ausência
  do provedor falha no bootstrap. Só construções manuais de teste ficam sem ela.

## Provas (P4-2a)

TDD: RED da conferência (módulo ausente) e da publicação (construtor sem o oitavo parâmetro) antes do GREEN. O teste HTTP da rota
foi escrito logo depois do controlador, não antes; ele cobre guardas reais, flag, papéis, permissão, corpo, projeção e erros sem eco.

| Gate | Resultado |
| --- | --- |
| Testes novos (conferência 20, publicação 4, HTTP 6, DTO/injeção 4) | PASS |
| Suíte backend completa (`jest`) | PASS: 470 suítes, 5.594 testes; 18 suítes/372 testes SKIPPED (integração sem banco) |
| `tsc --noEmit`, `build` | PASS |
| `test:redacao-auditoria`, `audit:redacao-auditoria` | PASS, depois de trocar o resultado na auditoria por booleano de presença e registrar a chave com justificativa |
| `test:guardas-controladores`, `audit:migracoes-fora-de-banda` | PASS |
| Lint backend | NA: o backend não tem configuração de ESLint |
| PostgreSQL/RLS (testcontainers) | SKIPPED: sem daemon Docker nesta sessão. Sem DDL; a leitura usa as tabelas e a RLS existentes |
| Web, Playwright, `test:authz` web | NA nesta fatia |

## Rollback

Sem migration nem dado novo. Reverter o commit volta a publicação ao comportamento anterior; com a flag desligada nada muda.
