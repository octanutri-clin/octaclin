# FOOD06 — portal de planos sem eco do backend (2026-12-06)

Resíduo da L2 da reauditoria de 2026-12-06 (P2 da revisão R4 da PR #650). Risco R4 (resposta HTTP ao paciente). Só web.

## Problema

Três rotas do portal do paciente repassavam o corpo de erro do backend com `resposta.text()`:

- `app/api/portal/paciente/planos-alimentares/route.ts` (listar);
- `app/api/portal/paciente/planos-alimentares/[planoId]/route.ts` (abrir);
- `app/api/portal/paciente/plano-alimentar/itens/[itemId]/escolha/route.ts` (registrar troca). Esta também não enviava
  `no-store` e lia o corpo sem limite.

Na troca, a tela mostra ao paciente o texto recebido. Hoje isso inclui textos do backend sem acento e, em falha de validação ou
de servidor, textos em inglês ("Internal server error").

## Mudança

- `lib/server/erros-portal-planos.ts`: mensagens próprias por status e cabeçalhos `private, no-store` e `Vary: Cookie`.
  Em erro, o corpo do backend é descartado sem ser lido.
- Listar e abrir: erro vira `{ mensagem }` fixa. A tela já usava textos próprios e não muda.
- Troca: erro vira a mensagem da troca por status, revisada na UX A paciente
  ([consolidado](../docs/agents/ux/reports/FOOD06-PORTAL-ERROS-A-2026-12-06/consolidado.md)). Toda mensagem diz que a troca não
  foi registrada. Corpo do pedido limitado a 2 KiB; `no-store` em todas as respostas.
- `components/portal/trocas-liberadas-item.tsx`: texto de reserva com acentos e no mesmo padrão.
- Corpo vazio do pedido de troca passa a ir ao backend como `{}` em vez de vazio. O cliente sempre envia JSON.

## Rollback

Reverter os commits. Não há migration, flag nem dado persistido.
