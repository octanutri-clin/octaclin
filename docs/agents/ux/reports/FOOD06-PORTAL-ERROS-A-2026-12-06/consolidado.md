# Consolidado — FOOD06 portal: mensagens de erro do plano alimentar (etapa A)

## Contexto e execução

- **Escopo:** correção de segurança do BFF do portal (resíduo da L2 da reauditoria FOOD06 de 2026-12-06), já autorizada pelo
  proprietário. Branch `claude/food06-portal-planos-sem-eco` a partir da `main` 105ed0a9.
- **Modalidade:** subagente do runtime com o papel `.codex/agents/octaclin-paciente-ux.toml` (sha256 `a40b1ded…ff7d7`, commit
  21512ef0) fornecido como prompt; uma instância nova, sem histórico da conversa; 0 chamadas de ferramenta. Mesmo modelo do
  coordenador: **não independente**.
- **Entrada:** `brief.md` (sha256 `6e51888b06bb0394058959f79edc8760f927f1d2328f78e6a58d96746b3c7b05`). Só plano, sem tela.
- **Nutricionista: N/A.** A mudança está só nas rotas do portal do paciente e na tela de trocas do portal; nenhuma tela, texto,
  fluxo ou dado do console profissional muda.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica. Etapas B e C visuais não executadas; a
  regressão Playwright do portal roda com o BFF simulado no navegador.

## Consolidação

| ID | Problema | Prioridade | Estado | Motivo |
| --- | --- | --- | --- | --- |
| PUX-01 | Não dizia que a troca não foi registrada | P2 | APROVAR (aplicado) | Todas as mensagens de falha da troca começam por "Sua troca não foi registrada." ou dizem isso; teste do BFF confere |
| PUX-02 | 403 pessoal e "recarregue" sem efeito para conta sem vínculo | P2 | APROVAR em parte (aplicado) | Texto neutro, centrado na opção. Conta sem vínculo não chega à tela de trocas (a lista exige paciente vinculado), então "recarregue" fica para o caso real: opção recolhida |
| PUX-03 | 404 parecia mudar a prescrição | P2 | APROVAR (aplicado) | "Esta opção não está mais disponível no seu plano."; teste confere que nenhuma mensagem da troca fala em "alimento" |
| PUX-04 | Botão "Atualizar plano" no aviso | P3 | BACKLOG | Mudança de interface fora do escopo desta correção |
| PUX-05 | Anúncio do aviso | P2 | JÁ COBERTO | `components/ui/feedback.tsx`: `Aviso` com `role="status"`, `aria-live="polite"` e botão "Fechar aviso" |
| PUX-06 | 401 prometendo registro depois do login | P3 | APROVAR (aplicado) | "Sua sessão terminou e a troca não foi registrada. Entre novamente e escolha a troca outra vez." |
| PUX-07 | Significado do 409 | P3 | JÁ COBERTO | O serviço da troca só lança 400, 403 e 404; 409 cai na mensagem genérica, que não afirma que algo foi registrado |
| PUX-08 | 400 por id malformado | P3 | REJEITAR | A tela não envia id malformado; recarregar resolve |

APROVAR é recomendação. Os ajustes aplicados são detalhes de texto dentro do escopo já autorizado, reversíveis.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `6e51888b06bb0394058959f79edc8760f927f1d2328f78e6a58d96746b3c7b05` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Execução | 2026-12-06, uma instância, 0 ferramentas, saída condensada em `paciente.md` |
| Nutricionista | N/A justificado acima |
