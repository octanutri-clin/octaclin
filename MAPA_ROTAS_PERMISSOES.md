# OctaClin - Mapa de rotas e permissoes

Atualizado durante a Fase 218. Este arquivo documenta o estado atual de papeis, permissoes e rotas para evitar regressao ao refinar autorizacao.

## Papeis

| Papel | Destino inicial | Escopo | Uso atual |
| --- | --- | --- | --- |
| `SuperAdmin` | `/dashboard` | `tenant_total` | Operacao/admin interno e acesso total operacional |
| `Professional` | `/dashboard` | `pacientes_responsaveis` | Profissional clinico |
| `Collaborator` | `/dashboard` | `operacional_delegado` | Colaborador operacional |
| `Patient` | `/portal` | `proprio_paciente` | Paciente no portal |
| `Client` | `/cliente` | `conta_cliente` | Gestor da conta SaaS |

## Permissoes atuais por papel

### Client

- `cliente.acessar`
- `cliente.assinatura.ler`
- `cliente.usuarios.ler`
- `cliente.usuarios.convidar`
- `cliente.usuarios.desativar`
- `cliente.convites.gerenciar`
- `cliente.configuracoes.gerenciar`
- `agenda.financeiro.ler`

### Patient

- `portal.acessar`
- `portal.agenda.ler_propria`
- `portal.questionarios.responder`
- `portal.comunicacoes.ler_proprias`
- `portal.materiais.ler`
- `portal.perfil.gerenciar`

### Collaborator

- `console.acessar`
- `dashboard.ler`
- `pacientes.listar`
- `pacientes.ler`
- `questionarios.ler`
- `agenda.consultas.ler`
- `agenda.consultas.criar`
- `comunicacoes.mensagens.ler`
- `comunicacoes.mensagens.enviar`
- `materiais.ler`

### Professional

Inclui permissoes de `Collaborator` e adiciona:

- `pacientes.gerenciar`
- `questionarios.gerenciar`
- `profissionais.ler`
- `comunicacoes.canais.gerenciar`
- `comunicacoes.templates.gerenciar`
- `automacoes.gerenciar`
- `ia.executar`
- `mobile.operar`
- `gamificacao.gerenciar`
- `materiais.gerenciar`
- `agenda.financeiro.ler`

### SuperAdmin

Inclui permissoes de `Professional` e adiciona:

- `operacoes.auditoria.ler`
- `operacoes.outbox.reprocessar`
- `profissionais.gerenciar`

## Rotas web principais

### FOOD04 — biblioteca de grupos de substituições

Capacidades adicionais: `grupos_substituicoes.compartilhar` para Professional
(e SuperAdmin por herança) e `grupos_substituicoes.administrar` para
Client/SuperAdmin. Compartilhar exige também identidade profissional própria;
a capacidade administrativa não concede acesso ao prontuário nem a grupos pessoais.

Prefixos backend `/planos-alimentares/`; BFF `/api/planos-alimentares/`.
Todas as rotas abaixo exigem sessão e devolvem `private, no-store`.

| Sufixo / método em ambos os prefixos | Papel | Permissão e escopo autoritativo |
| --- | --- | --- |
| `grupos-substituicoes/consulta` POST; `grupos-substituicoes/:id` GET | Professional | `planos_alimentares.ler`; próprios pessoais ou compartilhados do tenant |
| `grupos-substituicoes` POST | Professional | `planos_alimentares.gerenciar`; pessoal padrão, clínica requer compartilhar |
| `grupos-substituicoes/:id` PATCH | Professional | Gerenciar + criador; CAS; promoção requer compartilhar |
| `grupos-substituicoes/:id/duplicar` POST | Professional | Gerenciar + acesso à origem; cópia pessoal padrão e idempotente |
| `grupos-substituicoes/:id/favorito` POST/DELETE | Professional | Gerenciar + acesso ao grupo; favorito individual |
| `grupos-substituicoes-administracao/consulta` POST; `grupos-substituicoes-administracao/:id` GET/PATCH | Client, SuperAdmin | Administrar; somente compartilhados do tenant; PATCH com CAS |
| `grupos-substituicoes-administracao/alimentos/consulta` POST | Client, SuperAdmin | Administrar; catálogo ativo/aprovado ou custom ativo compartilhado; nunca custom pessoal |

Aplicação não possui segundo endpoint de gravação clínica: a intenção limitada
`origemGrupo` passa pelo save editorial existente, que revalida paciente,
carteira, rascunho, grupo e fonte na mesma transação. Proveniência completa fica
no snapshot cifrado; respostas factuais selecionam explicitamente os campos.
Nenhuma rota aceita tenant ou profissional arbitrário no corpo.

| Rota web | Perfil esperado | Permissao de menu/uso |
| --- | --- | --- |
| `/login` | Publica | N/A |
| `/esqueci-senha` | Publica | N/A |
| `/recuperar-senha` | Publica com token | N/A |
| `/primeiro-acesso` | Publica com token de paciente | N/A |
| `/formularios/[token]` | Publica com token | N/A |
| `/dashboard` | SuperAdmin, Professional, Collaborator | `dashboard.ler` |
| `/agenda` | SuperAdmin, Professional, Collaborator | `agenda.consultas.ler` |
| `/pacientes` | SuperAdmin, Professional, Collaborator | `pacientes.listar` |
| `/pacientes/[id]` | SuperAdmin, Professional, Collaborator | `pacientes.ler` |
| `/profissionais` | SuperAdmin, Professional | `profissionais.ler` |
| `/questionarios` | SuperAdmin, Professional, Collaborator | `questionarios.ler` |
| `/comunicacoes` | SuperAdmin, Professional, Collaborator | `comunicacoes.mensagens.ler` |
| `/automacoes` | SuperAdmin, Professional | `automacoes.gerenciar` |
| `/ia` | SuperAdmin, Professional | `ia.executar` |
| `/mobile` | Redireciona para `/operacoes`; APIs preservadas para Patient, Professional e SuperAdmin | `mobile.operar` |
| `/gamificacao` | SuperAdmin, Professional | `gamificacao.gerenciar` |
| `/operacoes` | SuperAdmin | `operacoes.auditoria.ler` |
| `/portal` | Patient | `portal.acessar` |
| `/portal/agenda` | Patient | `portal.acessar` |
| `/portal/checkins` | Patient | `portal.acessar` |
| `/portal/plano` | Patient | `portal.acessar` |
| `/portal/formularios` | Patient | `portal.acessar` |
| `/portal/mensagens` | Patient | `portal.acessar` |
| `/portal/perfil` | Patient | `portal.acessar` |
| `/portal/privacidade` | Patient | `portal.acessar` |
| `/portal/mais` | Patient | `portal.acessar` |
| `/cliente` | Client | `cliente.acessar` |

As rotas `/ia` e `/gamificacao` ficam no grupo `Ferramentas` do menu do
console e tambem na paleta de comandos. O resumo financeiro proprio fica dentro
de `/agenda`, condicionado a `agenda.financeiro.ler`; para `Professional`, a
interface nao renderiza a quebra `Por profissional`. Rotas clinicas internas ao
prontuario continuam agrupadas em `/pacientes/[id]`, em vez de ocupar a
navegacao principal.

## Controllers backend principais

| Controller | Prefixo | Papeis atuais |
| --- | --- | --- |
| Auth | `/auth` | Publico/autenticado conforme rota |
| Health | `/health` | Publico |
| Cliente | `/cliente` | `Client` + permissoes `cliente.*` por acao |
| Gestao de integracoes | `/cliente/integracoes` | `Client` + `cliente.configuracoes.gerenciar` |
| API publica | `/v1` | Chave do tenant + escopo exigido por operacao |
| Portal paciente | `/portal` | `Patient` |
| Pacientes | `/pacientes` | `SuperAdmin`, `Professional`, `Collaborator` + `pacientes.listar`/`pacientes.ler`/`pacientes.gerenciar` |
| Convites paciente | `/pacientes/.../convites-acesso` | `SuperAdmin`, `Professional`, `Collaborator` para criacao; publico para ativacao |
| Profissionais | `/profissionais` | `SuperAdmin`, `Professional` + `profissionais.ler`; mutacoes com `profissionais.gerenciar` |
| Questionarios | `/questionarios`, `/categorias-pergunta`, `/agendamentos-questionario` | `SuperAdmin`, `Professional`, `Collaborator` + `questionarios.ler`/`questionarios.gerenciar` |
| Formularios publicos | `/formularios` | Publico com token |
| Agenda | `/agenda` | `SuperAdmin`, `Professional`, `Collaborator` + `agenda.consultas.ler`/`agenda.consultas.criar` |
| Financeiro da agenda | `/agenda` (pagamento, recebimentos, pacotes) | Pagamento e pacotes: `SuperAdmin`, `Professional`, `Collaborator` + `agenda.consultas.criar`. Recebimentos: `SuperAdmin`, `Professional`, `Client` + `agenda.financeiro.ler` |
| Comunicacoes | `/comunicacoes` | `SuperAdmin`, `Professional`, `Collaborator` + permissoes de mensagens/canais/templates |
| Notificacoes | `/notificacoes` | `SuperAdmin`, `Professional`, `Collaborator` + `console.acessar`; cada usuario le e marca apenas as proprias, pelo `usuarioId` do JWT |
| Materiais | `/materiais` | `SuperAdmin`, `Professional`, `Collaborator` + `materiais.ler`/`materiais.gerenciar` |
| Planos alimentares | `/pacientes/:pacienteId/planos-alimentares`, `/pacientes/:pacienteId/planos-alimentares/:planoId/versoes/:numero`, `/planos-alimentares/alimentos`, `/planos-alimentares/modelos` | `SuperAdmin`, `Professional` + `planos_alimentares.ler`/`planos_alimentares.gerenciar`; Professional limitado a propria carteira |
| Webhook WhatsApp | `/comunicacoes/webhooks/whatsapp` | Publico validado por token/assinatura |
| Automacoes | `/automacoes` | `SuperAdmin`, `Professional` + `automacoes.gerenciar` |
| IA | `/ia` | `SuperAdmin`, `Professional` + `ia.executar` |
| Mobile | `/mobile` | Redireciona para Operacoes; backend permite `SuperAdmin`, `Professional` e `Patient` com escopo proprio |
| Gamificacao | `/gamificacao` | `SuperAdmin`, `Professional` + `gamificacao.gerenciar` |
| Operacoes | `/operacoes` | `SuperAdmin`. Inclui `GET /operacoes/providers` (PR 51), que relata o menor privilegio dos providers medido no processo real. Nao tem rota BFF: e consumido pelo proprietario na coleta de evidencia, e fica fora de `/health/detalhado` porque aquele endpoint e publico |

## Rotas BFF sensiveis recentes

| BFF | Backend | Observacao |
| --- | --- | --- |
| `/api/cliente/resumo` | `/cliente/resumo` | Resumo real da conta do cliente |
| `/api/cliente/auditoria` | `/cliente/auditoria` | GET exige papel exato `Client` no backend e `cliente.acessar` nas duas bordas; tenant do JWT; somente data, usuario opaco do tenant, acao e tipo; filtros exatos/paginacao, sem exportacao ou metadados; `private, no-store` |
| `/api/cliente/assinatura/interesse` | `/cliente/assinatura/interesse` | POST exige `cliente.assinatura.ler`; registra solicitacao comercial manual de upgrade/revisao |
| `/api/cliente/configuracoes` | `/cliente/configuracoes` | GET/PATCH exigem `cliente.configuracoes.gerenciar` |
| `/api/cliente/integracoes/*` | `/cliente/integracoes/*` | GET/POST/DELETE exigem `Client` e `cliente.configuracoes.gerenciar`; permite gerir chaves, webhooks e entregas sem devolver hashes ou segredos persistidos |
| `/api/cliente/perfil-empresa` | `/cliente/perfil-empresa` | GET/PATCH exigem `cliente.configuracoes.gerenciar`; PATCH audita `cliente.perfil_empresa.atualizar` |
| `/api/cliente/usuarios` | `/cliente/usuarios` | GET exige `cliente.usuarios.ler`; POST exige `cliente.usuarios.convidar` |
| `/api/cliente/usuarios/[id]` | `/cliente/usuarios/:id` | DELETE exige `cliente.usuarios.desativar` |
| `/api/cliente/usuarios/convites` | `/cliente/usuarios/convites` | GET exige `cliente.convites.gerenciar` |
| `/api/cliente/usuarios/convites/historico` | `/cliente/usuarios/convites/historico` | GET exige `cliente.convites.gerenciar` |
| `/api/cliente/usuarios/convites/historico/exportar.csv` | `/cliente/usuarios/convites/historico/exportar.csv` | GET exige `cliente.convites.gerenciar` |
| `/api/cliente/usuarios/[id]/convite/reenvio` | `/cliente/usuarios/:id/convite/reenvio` | POST exige `cliente.convites.gerenciar` |
| `/api/cliente/usuarios/[id]/convite` | `/cliente/usuarios/:id/convite` | DELETE exige `cliente.convites.gerenciar` |
| `/api/operacoes/assinaturas/solicitacoes` | `/operacoes/assinaturas/solicitacoes` | GET exige `SuperAdmin`; lista solicitacoes comerciais pendentes/concluidas |
| `/api/operacoes/assinaturas/plano` | `/operacoes/assinaturas/plano` | POST exige `SuperAdmin`; aplica plano manualmente no tenant atual |
| `/api/agenda/consultas` | `/agenda/consultas` | GET exige `agenda.consultas.ler`; POST exige `agenda.consultas.criar`; cria consulta, valida conflito e sincroniza Google quando configurado |
| `/api/agenda/consultas/[consultaId]` | `/agenda/consultas/:consultaId` | PATCH/DELETE exigem `agenda.consultas.criar`; remarcam/cancelam consulta e sincronizam Google quando configurado |
| `/api/agenda/consultas/[consultaId]/pagamento` | `/agenda/consultas/:consultaId/pagamento` | POST exige `agenda.consultas.criar`; registra valor, forma e status de pagamento; recusa consulta cancelada e consulta de pacote; backend audita |
| `/api/agenda/financeiro/recebimentos` | `/agenda/financeiro/recebimentos` | GET exige `agenda.financeiro.ler` (`SuperAdmin`, `Professional`, `Client`); fecha o periodo com recebido, pendente e quebra por profissional; `Professional` so ve o proprio escopo; backend audita a leitura |
| `/api/agenda/pacotes` | `/agenda/pacotes` | GET exige `agenda.consultas.ler`; POST exige `agenda.consultas.criar`; lista e cria pacotes de sessao do paciente |
| `/api/agenda/pacotes/[pacoteId]` | `/agenda/pacotes/:pacoteId` | DELETE exige `agenda.consultas.criar`; cancela o pacote sem apagar historico |
| `/api/agenda/tipos-atendimento` | `/agenda/tipos-atendimento` | GET exige `agenda.consultas.ler`; POST exige `agenda.consultas.criar`. PB-18 (Fase 276): catalogo de tipos de atendimento por tenant (nome + duracao), fonte reutilizavel da duracao ao rotacionar o link publico de agendamento |
| `/api/agenda/tipos-atendimento/[tipoId]` | `/agenda/tipos-atendimento/:tipoId` | DELETE exige `agenda.consultas.criar`; arquiva (`ativo = false`), nao apaga; tipo de outro tenant responde 404, nao 403 |
| `/api/agenda/expediente` | `/agenda/expediente` | GET exige `agenda.consultas.ler`; PUT exige `agenda.consultas.criar`. PB-18 (Fase 276): jornada semanal por profissional; `Professional` sempre le/escreve a propria (resolvida pelo JWT, `profissionalId` do corpo/query ignorado); `SuperAdmin`/`Collaborator` informam `profissionalId` explicito. PUT substitui todas as faixas do profissional numa transacao |
| `/api/notificacoes` | `/notificacoes` | GET exige `console.acessar`; devolve contador de nao lidas e as ultimas notificacoes do proprio usuario; o filtro e o `usuarioId` do JWT, nunca um id de requisicao |
| `/api/notificacoes/lidas` | `/notificacoes/lidas` | POST exige `console.acessar`; marca as proprias notificacoes como lidas (todas quando o corpo nao traz ids); id de outro usuario nao e alcancado pelo update |
| `/api/pacientes/[id]/prontuario` | `/pacientes/:id/prontuario` | GET exige sessao operacional com `pacientes.ler`; backend audita leitura sensivel do prontuario |
| `/api/pacientes/[id]/evolucoes` | `/pacientes/:id/evolucoes` | GET exige `pacientes.ler`; POST exige `pacientes.gerenciar`; backend audita listagem e criacao de anotacoes privadas |
| `/api/pacientes/[id]/consultas-recentes` | `/pacientes/:id/consultas-recentes` | GET exige `pacientes.ler`; PB-24 (Fase 275): alimenta o seletor opcional "Vincular a consulta" nas telas de evolucao, avaliacao antropometrica, conduta terapeutica e exame laboratorial; sem dado clinico, so titulo/data/status; backend audita a leitura |
| `/api/pacientes/[id]/tarefas-acompanhamento` | `/pacientes/:id/tarefas-acompanhamento` | GET exige `pacientes.ler`; POST exige `pacientes.gerenciar`; backend audita listagem e prescricao de tarefas |
| `/api/pacientes/[id]/tarefas-acompanhamento/[tarefaId]` | `/pacientes/:id/tarefas-acompanhamento/:tarefaId` | PATCH exige `pacientes.gerenciar`; backend audita alteracao de status da tarefa |
| `/api/pacientes/[id]/planos-alimentares` | `/pacientes/:id/planos-alimentares` | GET exige `planos_alimentares.ler`; POST exige `planos_alimentares.gerenciar`; backend fixa tenant e escopo do profissional pelo JWT |
| `/api/pacientes/[id]/planos-alimentares/[planoId]/*` | `/pacientes/:id/planos-alimentares/:planoId/*` | Rascunho, revisao, publicacao, nova versao e arquivamento exigem permissao especifica; publicacao audita e preserva snapshot imutavel |
| `/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/edicao` | `/pacientes/:id/planos-alimentares/:planoId/rascunho/edicao` | PUT exige sessão e `planos_alimentares.gerenciar`; tenant/carteira revalidados no backend; documento editorial cifrado, geração e revisão geral obrigatórias sob lock; pendências bloqueiam revisão/publicação e prévia; resposta privada/no-store; sem payload editorial no portal |
| `/api/pacientes/[id]/planos-alimentares/[planoId]/versoes/[numero]` | `/pacientes/:id/planos-alimentares/:planoId/versoes/:numero` | GET exige `planos_alimentares.ler`; entrega versao historica completa sob demanda apos revalidar o escopo do plano |
| `/api/pacientes/[id]/planos-alimentares/[planoId]/versoes/[numero]/apresentacao-paciente` | `/pacientes/:id/planos-alimentares/:planoId/versoes/:numero/apresentacao-paciente` | GET exige sessão e `planos_alimentares.ler`; backend revalida tenant/carteira/paciente/plano/versão sob locks e entrega somente projeção paciente; rascunho é prévia profissional, não publicação; resposta privada/no-store |
| `/api/pacientes/[id]/planos-alimentares/alimentos` | `/planos-alimentares/alimentos` | Busca autenticada e paginada do catalogo global, com filtro por fonte/versao/base; BFF encaminha somente parametros da allowlist; sem escrita HTTP e sem dado clinico no catalogo |
| `/api/planos-alimentares/alimentos` | `/planos-alimentares/alimentos` | GET exige `planos_alimentares.ler`; busca autenticada do catálogo para edição de modelos fora do contexto de paciente; encaminha somente `busca`, paginação e filtros de fonte/versão/base permitidos |
| `/api/planos-alimentares/alimentos/[alimentoId]/medidas-caseiras` | `/planos-alimentares/alimentos/:alimentoId/medidas-caseiras` | FOOD01: GET exige leitura; POST exige gestão. Backend exige `Professional` com vínculo ativo, resolve tenant pelo JWT e filtra pessoais próprias ou da clínica; corpo até 4 KiB no BFF, UUID e paginação allowlist; resposta privada/no-store |
| `/api/planos-alimentares/alimentos/[alimentoId]/medidas-caseiras/[medidaId]` | `/planos-alimentares/alimentos/:alimentoId/medidas-caseiras/:medidaId` | FOOD01: PATCH exige gestão e propriedade do criador, revisão esperada e vínculo ativo; não muda escopo nem reativa. IDs de outro escopo respondem 404; conflito 409 não é repetido automaticamente |
| `/api/planos-alimentares/alimentos-personalizados` e `/busca` | `/planos-alimentares/alimentos-personalizados` e `/busca` | FOOD02: GET/POST da biblioteca e POST de busca exigem respectivamente leitura/gestão; query allowlist, busca no corpo, respostas `private, no-store`, limites BFF 16 KiB; serviço resolve tenant e profissional pelo JWT |
| `/api/planos-alimentares/alimentos-personalizados/[alimentoId]` | `/planos-alimentares/alimentos-personalizados/:alimentoId` | FOOD02: GET exige leitura; PATCH exige gestão, revisão esperada e propriedade/escopo permitido; UUID validado; conflitos não são repetidos automaticamente; respostas `private, no-store` |
| `/api/planos-alimentares/alimentos-personalizados/[alimentoId]/medidas-caseiras` e `/[medidaId]` | `/planos-alimentares/alimentos-personalizados/:alimentoId/medidas-caseiras` e `/:medidaId` | FOOD02: GET exige leitura; POST/PATCH exigem gestão e propriedade do alimento/medida; UUID e paginação allowlist, corpo até 4 KiB no BFF e respostas `private, no-store`; autorização final, vínculo profissional e isolamento por tenant são revalidados pelo backend |
| `/api/portal/paciente/plano-alimentar/itens/[itemId]/escolha` | `/portal/paciente/plano-alimentar/itens/:itemId/escolha` | POST exige `Patient`; registra a troca escolhida pelo paciente como evento novo na trilha, sem tocar na versao publicada. O backend amarra o item ao paciente do JWT, recusa alternativa nao liberada e recusa versao que nao seja a publicacao atual; corpo sem `substituicaoId` registra o retorno ao alimento principal. Backend audita `portal.paciente.plano_alimentar.escolha_substituicao.registrar` |
| `/api/planos-alimentares/modelos` | `/planos-alimentares/modelos` | GET exige `planos_alimentares.ler`; POST exige `planos_alimentares.gerenciar`. Modelo nao pertence a paciente, entao a rota fica fora de `/pacientes/[id]`. Modelo `pessoal` so aparece para o profissional dono, com o filtro aplicado na consulta; `profissionalId` vindo do cliente e descartado pela allowlist |
| `/api/planos-alimentares/modelos/[modeloId]` | `/planos-alimentares/modelos/:modeloId` | GET exige `planos_alimentares.ler` e devolve as refeicoes mais os alimentos cuja fonte saiu do ar; PUT e DELETE exigem `planos_alimentares.gerenciar`. PUT exige versao esperada e cria revisao cifrada; DELETE arquiva. Modelo pessoal de outro profissional responde 404, nao 403, para nao confirmar que existe |
| `/api/planos-alimentares/modelos/[modeloId]/versoes` | `/planos-alimentares/modelos/:modeloId/versoes` | GET paginado exige `planos_alimentares.ler`; retorna metadados minimos sem conteudo claro da revisao |
| `/api/planos-alimentares/modelos/[modeloId]/versoes/[numero]` | `/planos-alimentares/modelos/:modeloId/versoes/:numero` | GET exige `planos_alimentares.ler`, valida escopo do modelo antes de abrir snapshot historico e alerta alimento inativo |
| `/api/planos-alimentares/modelos/[modeloId]/versoes/[numero]/restaurar` | `/planos-alimentares/modelos/:modeloId/versoes/:numero/restaurar` | POST exige `planos_alimentares.gerenciar` e versao atual esperada; restauracao cria revisao nova, preservando as anteriores |
| `/api/evolucoes/modelos` | `/evolucoes/modelos` | GET exige `pacientes.ler`; POST exige `pacientes.gerenciar`. Modelo de evolucao clinica nao pertence a paciente (e do profissional ou da clinica), mesma decisao do PB-13/PB-14: a rota fica fora de `/pacientes/[id]`. Sem endpoint de "aplicar" - o cliente le o modelo e o formulario pre-preenche localmente |
| `/api/evolucoes/modelos/[modeloId]` | `/evolucoes/modelos/:modeloId` | GET exige `pacientes.ler`; DELETE exige `pacientes.gerenciar` e arquiva. Modelo `pessoal` so aparece para o profissional dono, filtro aplicado na consulta; modelo pessoal de outro profissional responde 404, nao 403, para nao confirmar que existe |
| `/api/biblioteca-condutas` | `/biblioteca-condutas` | GET exige `pacientes.ler`; POST exige `pacientes.gerenciar`. Biblioteca sempre do tenant inteiro (sem separacao pessoal/clinica); `nome`/`conteudo` cifrados como a conduta terapeutica real, por isso sem busca textual server-side, so filtro por `tipo` (reaproveita o enum `TipoCondutaTerapeutica`) |
| `/api/biblioteca-condutas/[itemId]` | `/biblioteca-condutas/:itemId` | GET exige `pacientes.ler`; DELETE exige `pacientes.gerenciar` e arquiva |
| `/api/pacientes/exportar.csv` | `/pacientes/exportar.csv` | GET exige `pacientes.listar`; sai da mesma listagem com escopo por profissional, teto de 5000 linhas; backend audita a exportacao com o volume levado |
| `/api/pacientes/[id]/exportacao` | `/pacientes/:id/exportacao` | POST exige `pacientes.gerenciar`, papel `Professional` responsavel ou `SuperAdmin` e senha confirmada ha ate 5 minutos; devolve a ficha completa em ZIP, inclusive arquivada; restricoes alimentares saem para `SuperAdmin` ou para o profissional com a autorizacao propria; backend audita inicio e fim |
| `/api/pacientes/importar` | `/pacientes/importar` e `/pacientes/importar/previa` | POST exige `pacientes.gerenciar` (Collaborator nao importa); `?previa=1` valida sem gravar; Professional importa so para a propria carteira (responsavel do corpo ignorado); teto de 500 linhas e 1 MB; backend audita total/criados/duplicados/invalidos |
| `/api/agenda/consultas/exportar.csv` | `/agenda/consultas/exportar.csv` | GET exige `agenda.consultas.ler`; sai do feed com escopo e descarta bloqueio do Google; backend audita periodo e volume |
| `/api/questionarios/[id]/respostas/exportar.csv` | `/questionarios/:id/respostas/exportar.csv` | GET exige `questionarios.ler`; uma coluna por pergunta; questionario de outro profissional segue barrado pela mesma checagem da listagem; backend audita o volume |
| `/api/materiais` | `/materiais` | GET exige `materiais.ler`; POST exige `materiais.gerenciar`; backend audita criacao |
| `/api/materiais/pacientes/[pacienteId]` | `/materiais/pacientes/:pacienteId` | GET exige `materiais.ler` e `pacientes.ler`; POST exige `materiais.gerenciar` e `pacientes.gerenciar`; backend audita envio ao paciente |

## Resultado da Fase 95

- `Client` nao acessa rotinas clinicas.
- `Patient` continua isolado no portal.
- `Collaborator` atua como operador delegado: agenda, mensagens e leitura/listagem, sem gestao clinica avancada.
- `Professional` mantem gestao clinica completa.
- Backend tem `@Permissoes(...)` e `GuardaPermissoes`.
- BFF do cliente valida permissao antes de proxyar.
- Middleware web usa permissoes da sessao para bloquear rotas operacionais.
- UI esconde menus e acoes sem permissao.
- Pendente para fases futuras: testes negativos cross-tenant mais amplos nos modulos ainda nao cobertos.

## Regra de atualizacao

Sempre que uma rota, permissao ou papel mudar, atualizar este arquivo no mesmo commit da fase.

## Fase 313 — acompanhamento gestacional

Todas as rotas são privadas, sem cache. Tenant vem da sessão. Profissional usa
carteira atual; SuperAdmin/Collaborator seguem o escopo existente, com a permissão
específica. Client não acessa essas APIs clínicas.

| BFF | Backend | Método e autorização |
| --- | --- | --- |
| `/api/pacientes/[id]/gestacoes` | `/pacientes/:id/gestacoes` | GET `pacientes.ler`; POST `pacientes.gerenciar`, confirmação e UUID de replay |
| `/api/pacientes/[id]/gestacoes/[gestacaoId]` | `/pacientes/:id/gestacoes/:gestacaoId` | GET `pacientes.ler`, cursor por episódio |
| `/api/pacientes/[id]/gestacoes/[gestacaoId]/referencias` | `/pacientes/:id/gestacoes/:gestacaoId/referencias` | POST `pacientes.gerenciar`, confirmação/versão atual; referência imutável |
| `/api/pacientes/[id]/gestacoes/[gestacaoId]/encerrar` | `/pacientes/:id/gestacoes/:gestacaoId/encerrar` | POST `pacientes.gerenciar`, confirmação/versão |
| `/api/pacientes/[id]/gestacoes/[gestacaoId]/reabrir` | `/pacientes/:id/gestacoes/:gestacaoId/reabrir` | POST `pacientes.gerenciar`, confirmação/versão |
| `/api/pacientes/[id]/gestacoes/[gestacaoId]/compartilhamento` | `/pacientes/:id/gestacoes/:gestacaoId/compartilhamento` | PUT `pacientes.gerenciar`, confirmação de avaliações atuais/futuras e versão |
| `/api/portal/paciente/gestacoes` | `/portal/paciente/gestacoes` | GET Patient, vínculo único atual; convites genéricos sem conteúdo clínico |
| `/api/portal/paciente/gestacoes/[gestacaoId]` | `/portal/paciente/gestacoes/:gestacaoId` | GET Patient, vínculo + liberação + aceite vigente, revalidados em toda página |
| `/api/portal/paciente/gestacoes/[gestacaoId]/consentimento` | `/portal/paciente/gestacoes/:gestacaoId/consentimento` | PUT Patient, confirmação, termo, geração e versão; somente próprio aceite |

Avaliações continuam no endpoint existente. Novos fluxos enviam condição
explícita, UUID de replay e contexto gestacional; o backend preserva o snapshot
cifrado, confere divergência e bloqueia episódio encerrado/referência desatualizada.
Nenhum parâmetro do browser escolhe o paciente no portal. Vínculo ausente ou
ambíguo nega acesso.

## Fase 314 — acompanhamento pediátrico no console

| BFF | Backend | Contrato |
| --- | --- | --- |
| `/api/pacientes/[id]/acompanhamento-pediatrico` | `/pacientes/:id/acompanhamento-pediatrico` | GET `pacientes.ler`; UUID de paciente/cursor, limite 1–100, tenant da sessão e carteira atual revalidados; `private, no-store`; projeção de snapshots factuais e cursor por último registro examinado |
| `/api/pacientes/[id]/avaliacoes-antropometricas` (existente) | `/pacientes/:id/avaliacoes-antropometricas` (existente) | POST `pacientes.gerenciar`; contexto pediátrico confirmado e UUID de replay obrigatórios; resultado cifrado com quatro indicadores bloqueados; autorização antecede replay |

Reutiliza os papéis e guardas atuais de pacientes. Não adiciona permissões ou
rotas ao portal. Compartilhamento pediátrico é rejeitado no backend e excluído
das projeções legadas do portal. Protocolos clínicos não ratificados não são
ativáveis por payload, papel ou variável de ambiente.

## Piloto sintético318

Tela existente `/integracoes`: área explícita de revisão sintética. Não cria
rota pública nem usa contexto de paciente. BFF existente `POST /api/ia/rascunhos`
aceita ações fechadas piloto-catalogo/piloto-previa/piloto-gerar/piloto-definir-credencial;
exige Professional, ia.executar, pacientes.gerenciar, sessão e origem de mutação.

Backend autenticado `/ia/rascunhos/piloto`: GETcatalogo, POSTprevia, POSTgerar,
PUTcredencial. Os mesmos guards e revalidação interna318, SID vigente, flag
sintética e grant atual por tenant/ator/profissional. Nenhuma seleção de tenant,
pacienteId, texto livre, URL de provider ou fonte enviada pelo navegador.
Sem endpoint de confirmar/salvar em prontuário; remoção de chave mantém o caminho
individual318existente, disponível mesmo com gates desabilitados. Cadastro/chamada
sintéticos também exigem direitos próprios, desativados por padrão.

## FOOD06 P3 — restrições clínicas (atrás de flag)

**Estado:** todas as rotas abaixo existem na `main`, mas estão **atrás de flag e desligadas**. A web só mostra as telas com
`OCTACLIN_WEB_RESTRICOES_CLINICAS` igual a `true` literal (lida só no servidor, em
`octaclin-web/lib/server/funcionalidades-web-bff.ts`). O backend recusa tudo, exceto a disponibilidade, sem a flag
`restricoes.clinicas` do tenant (`GuardaFeatureFlag` → 403 genérico). A ativação segue bloqueada por ATV-1..9
(`tasks/food06-m11-restricoes-contrato-v3.md`). Mobile segue NO-GO.

Regras comuns:
- Todas as rotas de backend são `POST`, respondem 200 e `Cache-Control: private, no-store` (`FiltroRestricoesClinicas`, erro com
  mensagem fixa e sem eco). Os BFFs também respondem `private, no-store` e nunca repassam o corpo de erro do backend.
- O BFF exige sessão, `Origin` válido nas mutações e só a **permissão grossa** abaixo. Papel, concessão `restricoes.confirmar`,
  carteira, delegação e vínculo de representação são decididos pelo **backend**, sob lock e na transação.
- O tenant vem do JWT; `pacienteId` só no caminho. Corpo com `tenantId`, `pacienteId` ou campo fora da allowlist → 400 no BFF.
- Recurso inexistente e recurso de outro tenant, carteira ou paciente recebem a mesma resposta (403).

### Prontuário (Professional)

Controller `pacientes/:pacienteId/restricoes` (`@Papeis('Professional')`). BFF em `lib/server/restricoes-prontuario-bff.ts`
(também as solicitações): leitura exige `pacientes.ler`; escrita exige `pacientes.ler` + `pacientes.gerenciar`.

| BFF (`/api/...`) | Backend | Autorização no backend |
| --- | --- | --- |
| `pacientes/[id]/restricoes/listar` | `listar` | `pacientes.ler` e carteira; com concessão vê todas, sem concessão só as que registrou |
| `pacientes/[id]/restricoes/avaliacao` | `avaliacao/consultar` | `pacientes.ler` + concessão `restricoes.confirmar` e carteira; não cria avaliação |
| `pacientes/[id]/restricoes/avaliacao/iniciar` | `avaliacao/inicial` | `pacientes.ler` + `pacientes.gerenciar` + concessão e carteira |
| `pacientes/[id]/restricoes/registrar` | `registrar` | `pacientes.ler` + `pacientes.gerenciar`; registra pendente |
| `pacientes/[id]/restricoes/reconfirmar` | `reconfirmar` | idem + concessão `restricoes.confirmar`; CAS pela revisão |
| `pacientes/[id]/restricoes/[restricaoId]/{confirmar,rejeitar,inativar,reavaliar}` | `:restricaoId/{confirmar,rejeitar,inativar,reavaliar}` | idem + concessão `restricoes.confirmar`; CAS pela revisão |
| `pacientes/[id]/restricoes/solicitacoes/listar` | `solicitacoes/listar` | `pacientes.ler` + concessão e carteira; até 100 |
| `pacientes/[id]/restricoes/solicitacoes/[solicitacaoId]/iniciar-analise` | `solicitacoes/:solicitacaoId/iniciar-analise` | `pacientes.ler` + `pacientes.gerenciar` + concessão |
| `pacientes/[id]/restricoes/solicitacoes/[solicitacaoId]/decidir` | `solicitacoes/:solicitacaoId/decidir` | idem; resposta ao paciente e anotação interna em campos separados |

`consultar` (leitura individual) existe no backend, sem BFF.

### Prontuário (Collaborator)

Controller `colaborador/pacientes/:pacienteId/restricoes` (`@Papeis('Collaborator')`, `pacientes.ler`). Só com delegação vigente da
carteira; vê e registra só as próprias pendências; nunca confirma.

| BFF | Backend |
| --- | --- |
| `colaborador/pacientes/[id]/restricoes/listar` | `listar` |
| `colaborador/pacientes/[id]/restricoes/registrar` | `registrar` |

`consultar` existe no backend, sem BFF.

### Portal (Patient e representante)

Controllers `portal/restricoes` e `portal/pacientes/:pacienteId/restricoes` (`@Papeis('Patient')`, `portal.acessar`). O backend
prova que a conta é a do próprio paciente ou de um representante com vínculo vigente (`autorizarPacientePortal`). Página
`/portal/restricoes`. BFF em `lib/server/restricoes-portal-bff.ts` (`portal.acessar`).

| BFF | Backend | Observação |
| --- | --- | --- |
| `portal/paciente/restricoes/disponibilidade` (GET) | `restricoes/disponibilidade` | Sessão; flag da web **e** do tenant (P3-8); qualquer falha → `false`. Só mostra ou esconde a entrada; a autorização segue no backend |
| `portal/paciente/restricoes/pacientes` | `portal/restricoes/pacientes/listar` | Seletor de pessoas |
| `portal/paciente/restricoes/[pacienteId]/resumo` | `.../resumo` | Projeção por allowlist; sem gravidade, observação, justificativa ou autor. `envioDisponivel` (P3-11): só `true` literal liga a escrita na tela; sem motivo |
| `portal/paciente/restricoes/[pacienteId]/declarar` | `.../declarar` | Sem gravidade, observação ou alvo de catálogo. 409 genérico quando o profissional responsável não tem a concessão `restricoes.confirmar` (P3-11, decidido no backend) |
| `portal/paciente/restricoes/[pacienteId]/pedidos` | `.../pedidos/listar` | `restricaoId` só em pedido decidido (P3-5c) |
| `portal/paciente/restricoes/[pacienteId]/pedidos/criar` | `.../pedidos/criar` | Correção ou remoção; chave de criação para repetição segura. 409 genérico sem a concessão do responsável (P3-11); cancelar continua permitido |
| `portal/paciente/restricoes/[pacienteId]/pedidos/[solicitacaoId]/cancelar` | `.../pedidos/:solicitacaoId/cancelar` | Só o autor, enquanto aberto |

### Equipe (delegação e representantes)

BFF em `lib/server/restricoes-equipe-bff.ts`. Página `/conta/delegacao` (só o titular) e seção "Quem acompanha pelo portal" na
ficha do paciente.

| BFF | Backend | Autorização |
| --- | --- | --- |
| `restricoes/equipe/disponibilidade` (GET) | `restricoes/disponibilidade` | Flag da web **e** do tenant; qualquer falha → `false`. A rota do backend é a única sem a guarda da flag (Professional, Collaborator, Patient) |
| `profissional/delegacoes-carteira/listar` | `profissional/delegacoes-carteira/listar` | Professional, `pacientes.ler` |
| `profissional/delegacoes-carteira/candidatos` | `.../candidatos/listar` | Professional, `pacientes.ler` + `pacientes.gerenciar`; até 200 |
| `profissional/delegacoes-carteira/conceder` | `.../conceder` | idem; titular ativo, alvo Collaborator ativo do tenant |
| `profissional/delegacoes-carteira/[delegacaoId]/revogar` | `.../:delegacaoId/revogar` | idem |
| `pacientes/[id]/representantes/listar` | `pacientes/:pacienteId/representantes/listar` | Professional ou Collaborator, `pacientes.ler`; carteira atual ou delegação vigente |
| `pacientes/[id]/representantes/buscar` | `.../candidato/buscar` | idem; e-mail exato só no corpo, resposta idêntica para inexistente e inelegível, cota por usuário (429) |
| `pacientes/[id]/representantes/registrar` | `.../registrar` | idem |
| `pacientes/[id]/representantes/[vinculoId]/revogar` | `.../:vinculoId/revogar` | idem |

Testes: `octaclin-web/scripts/test-restricoes-bff.mjs` (incluído em `test:authz`) e os specs de controlador `*.jwt.http.spec.ts`
do backend; detalhes na seção FOOD06 P2/P3 de `MATRIZ_CONFIABILIDADE_TESTES.md`.

### Pendências da carteira (P3-9)

BFF em `lib/server/restricoes-pendencias-carteira-bff.ts`. Bloco "Restrições do portal" (título da P3-10) no painel "Hoje" (`/dashboard`), só
para Professional; some com a área desligada ou com 403.

| BFF | Backend | Autorização |
| --- | --- | --- |
| `profissional/restricoes/pendencias` | `profissional/restricoes/pendencias/listar` | Professional, `pacientes.ler`, flag; no serviço, na transação: concessão `restricoes.confirmar`, cadastro de profissional ativo (lock compartilhado) e carteira própria (titular; pacientes não arquivados nem excluídos). Corpo exato `{}`. Devolve só id, nome, `informacoes` e `pedidos` (contados à parte desde a P3-10) e data da mais antiga; até 50 + `maisPacientes` |

## QST10-08 — respostas paginadas e exportação por alcance

| BFF | Backend | Contrato de acesso |
| --- | --- | --- |
| `GET /api/questionarios/[id]/respostas/pagina` | `GET /questionarios/:id/respostas/pagina` | Sessão e `questionarios.ler`; backend revalida tenant/questionário/carteira antes dos valores, páginas25/50/100, período no fuso clínico servidor, cursor cifrado sem autoridade; projeção mínima `private, no-store` |
| `POST /api/questionarios/[id]/respostas/exportacao.csv` | `POST /questionarios/:id/respostas/exportacao.csv` | Mesma permissão e origem própria da Web; alcances visíveis/consulta/questionário explícitos; todos os pacientes novamente autorizados antes dos valores; até1000 respostas, rejeição sem truncar; CSV privado, sem URL pública |

Papeis do backend: `SuperAdmin`, `Professional`, `Collaborator`; escopo efetivo
continua resolvido pelo contrato vigente do papel, nunca pelo cursor/filtro.
Valores e snapshots brutos não aparecem na auditoria. Exportação mantém a ação
`questionarios.respostas.exportar_csv` e só os metadados já permitidos de tipo/linhas.
As rotas legadas permanecem compatíveis; a nova página não usa o leitor integral.

## QST10-09 — controle de recorrências

| BFF | Backend | Controles |
| --- | --- | --- |
| `GET /api/questionarios/[id]/agendamentos` | `GET /questionarios/:id/agendamentos` | Sessão e `questionarios.gerenciar`; paciente obrigatório, páginas25; backend revalida identidade/sessão/papel/questionário/carteira sob locks, allowlist sem ator interno; `private, no-store` |
| `POST /api/questionarios/[id]/agendamentos/[agendamentoId]/comandos` | `POST /questionarios/:id/agendamentos/:agendamentoId/comandos` | Mesma permissão, origem própria, UUIDs e corpo limitado; pausar/retomar/reconfirmar com confirmação explícita e revisão esperada; CAS e auditoria transacional; não altera envios existentes nem concede acesso pelo ID |

## QST10-10 — comparação profissional de dois retornos

| BFF | Backend | Contrato de segurança |
| --- | --- | --- |
| `POST /api/questionarios/[id]/respostas/comparacao` | `POST /questionarios/:id/respostas/comparacao` | Sessão atual, `questionarios.ler`, origem própria e exatamente dois IDs distintos do mesmo paciente/questionário. Backend reautoriza identidade, sessão, profissional e carteira antes do conteúdo, com locks e limite de volume; BFF projeta allowlist privada `no-store`, sem snapshots, referências de anexos ou erros internos. |

Usa somente as definições congeladas, sem preencher histórico pelo questionário
atual. Consulta não grava revisão clínica nem modifica envios/respostas. A
auditoria registra ação e recurso, sem valores nem par de respostas nos metadados.
Não cria fluxo de comparação no portal, relatório ou exportação adicional.
