# FOOD06 — reauditoria de lacunas (2026-12-06, base `a5755f6b`)

Esta reauditoria cobre o que mudou na FOOD06 desde a anterior (2026-12-04, base `b4876b7a`,
[critérios](food06-pendencias-por-criterio.md#reauditoria-2026-12-04-base-b4876b7a) e
[maturidade](food06-matriz-maturidade.md#reauditoria-2026-12-04-base-b4876b7a-depois-da-634)).

- **Base:** `a5755f6b` (`main` depois da #647).
- **Fora da `main` neste ciclo:** a #648 (M12-3b, web) estava aberta. Ela é citada como "em PR" e não conta como entregue.
- **Evidência deste ciclo:**
  - `git log` e `git diff --stat b4876b7a origin/main` nos módulos de planos alimentares, restrições e na web;
  - leitura do código e dos testes citados.
- **O que não foi feito:** nenhuma suíte foi executada só para esta reauditoria; os gates de cada PR estão nela. Nenhum
  critério vira PASS por esta leitura, e nenhum é rebaixado. A matriz canônica (`aceite-pos-320-food06.md`) não é alterada:
  os estados abaixo são recomendações.

## O que entrou desde 2026-12-04

| PR | Fatia | Critérios tocados |
| --- | --- | --- |
| #636 | P4-1: painel só de leitura das restrições no editor do plano | M11-C2 |
| #640 | P4-2a: conferência humana das restrições exigida ao publicar (backend) | M11-C2 |
| #641 | P4-2b: diálogo de conferência na publicação (web) | M11-C2 |
| #644 | P4-2c: alternativas, aviso de não comparação e ingredientes da receita na prévia | M11-C2 |
| #645 | M12-1: comparar até 3 cenários do rascunho, sem gravar (backend) | M12-C1, M12-C2 |
| #646 | M12-2: painel "Comparar cenários" no editor; aplicar pela confirmação M04 | M12-C1, M12-C2, M12-C3 |
| #647 | M12-3a: alternativa composta (1 a 4 operações) e rota para aplicá-la inteira (backend) | M12-C1, M12-C3 |
| #648 (em PR) | M12-3b: alternativa composta no editor (web) | M12-C1, M12-C3 |

As demais PRs mergeadas no período (#637, #638, #639, #642, #643) são de outras frentes: cadastro, questionários e dependências.

**M01–M10:** o único código factual tocado foi `prepararPreviaMicronutrientes`, que a #647 passou a receber como uma lista de
operações. A prévia e a confirmação M04 convertem uma operação em lista de um item e mantêm o mesmo fingerprint; as suítes M04
seguiram PASS nas PRs. **Nenhum estado de M01 a M10 muda.**

## Estado recomendado por critério (só os que mudam)

| Critério | Evidência nova | Antes (2026-12-04) | Recomendado agora |
| --- | --- | --- | --- |
| **M12-C1** cenários temporários claros e determinísticos | Ver **Evidência M12-C1** abaixo | PARCIAL só no domínio | **PARCIAL avançada**: falta a referência científica nos cenários (B02); hoje o painel diz "Comparações RDA, AI e UL indisponíveis" |
| **M12-C2** não persistir nem publicar, nem somar alternativas excludentes | Ver **Evidência M12-C2** abaixo | PARCIAL só no domínio | **PARCIAL avançada, candidata depois da #648**: falta teste de navegador da troca de plano com cálculo em voo (R4 P3-5 da M12-2) e a decisão NUX-B-2 sobre sair do editor |
| **M12-C3** confirmar fonte, contexto, revisão e fingerprint atuais | Ver **Evidência M12-C3** abaixo | PENDENTE | **PARCIAL**: falta prova em PostgreSQL e RLS para comparar e aplicar (lacuna L1), como a M04 já tem, e uma asserção explícita de que a versão publicada não muda |
| **M11-C2** restrições confiáveis, sem alegar compatibilidade por omissão | P4-1 (leitura no editor) e P4-2 (conferência humana obrigatória ao publicar quando há restrição clínica; bloqueio sem a concessão; aviso explícito de que o sistema não compara alimentos) | BLOQUEADO (B04), implementação parcial | **BLOQUEADO (B04)**, sem mudança. O plano não cruza alimentos com restrições (ATV-1) e a ativação segue bloqueada por ATV-1..9 |

### Evidência M12-C1

- Até 3 alternativas, cada uma com 1 a 4 operações (porção, troca do catálogo, inserção de receita).
- Macros, micros, cobertura e diferenças sobre as refeições ativas do rascunho.
- Fingerprint estável, que depende da ordem das operações.
- Tela com a operação literal.
- Testes:
  - `servico-planos-alimentares.spec.ts` (describe "FOOD06 M12-1");
  - `scripts/cenarios-rascunho.spec.ts`;
  - `tests/visual/food06-cenarios-rascunho.spec.mjs`.

### Evidência M12-C2

- Comparar não grava. Os testes verificam o estado antes e depois.
- Alternativas não se somam entre si; dentro de uma alternativa composta, os alvos não se repetem.
- Os cenários ficam só no estado React e são descartados ao trocar de paciente, plano ou rascunho.
- Uma resposta tardia é descartada:
  - pela geração;
  - pela mesma lista de alterações (R4 P2-1 da M12-3b).
- O Playwright verifica que nada fica em Web Storage, IndexedDB ou Cache Storage.

### Evidência M12-C3

- **Uma operação:** usa a confirmação M04, com writer, CAS, fingerprint e PA07.
- **Várias operações (#647):** rota própria com papel, permissão, carteira e vínculo provados sob lock, CAS de revisão e de
  ativação, e fingerprint conferido depois de aplicar todas as operações. Tudo numa transação; um replay recebe 409.
- **Testes:** em memória, cobrindo falha no meio, ordem trocada, ativação velha, tenant e carteira.
- **Web (#648):** reaproveita `confirmarPreviaEditor`, com `aguardarEnvio`, recarga e invalidação.

## Lacunas, em ordem de execução recomendada

| ID | Lacuna | Critério | Risco | Próxima ação e aceite |
| --- | --- | --- | --- | --- |
| **L1** | Comparar e aplicar cenário não têm prova em PostgreSQL e RLS. A confirmação M04 tem, em `rls-isolamento-tenant.integracao.spec.ts`: papéis, outro tenant, replay, concorrência PA06 e falha intermediária. Inclui o R4 P3.2 da M12-3a (lock de escrita sem asserção) | M12-C3 | R4 | Espelhar os casos da M04 para `aplicarCenarioRascunho` e `compararCenariosRascunho`. Aceite: CI `test:rls:testcontainers` PASS com outro tenant e papéis negados, replay 409, disputa PA06 com edição e ativação, falha intermediária sem gravação e versão publicada intacta. Localmente, SKIPPED se não houver Docker |
| **L2** | O proxy de planos (`app/api/pacientes/[id]/planos-alimentares/_proxy.ts`) repassa ao navegador o corpo de erro do backend. A tela não o mostra, mas a resposta HTTP o contém (R4 P3-1 da M12-2) | Todas as rotas de planos; M03-C2 (nada sensível fora do lugar) | R4 | Responder não-2xx com corpo fixo, sem o texto do backend. Aceite: teste do BFF com o canário `CANARIO_PRIVADO` ausente em todas as rotas que usam o proxy; `test:authz` PASS; regressão Playwright de planos PASS |
| **L3** | Sair do editor com cenários descarta tudo sem confirmar (NUX-B-2, P1). Contradiz a decisão de descartar ao sair (M12 etapa A) | M12-C2 (experiência) | R2 | **Decisão do proprietário** antes de implementar |
| **L4** | Sem teste de navegador da troca de plano com cálculo em voo (R4 P3-5 da M12-2). A proteção existe (`geracao` e `key`) | M12-C2 | R2 | Playwright: segurar a rota de comparação, trocar de plano e liberar. Aceite: nenhum resultado aparece no outro plano |
| **L5** | Cenários sem referência científica (RDA, AI, UL). B02 continua aberto para M12, prévia M04, filtros M06 e comparação M07 | M12-C1, M04-C1, M06-C1, M07 | R3 | Depende de contrato científico aprovado (frente 2 do roadmap). Fora desta sequência |
| **L6** | O backend não diz qual alteração da alternativa falhou num conflito (NUX-04 e NUX-B-05 da M12-3; NUX-B-3 da M12-2) | M12-C1 (clareza) | R2 | Produto: BACKLOG, depende de contrato novo |
| **L7** | Remover uma alteração de dentro da alternativa (NUX-B-04, P2 prioritário), unificar "cenário" e "alternativa" (NUX-B-02) e nome editável (NUX-A-05) | — | R1 | NUX-B-04 e NUX-B-02 feitos em 2026-12-28; nome editável segue no BACKLOG |
| **L8** | M11-C2 e a ativação: ATV-1 (validação clínica), ATV-2 (LGPD), ATV-3 (fluxos sensíveis), ATV-4 (regulatório) e ATV-5 (curadoria) pendentes; ATV-6 parcial; ATV-7 com roteiro e não executado; ATV-8 (1083 e 1085 nunca aplicadas em staging ou produção); ATV-9 parcial, porque todo R4 foi do mesmo modelo | M11-C2 | — | Próximo item aprovado ("itens ATV"): ATV-7 (roteiro), ATV-8 (plano por ambiente, sem executar) e pedido de R4 independente. A flag continua desligada |
| **L9** | Documentação desatualizada: o bloco vigente de `STATUS_ATUAL_PROJETO.md` falava da P4-2a "em andamento"; a matriz de maturidade dizia M12 "NÃO INICIADA" | — | R1 | Corrigido nesta PR |

**Andamento (2026-12-07):** L2 entrou na #650 e na #651 (e no helper da #652). **L4** tem teste de navegador em
`tests/visual/food06-cenarios-rascunho.spec.mjs` (desktop e celular). Prova de que o teste pega a regressão: sem as guardas do
painel (`geracao`, aborto ao desmontar, alteração idêntica) e com chave de cenário previsível, ele falha porque o resultado do
plano A aparece no cenário do plano B; com o código atual, passa. Os mutantes não foram commitados.

**L3 (2026-12-07):** o proprietário escolheu a opção B: perguntar antes de descartar. Com cenários não aplicados, a troca de aba
abre "Descartar cenários", ou "Sair sem salvar" com aviso quando o rascunho também tem alteração. A troca de plano abre "Trocar de
plano", e fechar a página dispara `beforeunload`. Os testes ficam em `tests/visual/food06-cenarios-rascunho.spec.mjs` (desktop e
celular). A mutação que tira as guardas derruba 4 dos 6 testes novos. A decisão de manter os cenários ao navegar dentro do mesmo
paciente (NUX-01) segue com o proprietário. Relatório:
`docs/agents/ux/reports/FOOD06-L3-SAIDA-CENARIOS-A-2026-12-07/consolidado.md`.

**NUX-01 (2026-12-08):** aprovado pelo proprietário. Trocar de aba do mesmo paciente não pergunta mais nada e mantém o plano e
os cenários, que voltam sem o resultado antigo ("Ainda não calculado."). Salvar o rascunho e trocar também mantém. "Sair sem
salvar" descarta. Sair do paciente, trocar de plano e fechar a página continuam pedindo confirmação, mesmo a partir de outra aba.
Os cenários ficam só em memória, no prontuário. Revisão B:
`docs/agents/ux/reports/FOOD06-NUX01-CENARIOS-ENTRE-ABAS-B-2026-12-08/consolidado.md`.

**L1 (2026-12-08):** seis testes "FOOD06 M12" em `rls-isolamento-tenant.integracao.spec.ts` espelham a M04 para
`compararCenariosRascunho` e `aplicarCenarioRascunho`. Cobrem papel e permissão (403), outra carteira e outro tenant (404),
nada gravado ao comparar, replay e alternativa desatualizada (409), corridas com aplicar, autosave e OFF, transferência de
carteira, alternativa composta com receita e falha intermediária. O lock de escrita (R4 P3.2 da M12-3a) fica provado pela
disputa, que só termina se o aplicar esperar o lock. Localmente, sem Docker: 115/115 com PostgreSQL 16 descartável, pgvector e
um substituto local do TimescaleDB (não versionado), que não prova hypertable nem PG15. A prova é o CI `test:rls:testcontainers`.

**L5 (2026-12-08):** o proprietário pediu para seguir. B02 já estava desbloqueado para engenharia (B01 encerrado; DRI adultas
implementadas nas saídas da T1 a T4b). **L5a** (backend) entrou: opt-in `incluirReferencias` com as 7 confirmações na comparação
de cenários, contexto resolvido no servidor depois da autorização, resposta idêntica sem a flag (detalhes em
`tasks/food06-m12-1.md`). A prova PostgreSQL/RLS (teste "FOOD06 L5") entrou depois da #670. **L5b** (web) entrou em seguida, com as decisões NUX-01 e UL do proprietário
(detalhes em `tasks/food06-m12-1.md`). Pendente: a revisão R4 independente pelo Codex de L5a e L5b. Prévia M04, filtros M06 e comparação M07 continuam fora.

L1 e L2 são independentes. L2 vem primeiro porque é pequena e fecha uma dívida que todas as rotas de planos herdam; L1 depende
do CI para a prova em PostgreSQL.

## Métrica administrativa

Mantida em 50,0% (1 de 12). Nenhuma melhoria fecha nesta reauditoria:

- **M12:** precisa da #648 mergeada e de L1, L4 e L5 (L5 se a referência científica continuar exigida no critério).
- **M11:** continua bloqueada por B04 e ATV-1..9.

**Não verificado neste ciclo:** o estado dos bancos de staging e produção (B06) e a capacidade de executar PostgreSQL local (sem
Docker neste ambiente).

## Reauditoria M12 depois da L5 (2026-12-08, base `685fa8ae` + L5b da #673)

- **Base:** `685fa8ae` (`main` depois da #671). A L5b está na #673 (aberta): conta como "em PR", não como entregue.
- **Evidência deste ciclo:** `git log --merges a5755f6b..origin/main` (#648 a #671), leitura dos testes citados e os gates
  registrados nas PRs. Nenhuma suíte foi executada só para esta reauditoria. A matriz canônica (`aceite-pos-320-food06.md`) não
  é alterada: os estados abaixo são recomendações ao proprietário.
- **Entrou desde a seção anterior:** #648 (M12-3b), #650/#651/#652/#665 (L2 e portal sem eco), #666 (L4), #667 (L3), #669
  (NUX-01 entre abas), #670 (L1, PostgreSQL/RLS), #671 (L5a). As demais (#653, #655, #658 a #660, #663, #664, #668) são
  dependências e CI.

| Critério | O que a matriz exige | Evidência | Recomendado agora |
| --- | --- | --- | --- |
| **M12-C1** | Original/troca, receita/porção, refeições/dia, macros/micros/cobertura/ref/deltas | M12-1 a M12-3 (até 3 alternativas de 1 a 4 operações, receita e porção, macros, micros, cobertura e deltas); **ref:** L5a (contexto do servidor depois da autorização, PostgreSQL/RLS) e L5b (opt-in, confirmação do dia nunca marcada, % e UL por coluna) | **CANDIDATA A PASS** depois do merge da #673 com CI verde. Limites: DRI só de adultos ≥ 19 anos; textos sem validação clínica (ATV-1) |
| **M12-C2** | Cancelar, sair/trocar paciente, resposta tardia, fontes indisponíveis, memória sem armazenamento persistente | L3 (confirmar antes de descartar), NUX-01 (entre abas, sem o resultado antigo), L4 (troca de plano com cálculo em voo), descarte por geração e lista de alterações, incompatibilidades (`cobertura_incompleta`), nada em Web Storage, IndexedDB ou Cache Storage (Playwright); L5b: respostas DRI só no editor e fora do guardado entre abas | **CANDIDATA A PASS** |
| **M12-C3** | CAS/PA07, reaplicação/replay, acesso revogado, rollback e publicação intacta | L1: seis testes "FOOD06 M12" sob runtime/RLS (papel e permissão 403, outra carteira e outro tenant 404, replay e alternativa velha 409, corridas com aplicar, autosave e OFF, transferência de carteira, falha intermediária revertida, "preserva a publicada") | **CANDIDATA A PASS** (prova oficial: job "Backend NestJS" da #670, que roda `pnpm test:rls:testcontainers`, `success` no head da PR, conferido neste ciclo) |

**O que impede declarar PASS agora:**

1. A #673 (L5b) ainda não está na `main`.
2. Todas as revisões R4 de M12 e L1 a L5 foram do mesmo modelo. A revisão independente pelo Codex (briefing em
   `tasks/food06-l5-briefing-revisao-codex.md`) cobre só L5a e L5b. Recomendo estendê-la à rota de aplicar a alternativa
   composta (#647) antes do aceite.
3. A decisão é do proprietário. Nenhuma linha da matriz canônica muda nesta PR.

**Métrica administrativa:** hoje 50,0% (1 de 12 encerradas, M12 contada como pendente). Com M12 em PARCIAL seria 54,2%. Se o
proprietário aceitar M12 como encerrada, 58,3% (100×(2+10×0,5)/12). M11 continua bloqueada por B04 e ATV-1..9, e a flag
continua desligada.

**Lacunas que ficam (não bloqueiam M12):** L6 (qual alteração falhou num conflito, contrato novo), L7 (editar a alternativa,
BACKLOG de produto) e os itens de BACKLOG da L5 (destacar mudança de UL, marcador de "refeição como opção", colunas no celular).
Prévia M04, filtros M06 e comparação M07 continuam sem referência DRI nos cenários (fora da M12).
