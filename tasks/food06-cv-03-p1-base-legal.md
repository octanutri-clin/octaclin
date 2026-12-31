# CV-03 P1: base legal da guarda do prontuário (R4)

Decisão do proprietário de 2026-12-17: o rótulo segue a política de retenção v1, isto é, Resolução CFN nº 594/2017 e
Lei nº 13.787/2018. Antes, o sistema citava o CFM. Risco: **R4**, porque altera dado persistente da ficha.

## Mudança

- Ficha que fica em guarda grava `legal_basis = 'cfn_594_2017_lei_13787_2018'`.
- As quatro políticas de 20 anos da lista de retenção operacional citam a resolução e a lei.
- A migration `1720000001094-BaseLegalGuardaProntuario` troca o rótulo antigo nas fichas já gravadas, em todas as
  clínicas, e atualiza o comentário da coluna. Prazo, estado e datas não mudam.

O rótulo é informativo: nenhum código decide por ele, e nenhuma tela o mostra.

## Ordem e rollback

- O código anterior ainda grava o rótulo antigo. Em staging, a 1094 entrou depois do deploy. Em produção, ela entra junto com as
  outras, com o sistema parado, e a correção é repetida depois que a versão antiga sai do ar
  (`RUNBOOK_PRODUCAO.md`, "Producao parada antes da 1093: sequencia unica").
- A role precisa enxergar todas as clínicas (`BYPASSRLS`). Sem isso, a migration falha e nada muda.
- Conferência, com a role owner (o resultado esperado é zero):

  ```sql
  begin; set local row_security = off;
  select count(*) from pacientes where legal_basis = 'cfm_guarda_prontuario'; commit;
  ```

- Rollback: o `down` devolve o rótulo antigo a todas as fichas em guarda. Nada se perde.

## Fora do escopo

A mesma lista operacional ainda traz auditoria com 10 anos; a política v1 diz 5 (item P4). A fila de eventos é a D9.

UX: N/A para nutricionista e paciente, sem mudança de tela.
