# FOOD06 — três eixos de maturidade (reconstrução)

Base137aa547; reconstrução07/11/2026, sem execução funcional nova. As evidências
E01–E12 estão no [relatório consolidado](food06-auditoria-consolidada.md).
Estados são conservadores para o requisito completo, não para cada subincremento.
Bloqueios Bxx são únicos e definidos no [registro](food06-bloqueios-compartilhados.md).

| Melhoria | Implementação funcional | Validação/qualidade | Dependências | Lacuna principal / próxima ação |
| --- | --- | --- | --- | --- |
| M01 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B03/B05/B08 | E01/E08: projetar origem factual por nutriente sem alegar proveniência por célula; reconciliar API/tabela/detalhes/PDF |
| M02 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B03/B05/B08 | E02/E04: reconciliar fonte, receita fracionária, alternativa escolhida e seleção/hierarquia de ponta a ponta |
| M03 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B03/B05; B01/B02 no caminho científico | E03: ligar causas a mensagens/ações nas saídas e canários de logs; indisponibilidade DRI pode ser explicada sem habilitar DRI |
| M04 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B01/B02/B05; B04 quando individualizada | E04: operação factual existe; falta elegibilidade científica e matriz completa de operações, concorrência e integrações |
| M05 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B01/B02/B05/B07 | E05/E08: registros cifrados/reprodutíveis factuais existem; versão/manifesto de referência científica e direitos faltam |
| M06 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B01/B02/B05 | E06: completar filtros/ordem ligados a referências quando liberadas e validar semântica/acessibilidade integral |
| M07 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B01/B02/B05/B07 | E07: versões/registros autorizados e deltas factuais existem; referência comum e diferenças de origem/contexto precisam prova integral |
| M08 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B01/B02/B03/B05/B07 | E08: PDF factual com contexto opt-in existe; fontes por nutriente, referências e acessibilidade integral pendem |
| M09 | IMPLEMENTAÇÃO VALIDADA no escopo técnico registrado | VALIDADA NO ESCOPO FUNCIONAL | B05 para gates globais; B06 para operação | E09: manter conclusão técnica existente; não equivale a nova prova humana de AT, liberação DRI ou produção |
| M10 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B01/B02/B05/B07 | E10: histórico paginado/gráfico/tabela factuais existem; referências históricas e integralidade das descontinuidades/gates pendem |
| M11 | IMPLEMENTADA COM LACUNAS | TESTES PARCIAIS | B04/B05; B01/B02 apenas quando usar referências | E11: consulta e seleção→prévia existentes; restrições estruturadas, integração FOOD05 aplicável e matriz final incompletas |
| M12 | NÃO INICIADA como jornada integrada; fundamentos reutilizáveis existem | NÃO TESTADA como M12 integral | B05; B01/B02/B04/B07 nas partes correspondentes | E12: compor cenários múltiplos temporários com comparação e confirmação segura; prévia pontual não basta |

Não há ACEITE INTEGRAL APROVADO global da FOOD06 nesta reconstrução. “Testes
parciais” reconhece evidências fortes de subincrementos, mas não inventa a execução
dos critérios restantes. M09 não foi rebaixada pela ausência de nova execução.

## Candidatas a fechamento

- **M01 — candidata condicionada:** C1 tem PASS técnico de domínio histórico;
  C2/C3 exigem rastreabilidade honesta, saídas coerentes, legados e provas de
  autorização/histórico. Não precisa DRI numérica; precisa demonstrar ausência de
  percentual indevido e fonte geral distinta de origem específica.
- **M02 — candidata condicionada:** C3 tem PASS delimitado; C1/C2 ainda exigem
  reconciliação integral receitas/substituições/repetições/seleção e contagens.
  Critérios oficiais não exigem referências científicas habilitadas.
- **M03 — ainda não candidata:** faltam integração e canários multissuperfície.
  Pode avançar sem liberar DRI, explicitando impedimentos já conhecidos.

## Métrica e contagem por critério

Preservada a métrica administrativa50,0%/1de12 do arquivo canônico. A visão
complementar usa os29 IDs oficiais, individualmente no [registro de critérios](food06-pendencias-por-criterio.md).
Não foi atribuído percentual de aprovação por critério: PASS de domínio ou
incremento não é automaticamente PASS da jornada completa. Mudanças recomendadas
de status ficam rastreáveis e não sobrescrevem os checkpoints históricos.

## Reauditoria 2026-12-04 (base `b4876b7a`, depois da #634)

Escopo: conferir se o painel acima continua verdadeiro. Evidência deste ciclo: `git log`/`git diff` de `76be85ec` (#528, última
atualização destes arquivos) até `b4876b7a` e leitura do código citado. Nenhuma suíte foi executada só para esta reauditoria; os
gates das PRs citadas estão nelas.

- **Código factual de M01–M10 e M12 sem mudança desde a #528.** Todas as PRs FOOD06 mergeadas depois (#536 a #634) são de
  restrições alimentares (M11-C2) ou de pessoas e permissões que elas usam (concessões, delegação de carteira, representação).
  `git diff --name-only 76be85ec b4876b7a` nos módulos de planos alimentares só mostra arquivos de restrições e do portal.
  Por isso os estados de M01–M10 e M12 **não mudam**.
- **Dependências desatualizadas nesta tabela** (só a coluna; o estado de cada melhoria fica igual):
  - **B01 encerrado** (2026-11-09, formalizado em 2026-11-12; exceção Tucunduva mantida). Onde a tabela cita B01, ler "encerrado".
  - **B02 implementado para as referências DRI adultas** nas saídas (T1 a T4b). Continua pendente onde o critério ainda pede:
    prévia M04, filtros do M06, comparação de versões do M07, M12.
  - **B05 e B06 encerrados por declaração do proprietário, sem artefato registrado.** Os critérios que dependiam só deles
    continuam PARCIAL até o registro existir (ver o registro de bloqueios).
- **M11:** a implementação de restrições estruturadas existe atrás de flags desligadas (backend `restricoes.clinicas`, web
  `OCTACLIN_WEB_RESTRICOES_CLINICAS`; só o literal `true` liga): tabelas, motor inerte sem regra validada, API do profissional,
  colaborador e portal, telas web, pendências da carteira e o portal que não oferece envio sem ninguém para conferir (P3-11).
  **O critério M11-C2 continua não atendido:** o plano alimentar ainda não consome restrições (a consulta do catálogo devolve
  `individualizacao: bloqueada`, motivo `contrato_restricoes_nao_validado`; a tela do profissional avisa "Estes registros ainda
  não geram alerta automático no plano alimentar") e a ativação segue bloqueada por ATV-1..9 (`tasks/food06-p3-handoff.md`).
  Linha corrigida: **M11 — IMPLEMENTADA COM LACUNAS (restrições atrás de flag) / TESTES PARCIAIS / B04 aberto (contrato v3 e
  P1–P3 entregues; validação ATV-1..5, ATV-7 e consumo no plano, P4, pendentes); B05.**
- **M12** continua "NÃO INICIADA como jornada integrada" (domínio T5 só em memória). É o passo 6 da ordem aprovada.
- **Métrica administrativa preservada:** 50,0% / 1 de 12. Nenhuma melhoria fecha nesta reauditoria; as candidatas M01 e M02
  continuam condicionadas e M03 continua não candidata, pelos mesmos motivos acima.
- **Não verificado neste ciclo:** B08 (capacidade do executor da época) e o estado dos bancos de staging e produção (B06).

## Reauditoria 2026-12-06 (base `a5755f6b`, depois da #647)

Detalhe em [food06-reauditoria-2026-12-06.md](food06-reauditoria-2026-12-06.md).

- **M12:** deixa de ser "NÃO INICIADA". Linha corrigida: **M12 — IMPLEMENTADA COM LACUNAS / TESTES PARCIAIS / B02 nas
  referências; B05.**
  - Comparação de até 3 cenários, sem gravar (#645, #646).
  - Aplicar uma alternativa pela confirmação M04 (#646).
  - Alternativa composta de até 4 operações com aplicação atômica (#647 no backend; #648 na web, em PR neste ciclo).
  - **Faltam:** prova em PostgreSQL e RLS de comparar e aplicar (L1); teste de navegador da troca de plano com cálculo em
    voo (L4); referência científica nos cenários (L5).
- **M11:** sem mudança de estado. A P4-1 e a P4-2 (#636, #640, #641, #644) acrescentaram a leitura no editor e a conferência
  humana obrigatória ao publicar. O plano continua sem comparar alimentos com restrições: B04 aberto e ATV-1..9 pendentes.
- **M01–M10:** sem mudança.
- **Métrica administrativa:** 50,0% (1 de 12), preservada.
