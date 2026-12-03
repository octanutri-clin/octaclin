# FOOD06 P3-5 — solicitações do paciente no prontuário (web, R4)

- **Origem:** plano da P3 aprovado em 2026-11-17 (`tasks/food06-p3-plano.md`, fatia P3-5) e NUX-03/04/09 da etapa A. Junto, o
  rótulo "Sem alteração" da reconfirmação passa a "Lista atual correta" (aprovado pelo proprietário em 2026-12-03, após a #626).
- **Escopo:** só web (BFF + tela). Backend sem mudança (rotas `solicitacoes/listar`, `iniciar-analise` e `decidir` já existiam).
  Sem migration. Flag `OCTACLIN_WEB_RESTRICOES_CLINICAS` desligada por padrão; ativação segue bloqueada por ATV-1..9. Mobile segue NO-GO.

## O que entrou

- **BFF** (`lib/server/restricoes-prontuario-bff.ts`, três rotas em `app/api/pacientes/[id]/restricoes/solicitacoes/`)
  - `listar`: `pacientes.ler`, corpo exatamente `{}`, limite de resposta 4 MiB (até 100 pedidos de até 16 KiB cada, com resposta).
  - `iniciar-analise` e `decidir`: `pacientes.gerenciar`; corpo montado por allowlist de chaves exatas; `estadoFinal` derivado das
    respostas por item, nunca escolhido livremente; a resposta do backend é conferida contra o estado esperado.
  - Papel, concessão clínica, carteira e vínculo continuam decididos pelo backend; erros com texto fixo; `private, no-store`.
- **Projeção** (`lib/restricoes-solicitacoes.ts`): falha fechada na lista inteira; campos de decisão ausentes enquanto aberto;
  desfecho tem de bater com o estado e cobrir todos os itens; `alterados` exigem as chaves exatas, mas só `item` é copiado.
- **Tela** (`components/pacientes/solicitacoes-restricoes.tsx`), só para Professional com a lista completa:
  - Esperando resposta primeiro (mais antigas antes), respondidas e canceladas recolhidas (NUX-09).
  - "Iniciar análise" com aviso de que o paciente passa a ver o pedido em análise.
  - "Registrar resposta": resultado por item ("Alterei a restrição" / "Não alterei"), resposta ao paciente separada da anotação
    para a equipe, prévia com o mesmo título do portal (NUX-03), situação atual da restrição e ajuda de coerência (UX B).
  - "Alterei" desabilitado com o motivo quando a restrição sumiu, é pedido de inclusão ou não foi alterada depois do pedido.
  - "Ir para a restrição" no cartão e no diálogo; rascunho só em memória, mantido ao voltar (NUX-02).
  - 409 e resultado incerto recarregam a lista; repetir é seguro (CAS pela revisão).
- **Reconfirmação:** "Lista atual correta" no seletor e nas ajudas.

## Provas

- **Web unitário/BFF:** `scripts/restricoes-solicitacoes.spec.ts` (projeção, ordem, montagem dos corpos, rotas 404/401/403/400,
  caminhos e corpos exatos, limite de 4 MiB, canários de erro), `scripts/restricoes-reconfirmacao.spec.ts` (rótulo).
- **Playwright:** `food06-restricoes-prontuario.spec.mjs`, bloco "P3-5", desktop e mobile, com axe na seção e no diálogo, Web
  Storage e Cache Storage sem dado clínico depois de um 409.

## Revisão R4 (`tenant-security-reviewer`, mesmo modelo, não independente)

- **Resultado:** nenhum achado ALTA nem MÉDIA.
- **BAIXA corrigidas:** comentário do limite de 4 MiB ligado ao limite de entrada; chaves exatas em `alterados`.
- **BAIXA aceita (BACKLOG):** a tela só barra "Alterei" quando a restrição está na revisão 1 criada antes do pedido; nos demais
  casos o backend responde 409 e a mensagem cita a causa. Resolver exige a data da revisão atual na listagem (backend).
- **Lacuna fora desta fatia:** teste negativo entre tenants dos serviços de solicitação no backend não reconferido aqui.

## UX B (`docs/agents/ux/reports/FOOD06-P3-5-B-2026-12-03/`)

Sem P0/P1. Corrigidos NUX-01/PUX-01 (parte do profissional), PUX-02, NUX-02, NUX-03, NUX-07; PUX-03 já coberto. Decisão do
proprietário: PUX-01 (portal), PUX-04, NUX-06. BACKLOG: NUX-04, NUX-05, NUX-08, PUX-05.

## Limites

- Pedidos de inclusão existem no esquema, mas o portal não os cria; a tela só permite "Não alterei" para eles.
- Quem iniciou a análise e quem respondeu não aparecem (a API não devolve).
- Leitor de tela real e pessoas: ATV-7, não executado.

## Decisões do proprietário (2026-12-03, após o merge da #627) e P3-5b

- **PUX-01 aceito:** o portal passa a dizer "Sua informação foi revisada e atualizada. Veja na lista acima como ela ficou."
  Ajuste de redação: o texto aprovado dizia "abaixo", mas no portal a lista de restrições fica **acima** dos pedidos.
  A segunda parte (mostrar o estado atual do item junto da resposta) depende do backend: o pedido do portal não traz
  `restricaoId` (`projecao-portal-solicitacao.ts`). Fica como fatia de backend própria, a apresentar antes de fazer.
- **PUX-04 aceito:** "Sua solicitação foi analisada. Sua informação continua como estava."
- **NUX-06:** manter "Iniciar análise" explícito; revisitar no ATV-7.
- "Atualizada parcialmente" não mudou (pedidos do portal têm um item só).
