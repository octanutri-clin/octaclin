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

## Seguimento: helper compartilhado (2026-12-07)

Depois da #651 e da #652, as três rotas de planos do portal passaram a usar `lib/server/respostas-portal-bff.ts`:

- `erros-portal-planos.ts` mantém só os textos próprios dos planos e da troca (aprovados na etapa A de 2026-12-06) e expõe
  `encaminharPortalPlanos`;
- cabeçalhos (`private, no-store`, `Vary: Cookie`) e o sucesso (204/205/304 sem corpo) vêm do helper;
- qualquer falha que não seja sessão ausente vira 502 com a mensagem própria, em vez de exceção devolvida pelo Next como 500 sem
  `no-store` (P3 informativo da revisão R4 da #651).

Os textos não mudam. Rollback: reverter o commit.

### Troca com resultado incerto (2026-12-07)

Decisão do proprietário sobre o P2 da revisão R4: 5xx e falha de conexão na troca passam a dizer que o resultado não foi
confirmado (`MENSAGEM_TROCA_RESULTADO_INCERTO`); falha de rede no aparelho tem variante na própria tela, que antes mostrava o
texto técnico do navegador. As recusas 4xx continuam dizendo que nada foi registrado. Etapa A UX paciente em
`docs/agents/ux/reports/FOOD06-PORTAL-TROCA-INCERTA-A-2026-12-07/`.
