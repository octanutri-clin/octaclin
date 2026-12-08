# Auditoria independente R4 — FOOD06 M12-3a

Data: 2026-12-08. Revisor: Codex. Revisão somente leitura, independente da implementação e das revisões anteriores de Claude Code. Apenas dados sintéticos.

**Parecer:** o núcleo de autorização, CAS, fingerprint e gravação atômica está sustentado pelo código e pelas verificações descritas abaixo. Não encontrei P0, P1 ou P2 neste escopo. Há dois achados P3. A propriedade 6 do briefing não recebe PASS integral: o contrato HTTP aceita certas chaves proibidas após sanitização do framework. Isso não demonstrou bypass de autorização nem poluição de protótipo.

## Objeto e referência exata

- Briefing: [PR #674](https://github.com/octanutri-clin/octaclin/pull/674), arquivo `tasks/food06-m12-3a-briefing-revisao-codex.md`, commit `c021d80cc14bbaa6ea30896fd353a0a8fca238e9`.
- Código auditado: `main` em **`685fa8ae857e29be59126ae0e2c8851469c44ebb`**, reconfirmado no GitHub ao término da inspeção.
- Escopo: escritor `aplicarCenarioRascunho`, preparação/materialização compartilhada com M04, DTO, controlador, BFF e cliente de aplicação; testes de unidade e PostgreSQL pertinentes. A análise de referências DRI da L5 tem briefing separado e não recebeu parecer independente aqui.
- Worktree isolada; checkout principal e suas alterações locais preservados. Não houve alteração de produto, commit, push, comentário/parecer no GitHub, deploy ou acesso a banco externo.

## Achados

### [P3] R4-01 — chaves proibidas são removidas antes da validação estrita

**Local:** `octaclin-backend/src/infraestrutura/http/pipe-validacao-http.ts:3–11`; integração com `octaclin-backend/src/modulos/planos-alimentares/aplicacao/dtos-cenarios-rascunho.ts:46–51` e `octaclin-backend/src/modulos/planos-alimentares/apresentacao/controlador-planos-alimentares.ts:124`.

O DTO chega pelo `ValidationPipe` global com `transform: true`. A versão instalada de Nest remove `__proto__` e determinados valores de `constructor` antes de validar; class-transformer também ignora essas chaves. Portanto, a revalidação do serviço recebe um corpo já sanitizado e não consegue recusar a presença original desses campos. Isso contraria o item 6 do briefing, que exige 400 para `__proto__` e chaves extras.

**Reprodução executada:** partir de um comando sintético válido e acrescentar uma propriedade própria `"__proto__":{"canary":true}` por `JSON.parse`, no envelope ou numa operação. `validarAplicacaoCenario(corpo)` recusa; `criarPipeValidacaoHttp().transform(corpo, {type:'body', metatype:AplicarCenarioRascunhoDto})`, seguido de `validarAplicacaoCenario(dto)`, aceita. O mesmo ocorre com `constructor` objeto nesses dois níveis. Um controle com `tenantId` extra recebe 400.

A prova executou o pipe real e o validador real, sem servidor HTTP ou escrita em banco. Ela demonstra que a entrada passa essa fronteira; não declara uma resposta final 2xx, que ainda depende de autenticação, escopo, CAS e fingerprint válidos. Um array esparso JavaScript também é compactado pela transformação, mas não é uma representação possível em JSON: esse resultado não foi tratado como exploração HTTP.

**Impacto/severidade:** divergência de contrato e lacuna dos testes que chamam apenas o validador diretamente. Os campos são descartados, não aplicados; não observei acesso cruzado, mudança clínica controlada por essas chaves ou poluição de protótipo. Por isso P3, sem elevar o achado a vulnerabilidade de autorização.

**Correção mínima sugerida:** se a rejeição literal continuar sendo o contrato, validar as chaves da entrada original antes da transformação/sanitização global, preservando a ordem de autenticação/autorização; adicionar regressão que atravesse essa fronteira real. Não desabilitar a proteção de protótipo do framework. Alternativamente, o proprietário pode decidir formalmente pela aceitação com descarte e ajustar o contrato e sua evidência.

### [P3] R4-02 — comentário da rota BFF descreve vazamento já corrigido

**Local:** `octaclin-web/app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/cenarios/aplicar/route.ts:7–10`.

O comentário diz que o proxy ainda repassa erros do backend. A implementação atual de `_proxy.ts:38–45` projeta mensagens fixas ou de catálogo, com leitura limitada, e o cliente em `octaclin-web/lib/cenarios-rascunho.ts:73–79` usa mensagens locais sem ler o corpo de erro. O comentário contradiz a implementação e pode induzir o próximo revisor a reabrir uma dívida resolvida.

**Correção mínima sugerida:** atualizar o comentário para descrever a sanitização atual. Trata-se de documentação no código, sem vazamento demonstrado.

## Resultado das oito propriedades

| Propriedade | Resultado | Evidência e alcance |
| --- | --- | --- |
| 1. Professional/permissão antes da transação; escopo sob lock | PASS | Guardas no controlador; serviço `:225–235` verifica papel/permissão antes da validação/transação. Preparação `:307–311` exige locks de escrita. Escopo `:2026–2075` restringe tenant, paciente, profissional, plano e rascunho. Profissional sem vínculo usa sentinela, sem ampliar carteira. Executor aplica tenant no mesmo manager transacional. |
| 2. CAS e replay | PASS | `conferirRevisaoEdicao :2570–2587`, ativação `:311`, testes unitários e PostgreSQL. Identidade/revisão antiga do rascunho e ativação divergente geram conflito; replay não reaplica. |
| 3. Fingerprint calculado no servidor e sensível à ordem | PASS | Serviço `:354–404` prepara todas as operações, incorpora fingerprints de receitas, identidade/usuário/tenant/revisões/fatos e preserva ordem do array na serialização; `:234` compara antes de persistir. Unidade cobre ordem trocada, fingerprint divergente e incompatibilidade com confirmação M04. |
| 4. Tudo ou nada | PASS | Um único `ExecutorTenant.executar`; todas as operações são preparadas antes da escrita. Writer `:1281–1311` exige materialização para este chamador. Falha gera exceção e rollback, inclusive após preparação de identidades. Unidade cobre item inválido/receita velha; integração cobre receita arquivada e falha intermediária após início da escrita. |
| 5. Publicada intacta, uma revisão, materialização coerente | PASS | Rascunho selecionado com `publicadaEm IS NULL` e `descartadaEm IS NULL`; writer avança uma vez e associa `edicaoMaterializadaRevisao` à revisão resultante. PostgreSQL compara versão/itens publicados antes/depois e verifica replay sem segunda alteração. |
| 6. Entrada estrita, incluindo `__proto__` | FAIL parcial | Limites 1–4, alvo repetido, campos comuns extras e forma inválida são recusados. A rejeição literal das chaves especiais não atravessa o pipe: R4-01. Sem eco de valores observado nas provas do serviço/BFF. |
| 7. Ordem de locks e disputas | PASS no escopo verificado | Aplicar e M04 compartilham paciente → plano → rascunho → receita/read. Autosave e ativação começam por paciente/plano; transferência disputa paciente. PostgreSQL M12 cobre duas aplicações, autosave, OFF e transferência. Helper `rls-isolamento-tenant.integracao.spec.ts:4817–4856` exige bloqueio real observado via `pg_blocking_pids`, além do resultado final. Não é prova universal de ausência de deadlock em fluxos externos ao briefing. |
| 8. Sem eco no BFF e navegador | PASS | Proxy com limite de erro e catálogo fechado; cliente de aplicação não lê corpo em falha. Suíte BFF inclui rota composta e canários de erro no proxy compartilhado. R4-02 é comentário obsoleto. |

As referências de serviço nesta tabela são de `octaclin-backend/src/modulos/planos-alimentares/aplicacao/servico-planos-alimentares.ts` no SHA auditado.

## Verificações executadas e consultadas

| Gate | Resultado | Evidência |
| --- | --- | --- |
| Jest local: serviço, DTO e controlador | PASS | **318/318**, 3 suítes, sem skipped. Serviço 223, DTO 70, controlador 25. Inclui 75 casos cujo nome completo contém M12. |
| Probe independente de entrada HTTP | PASS como reprodução do achado | Pipe real + validador real; resultado em `evidencias-r4-food06-m12-3a.json`. Não equivale a PASS do contrato. |
| Backend `pnpm typecheck` | PASS | Executado na worktree auditada. |
| Backend `pnpm build` | PASS | Incluiu verificação do artefato `dist/main.js`. |
| Web `pnpm test:planos-alimentares:bff` | PASS | **169/169**, sem skipped, incluindo M12-3 e sanitização de erros. |
| PostgreSQL/Testcontainers local | SKIPPED | Docker não disponível no PATH desta sessão; nenhum banco externo foi usado como substituto. |
| PostgreSQL/Testcontainers na CI do SHA auditado | PASS, evidência remota | [Backend NestJS da main](https://github.com/octanutri-clin/octaclin/actions/runs/48116637340/job/147655857005): **404/404** na etapa `pnpm test:rls:testcontainers`, 15 suítes, sem skipped, suíte de isolamento RLS aprovada. Log do job concluído consultado diretamente. |
| CI anterior citada pelo autor (#670) | PASS, evidência histórica confirmada | [Backend #670](https://github.com/octanutri-clin/octaclin/actions/runs/48082673702/job/147534818357), head `8673db7fd9eda4f9dfe74424cdfd6d9f5b2e8027`: 403/403 na etapa Testcontainers. A evidência principal deste parecer é a CI mais recente do SHA auditado. |
| `git diff --check` e árvore de trabalho final | PASS | Worktree sem alterações rastreadas ou não rastreadas ao concluir. |
| UI/Playwright, deploy, banco real de aplicação | NA | Não fazem parte desta revisão somente leitura do escritor; não houve validação operacional. |

Os testes locais usaram Node **22.16.0** e pnpm **11.25.0**. O Node padrão do host é 26.13.1; ele não foi usado para executar os testes reportados. A instalação congelada do backend ocorreu antes de selecionar Node 22 e emitiu aviso de engine; a instalação e as execuções posteriores terminaram com sucesso.

O primeiro gate BFF falhou por comparação byte a byte entre CRLF do checkout Windows e LF esperado pelo gerador de mensagens. Para a execução reportada, os dois arquivos envolvidos foram temporariamente lidos nos bytes LF do próprio commit, sem mudar lógica/conteúdo versionado; ambos foram restaurados depois. Não foi feita correção do produto para contornar o gate.

## Decisão e continuidade

**Sem bloqueador P0/P1/P2 identificado no escritor auditado.** Os controles transacionais podem ser considerados tecnicamente sustentados neste SHA, com a ressalva explícita do contrato de entrada. O briefing completo não recebe PASS sem resolver ou decidir R4-01. R4-02 requer apenas atualizar o comentário.

Este parecer não altera M12-C1/C2/C3 nem aprova produção automaticamente. A ratificação desses critérios pertence ao proprietário e depende das demais evidências da reauditoria. Para a próxima revisão, acrescentar o teste da entrada original antes da transformação, conferir os dois achados e reconfirmar o SHA e os gates aplicáveis.

Rollback examinado: a tarefa documenta reversão dos commits sem migration ou formato persistido novo; isso reverte o código, **não desfaz edições clínicas já salvas**. Nenhuma reversão foi executada.
