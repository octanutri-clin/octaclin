# FOOD06 P3 — etapa C final, consolidado

- **Base:** `main` em `dd6547cc` (merge da #629). Nenhum código alterado nesta etapa (P3-7 é só documentação).
- **Modalidade:** dois subagentes distintos do runtime desta sessão, cada um com o papel fornecido como prompt (leitura do TOML) e o
  mesmo `brief.md`. Cada um reportou 2 leituras e nenhuma outra ferramenta. Nenhum viu o parecer do outro. Mesmo modelo do
  coordenador: **não independentes**. Sem tela, sem leitor de tela real, sem pessoas.
- **Paciente:** aplicável (o portal é superfície da P3).
- **Síntese editorial do coordenador.** Os pareceres estão em `nutricionista.md` e `paciente.md`. O coordenador conferiu no código
  cada hipótese que podia ser conferida; o resultado está na coluna "Verificação".
- Isto não substitui CI, acessibilidade automatizada, R4, validação clínica (ATV-1) nem teste com pessoas (ATV-7).

## Resultado

Sem P0. Um P1 (NUX-C1) que **não bloqueia o fechamento da P3** (flags desligadas), mas pode bloquear a ativação da escrita do
portal, conforme a decisão do proprietário. Um defeito de texto comprovado (C-01). Os demais itens estão cobertos, vão para o
ATV-7 ou para o BACKLOG.

| ID | Achado | Prioridade | Verificação do coordenador | Estado recomendado | Decisão humana |
| --- | --- | --- | --- | --- | --- |
| **C-01** (NUX-C5 + PUX-C3) | O diálogo de rejeição diz ao profissional que "a informação deixa de aparecer no portal dele", mas o portal mostra a rejeitada por 30 dias com o selo "Revisada…" (decisão PUX-01/05 de 2026-11-20) | P2 | **Defeito comprovado.** `octaclin-web/lib/textos-restricoes-prontuario.ts` (`avisoRejeicaoPaciente`) × `octaclin-backend/src/modulos/planos-alimentares/dominio/projecao-portal-restricoes.ts` (rejeitada até 30 dias com `restricoes.portal.revisada`) | APROVAR: corrigir o texto do profissional numa fatia web curta (proposta: "O paciente não é avisado automaticamente. No portal, ele verá esta informação por 30 dias como "Revisada", sem a sua justificativa. Combine como avisá-lo."). A compreensão do selo "Revisada" pelo paciente vai para o ATV-7 | Pendente |
| **NUX-C1** | O profissional só descobre a pendência informada pelo portal abrindo a ficha; não há visão da carteira | P1 | Confirmado: as pendências aparecem só na aba da ficha; o indicador no cabeçalho e o contador fora da seção estão no BACKLOG | AVALIAR: o proprietário define se a condição NUX-26 ("tela do profissional que mostra as pendências") se cumpre com a aba ou exige lista da carteira. Se exigir, entra como fatia antes de ligar a escrita do portal | Pendente |
| NUX-C2 / PUX-C2 | Responder "Alterei" com a correção em três passos incompleta | P2 | **JÁ COBERTO.** "Alterei" fica indisponível enquanto a restrição do pedido não mudou depois do pedido (`sem_alteracao_depois` → "Indisponível: altere a restrição na lista antes de registrar que ela foi alterada.", `components/pacientes/solicitacoes-restricoes.tsx`); o backend recusa com 409. A anterior só muda no passo 3. "Hoje na sua lista" sempre aponta a restrição do pedido | JÁ COBERTO; observar no ATV-7 | — |
| NUX-C3 | Correção por substituição aparece ao paciente como "não aparece mais" | P3 | Confirmado (o item do pedido fica inativo) | BACKLOG, junto com a "frase padrão para correção que terminou em remoção", ampliada para remoção **ou substituição**; observar no ATV-7 | — |
| NUX-C4 | Rascunho da resposta só em memória; sair da aba perde o texto sem aviso | P2 | Confirmado: não há aviso de saída. Os três passos da correção acontecem na mesma aba, então "Ir para a restrição" preserva o rascunho | BACKLOG (aviso de saída sem persistir no navegador); observar no ATV-7 | — |
| NUX-C6 | Restrições ausentes no editor de plano | P2 | Fora do escopo da P3 | BACKLOG para o planejamento da P4 | Pendente (escopo da P4) |
| PUX-C1 | Nome da pessoa nos formulários do responsável | P3 | **Parcialmente coberto.** "Informar uma restrição de {nome}" e o sucesso "Enviamos a informação sobre {nome}" já têm o nome; o pedido de correção usa o nome do alimento e fica na seção "Pedidos sobre {nome}"; a confirmação de cancelar e o sucesso do pedido não têm o nome | BACKLOG (nome no sucesso do pedido e no diálogo de cancelar); observar no ATV-7 com leitor de tela | — |
| PUX-C4 | "Não sei dizer" aparece em "Outras condições" sem explicação | P3 | Confirmado: a marca não vai ao portal (projeção por allowlist da P3-0a) | Observar no ATV-7 antes de mudar | — |
| PUX-C5 | Responsável removido perde acesso sem explicação no portal | P3 | Lado do profissional **JÁ COBERTO**: a seção "Quem acompanha pelo portal" já orienta "avise o paciente e a pessoa quando registrar ou remover" | Mensagem no portal: BACKLOG | — |
| PUX-C6 | Texto do pedido aberto de remoção | P3 | **JÁ COBERTO**: "Você pediu uma remoção" (`textoPedidoPortal`) | JÁ COBERTO | — |
| PUX-C7 | "Última conferência" sem data | P3 | **JÁ COBERTO**: a linha não aparece sem data (`components/portal/restricoes-portal.tsx`) | JÁ COBERTO | — |

## Decisões do proprietário de 2026-12-03 registradas nesta etapa

- O selo "ainda será conferido" fica como está ao lado da resposta; será observado no ATV-7.
- "Hoje na sua lista" aparece em todos os pedidos decididos.
- NUX-06: "Iniciar análise" continua explícito; revisitar no ATV-7.
- PUX-01 e PUX-04 da P3-5 aceitos e aplicados (#628 e #629).

## Entram no roteiro do ATV-7

As tarefas e perguntas novas estão em `docs/agents/ux/atv7-roteiro-restricoes-portal.md` (seções "Prontuário e solicitações" e
"Pedidos respondidos"): selo ao lado da resposta, "Hoje na sua lista" em pedidos antigos, selo "Revisada", correção por
substituição, "Não sei dizer", nome da pessoa com leitor de tela, "Iniciar análise", correção em três passos, descoberta da
pendência, "Tipo não informado pelo paciente", inativação sem aviso.

## Perguntas ao proprietário

1. **NUX-26 / NUX-C1:** a aba da ficha basta como "tela que mostra as pendências", ou a escrita do portal só liga com uma lista de
   pendências da carteira?
2. **C-01:** aprovar a correção do texto do diálogo de rejeição (proposta acima) numa fatia web curta?
3. **NUX-C6:** o acesso às restrições a partir do editor de plano entra no planejamento da P4?
