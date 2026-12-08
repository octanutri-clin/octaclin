# FOOD06 — auditoria R4 independente do restante do escopo

**Parecer:** manter a ativação pendente. A API do portal devolve gravidade clínica ao papel Patient e a autorização da equipe não exclui fichas em `DELETED`. Falta a prova PostgreSQL da disputa entre confirmação e publicação. Não identifiquei achados P0 ou P1.

Revisão somente leitura de `main` em `685fa8ae857e29be59126ae0e2c8851469c44ebb`, em 2026-12-08. O escritor M12-3a mantém seu [parecer separado](food06-m12-3a-revisao-codex-2026-12-08.md). As referências abaixo são relativas à raiz desse commit. `PA` nas tabelas designa `octaclin-backend/src/modulos/planos-alimentares`; `RLS` designa `octaclin-backend/src/infraestrutura/banco-dados/rls-isolamento-tenant.integracao.spec.ts`.

## Achados

### P2 · R4-F06-01 — gravidade e metadados de catálogo saem na API do portal

**Local:** `octaclin-backend/src/modulos/planos-alimentares/dominio/projecao-portal-restricoes.ts:45`; `octaclin-backend/src/modulos/planos-alimentares/aplicacao/servico-portal-restricoes.ts:132` e `:141`; `octaclin-backend/src/modulos/planos-alimentares/apresentacao/controlador-portal-restricoes-paciente.ts:77`.

O resumo entregue pelo backend inclui `gravidade`, os valores crus de `natureza`/`subtipoClinico` e, quando presente, `alvo.id`. O teste sintético existente em `projecao-portal-restricoes.spec.ts:22` passou e exige explicitamente `gravidade: 'grave'` e o ID de catálogo na projeção. O serviço devolve essa projeção no resumo autenticado. A Web reconstrói uma resposta reduzida em `octaclin-web/lib/restricoes-portal.ts:102`, portanto o achado está na fronteira do backend. Não foi executada chamada em ambiente externo.

Um paciente ou representante legitimamente autorizado à ficha recebe nessa fronteira dados de avaliação clínica que o briefing exclui da projeção. O caso não indicou acesso entre carteiras ou tenants. Os IDs operacionais do registro e do pedido têm uso no fluxo de correção/cancelamento e não foram classificados como vazamento por si. A decisão Q-E permanece a mesma. A correção mínima é reduzir o contrato do resumo no backend, preservar somente as chaves de apresentação e os identificadores necessários e fazer o teste da resposta HTTP negar gravidade e identificadores de catálogo.

### P2 · R4-F06-04 — a autorização de equipe não exclui ficha eliminada

**Local:** `octaclin-backend/src/modulos/planos-alimentares/aplicacao/autorizacao-restricao-clinica.ts:20`, `autorizacao-pendencia-restricao.ts:39` no mesmo diretório e `octaclin-backend/src/modulos/profissionais/aplicacao/servico-delegacoes-carteira.ts:228`.

Na eliminação, `octaclin-backend/src/modulos/pacientes/aplicacao/servico-pacientes.ts:529–541` marca `DELETED` e revoga representações. O caminho preserva o responsável e não arquiva a ficha. As três consultas de autorização de equipe acima verificam `arquivadoEm`, mas não o estado de eliminação. A lista da carteira e o portal excluem explicitamente `DELETED` (`servico-pendencias-carteira-restricoes.ts:33`; `autorizacao-paciente-portal.ts:23–26`). Pelo encadeamento estático, se a ficha eliminada permanecer não arquivada e vinculada ao mesmo profissional, o acesso por ID ainda pode passar na equipe, inclusive para ler restrições existentes ou registrar nova pendência quando os demais requisitos forem satisfeitos. Não executei essa transição em uma instância e não inferi eliminação ou exposição em produção.

O impacto é acesso residual dentro da própria carteira após a alteração do ciclo de vida. A correção mínima é exigir o estado elegível no mesmo SELECT com lock que prova a ficha, incluindo o caminho de delegação. Cobrir uma ficha sintética `DELETED`, não arquivada e ainda vinculada, e preservar o comportamento definido para `RETENTION_HELD`.

### P3 · R4-F06-02 — validação estrita de chaves especiais após transformação

**Local:** `octaclin-backend/src/infraestrutura/http/pipe-validacao-http.ts:3`; `octaclin-backend/src/modulos/planos-alimentares/apresentacao/controlador-planos-alimentares.ts:111`; `octaclin-backend/src/modulos/planos-alimentares/aplicacao/dtos-cenarios-rascunho.ts:26`.

É a extensão de R4-01, sem recontar a rota de aplicar. A inspeção da implementação mostra que o pipe remove chaves especiais antes dos validadores de DTO. Em comparar, o validador manual rejeita chaves extras no envelope, alternativa e operação, e `contexto-confirmado-registro.ts:14` exige exatamente sete confirmações. Esses controles recebem o objeto já transformado no HTTP. `dtos-cenarios-rascunho.spec.ts:41` testa `__proto__` diretamente no validador; `:108` usa o pipe real para formatos de opt-in, sem exercício dessas chaves.

Inventário por ponto de entrada, por inspeção de código, sem nova sondagem de vulnerabilidade:

| Família | Alcance do pipe | Evidência de teste |
| --- | --- | --- |
| Restrições clínicas e colaborador | DTOs de registro, consulta, revisão, decisão e reconfirmação passam pela transformação. Registro valida o conteúdo depois. Rotas de corpo `unknown` tomam o caminho manual. | `controlador-restricoes-clinicas.http.spec.ts:72` e testes JWT usam o pipe. `servico-confirmacao-restricao.spec.ts:104` cobre getter direto no serviço. `reconfirmacao-restricao.spec.ts:71` exercita o domínio diretamente. |
| Portal | Registro e criação de pedido usam DTO. Resumo, listar e cancelar usam `unknown` e checagem de corpo vazio. | `controlador-portal-restricoes-paciente.jwt.http.spec.ts:71` instala o pipe. `servico-portal-restricoes.pedidos.spec.ts` exercita o serviço diretamente. |
| Delegação e representação | Conceder, buscar candidato e registrar representante usam DTO. Listar/revogar e listar candidatos de delegação recebem `unknown`. | `controlador-representantes-paciente.jwt.http.spec.ts:72` instala o pipe. `servico-delegacoes-carteira.spec.ts` e `servico-vinculos-representacao.spec.ts` exercitam os serviços diretamente. |
| Conferência | Consulta usa corpo `unknown`, com validação de objeto vazio. A publicação passa por `PublicacaoPlanoDto` em `controlador-planos-alimentares.ts:305`. | `controlador-conferencia-restricoes.jwt.http.spec.ts:69` instala o pipe. `conferencia-restricoes-publicacao.spec.ts` exercita a regra diretamente. |

O impacto observado é a divergência entre rejeitar e descartar campos. A correção sugerida é verificar a forma antes da transformação somente nas fronteiras cujo contrato exige a rejeição, manter as proteções do framework e cobrir o caminho HTTP no teste. Os pontos com `unknown` não devem ser considerados atingidos pelo mecanismo apenas por compartilharem um controlador.

### P3 · R4-F06-03 — comparar cenários delega o contrato do corpo ao backend

**Local:** `octaclin-web/app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/cenarios/route.ts:12`; `octaclin-web/app/api/pacientes/[id]/planos-alimentares/_proxy.ts:21`; `octaclin-backend/src/modulos/planos-alimentares/aplicacao/dtos-cenarios-rascunho.ts:65`.

O proxy limita e encaminha o corpo sem validar suas chaves. Assim, ao contrário do proxy de restrições, a comparação não recusa `tenantId` e `pacienteId` no BFF. A requisição chega ao backend, onde o DTO/validador recusa os campos comuns extras. O teste BFF M12 em `octaclin-web/scripts/planos-alimentares-bff.spec.ts:1554` verifica o encaminhamento do corpo. O tenant continua vindo da credencial. Se H1 exigir 400 na borda, validar o envelope nessa rota e manter a validação do backend.

## A · Tenancy, RLS e migrations

| Propriedade | Resultado | Evidência |
| --- | --- | --- |
| ENABLE/FORCE, políticas por tenant, runtime sem owner/BYPASSRLS | PASS | 1083 `:336`, 1084 `:37`, 1085 `:8`; 1086 cria índice em tabela existente. CI provisiona role de demonstração sem owner e sem BYPASSRLS e executa testes de isolamento. |
| Unicidade com tenant | PASS | 1084 `:33`, 1085 `:48` e `:74`, 1086 `:24`. A conta única cobre todo `usuario_id` não nulo, inclusive ficha arquivada. |
| Rollback | PASS | 1083 `:369`, 1084 `:74`, 1085 `:157` exigem transação/READ COMMITTED, configuram RLS para falhar fechado e travam tabelas antes de contar; 1086 `:27` remove o índice. |
| Conteúdo cifrado, índices, erros e auditoria | PASS no caminho inspecionado | Índices usam IDs, estado/chaves e não o texto clínico. Codec vincula cifra ao contexto; audit logs operacionais usam metadados mínimos. Produção e logs de provedor ficaram fora do escopo. A projeção funcional é tratada em C2. |

## B · Autorização das restrições

| Propriedade | Resultado | Evidência |
| --- | --- | --- |
| Concessão ativa em mutações e revogação concorrente | PASS | `PA/aplicacao/autorizacao-restricao-clinica.ts:13`; concessão e conta lidas sob lock em `servico-concessoes-permissao.ts:49`; `RLS:904`, `:2679` e teste de revogação concorrente em `servico-concessoes-permissao.integracao.spec.ts:136`. |
| Collaborator registra e lê por autoria | PASS | `PA/aplicacao/autorizacao-pendencia-restricao.ts:18`, `servico-leitura-restricao.ts:48` e `RLS:2765`. Autor é filtro antes de decifrar. |
| Professional com/sem concessão | PASS no contrato efetivo | `servico-leitura-restricao.ts` alterna autoria/completo após provar carteira. Em FOOD06 a delegação implementada é para Collaborator ativo, que continua no escopo de autoria. |
| Falha de escopo uniforme | FAIL parcial | Tenant, carteira e autoria fora do escopo recebem negativa uniforme. Os controles da equipe não excluem `DELETED` (R4-F06-04). Conflitos de integridade em um recurso autorizado seguem 409. |
| CAS, idempotência e tetos | PASS no contrato versionado, divergência no briefing | Revisões comparam estado/revisão e resultado do update. Repetições exatas de comandos com chave retornam o recibo sem segunda escrita (`servico-registro-pendencia-restricao.ts:49`; `servico-reconfirmacao-restricao.ts:116`). Limites de 200 e de 50 abertos geram 409. Listagem de 100 é um recorte previsto e sinalizado na Web, não um erro 409 (`tasks/food06-p3-plano.md:31`). |
| Transição da avaliação e corrida com declaração de ausência | PASS por inspeção e testes de regras | `servico-reconfirmacao-restricao.ts:112–189` toma lock do paciente antes de validar histórico e atualizar revisão; confirmação e registro usam a mesma linha para serializar o estado relevante. Não atribuí prova de uma corrida PostgreSQL específica além dos cenários identificados. |
| Flag desligada bloqueia rotas clínicas | PASS com exceção prevista | Guardas nos controladores antes dos serviços. Disponibilidade devolve `habilitada: false` sem conteúdo clínico (`controlador-disponibilidade-restricoes.ts:22`). |

## C · Portal e representação

| Propriedade | Resultado | Evidência |
| --- | --- | --- |
| Conta própria ou vínculo vigente sob lock | PASS | `PA/aplicacao/autorizacao-paciente-portal.ts:19–38`; `RLS:2933` e `:2998–3010` cobrem revogação nos dois sentidos da disputa. |
| Projeção mínima e janela de 30 dias | FAIL parcial | `RLS:3289` verifica a janela. Observação, justificativa da equipe e inativas não integram o resumo. Gravidade e metadados de catálogo integram a projeção do backend (R4-F06-01). |
| Autoria para texto e cancelamento | PASS | `servico-portal-restricoes.ts:108` e `:200–210`; `RLS:3152`; `octaclin-web/lib/textos-restricoes.ts:60–72`. |
| Busca exata com resposta uniforme e cota | PASS | `servico-vinculos-representacao.ts:136–176`; cota por ator e tenant, e-mail apenas no corpo, auditoria sem conteúdo, retorno nulo quando ausente/inelegível. `RLS:3068`. |

## D · Carteira e delegação

| Propriedade | Resultado | Evidência |
| --- | --- | --- |
| Somente titular; candidatos ativos e isolados | PASS no contrato P3-0b | `servico-delegacoes-carteira.ts:104`, `:134–197`; `RLS:3068`. O briefing diz nome/id, mas `tasks/food06-p3-0b-backend.md:5` e `:15` registram identificação aprovada por e-mail completo e ID para o titular. |
| Cascatas na transação mesmo com a flag desligada | PASS | `servico-usuarios-cliente.ts:366`, `servico-profissionais.ts:153`, `servico-pacientes.ts:445`, `:532`, `:581`; RLS nos blocos P2d verifica revogações e preservação do histórico. Arquivamento/eliminação de paciente revoga vínculos da ficha; delegação da carteira é relação entre profissionais e colaboradores. |
| Revogação prevalece para requisição que ainda não tomou o lock | PASS para delegação revogada | `servico-delegacoes-carteira.ts:212–229`; `RLS:2854–2866` testa operação primeiro e revogação primeiro. A elegibilidade da ficha eliminada tem ressalva separada em R4-F06-04. |

## E · Conferência na publicação

| Propriedade | Resultado | Evidência |
| --- | --- | --- |
| Impressão atual sob lock e conflito antes de publicar | PASS | `PA/aplicacao/servico-planos-alimentares.ts:1743–1780`; `conferencia-restricoes-publicacao.ts:77` e unidade de publicação `:1637`. A exigência de impressão aplica-se quando há clínica vigente ou uma impressão foi enviada, conforme P4-2. |
| Restrição clínica invisível bloqueia sem expor conteúdo | PASS | `conferencia-restricoes-publicacao.ts:53–85` projeta por autoria/concessão e usa aviso fixo. |
| Confirmação concorrente × publicação em PostgreSQL | SKIPPED para a prova específica | Os dois caminhos serializam no paciente por inspeção. A suíte consultada contém RLS das restrições, mas não localizei teste que execute os dois writers dessa disputa. A prova unitária não substitui o gate PostgreSQL solicitado. |
| Conferência humana sem alegação de segurança/compatibilidade | PASS | `conferencia-restricoes-publicacao.ts:16` e `octaclin-web/lib/textos-conferencia-restricoes.ts`. A regra confere presença e impressão da lista. |

## F · Comparação de cenários do rascunho

| Propriedade | Resultado | Evidência |
| --- | --- | --- |
| Comparação sem gravação, materialização ou avanço de revisão | PASS | `servico-planos-alimentares.ts:246–281` prepara cópias na transação de leitura lógica, sem chamar o writer; `RLS:5270` compara estado persistido. |
| Limites de cenários/operações e confirmação estrita | FAIL parcial | DTO aplica 1–3 alternativas e 1–4 operações, com formato e duplicatas validados. Chaves especiais chegam sanitizadas aos validadores HTTP (R4-F06-02). |

## G · Referências DRI em cenários

| Propriedade | Resultado | Evidência |
| --- | --- | --- |
| 1. Papel, permissão, escopo e revisões antes de ler nascimento | PASS | `servico-planos-alimentares.ts:246–263`, `:303–313`; `RLS:5286` e unidade `:584`. |
| 2. Nascimento, data, idade e elegibilidade pertencem ao servidor | PASS para os dados | `contexto-confirmado-registro.ts:9–38`; testes negativos no pipe real em `dtos-cenarios-rascunho.spec.ts:108–121`. R4-F06-02 cobre a ressalva de chaves especiais descartadas. |
| 3. Resposta/erros, 500 do comparador e 422 de precisão | PASS | `servico-planos-alimentares.ts:267–295`, `:497`; testes canário e distinção de falha em `servico-planos-alimentares.spec.ts:568` e `:623`. O valor de referência pode indicar faixa etária, limitação já registrada. |
| 4. Opt-in preserva cálculo, diferenças, fingerprint e aplicação | PASS | Unidade em `servico-planos-alimentares.spec.ts:568–613`; opt-in fica fora do DTO de aplicar. |
| 5. Ordem dos locks | PASS por inspeção | Paciente → plano → rascunho → configuração de tenant; `contexto-confirmado-registro.ts:30` e `timezone-clinico.ts:23` (`FOR SHARE`). A suíte L5 prova escopo e leitura em PostgreSQL, sem constituir teste universal de deadlock. |
| L5b e itens 6–10 | SKIPPED | O briefing L5 versionado no SHA tem cinco itens. Em `main`, o cliente M12 envia a comparação sem opt-in e espera `referencias_nao_habilitadas`. A L5b está na PR #673 aberta, fora do SHA e da revisão restrita à `main`. |

## H · BFF e navegador

| Propriedade | Resultado | Evidência |
| --- | --- | --- |
| Sessão, permissão, Origin e corpo | FAIL parcial | `restricoes-bff-comum.ts:85–99`, `middleware.ts:105`, testes `test:authz`. A comparação usa proxy genérico e deixa a rejeição de chaves extras para o backend (R4-F06-03). |
| Erro sem repassar corpo | PASS | `restricoes-bff-comum.ts:98` cancela corpo de erro; `_proxy.ts:38–45` usa texto fixo ou de catálogo após leitura limitada. Os testes usam canários sintéticos. |
| Cache privado e armazenamento | PASS com ressalva de cabeçalho | Rotas usam `private, no-store`; a resposta de Origin hostil do middleware usa `no-store`, com o mesmo efeito de impedir armazenamento. `public/sw.js:25–41` guarda apenas recursos públicos previstos. Sem armazenamento clínico persistente identificado nos módulos de restrição/cenários inspecionados. Telemetria de ambiente não foi medida. |
| Flag Web | PASS no contrato efetivo | `restricoes-bff-comum.ts:86` retorna 404 antes do backend para os proxies sob a flag. Rotas de disponibilidade retornam estado falso sem consultar backend quando a Web está desligada. Cenários têm contrato independente da flag de restrições. |
| BFF sem autorização clínica própria | PASS | Permissões grossas e sessão no BFF, autorização clínica por papel, carteira, concessão e vínculo no backend. A revisão inspecionou as famílias de 34 rotas por proxy compartilhado e seus testes, sem navegar em ambiente implantado. |

## Gates e limites

| Gate | Resultado | Evidência |
| --- | --- | --- |
| Backend Jest FOOD06 | PASS | 45 suítes, **1.109/1.109** testes. Inclui serviços, domínio, guardas, HTTP, DTOs e unidade de migrations. |
| `pnpm typecheck` e `pnpm build` | PASS | Backend em Node 22.16.0, pnpm 11.25.0; build verificou `dist/main.js`. |
| PostgreSQL local | SKIPPED | Docker não disponível nesta sessão. |
| PostgreSQL/Testcontainers na CI | PASS | Log da etapa consultado diretamente no [job Backend NestJS do SHA auditado](https://github.com/octanutri-clin/octaclin/actions/runs/48116637340/job/147655857005), **404/404**, 15 suítes. Cobertura E3 permanece pendente. |
| BFF restrições, planos alimentares e authz | PASS | `pnpm test:restricoes:bff`, `pnpm test:planos-alimentares:bff` e `pnpm test:authz`; detalhes no JSON. |
| Deploy, ambiente clínico, teste com pessoas | NA | Fora do escopo. ATV-1 a ATV-8 seguem seus gates próprios. |

Para rodar o BFF no Windows, os dois arquivos que o gerador compara byte a byte foram temporariamente materializados em LF a partir do próprio commit e restaurados depois. Nenhuma alteração de produto, publicação externa ou conexão a banco de aplicação foi realizada. O parecer cobre os controles técnicos indicados neste documento e não fecha o ATV-9 integralmente.
