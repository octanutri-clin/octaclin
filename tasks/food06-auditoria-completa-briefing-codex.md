# Briefing: auditoria R4 independente do FOOD06 inteiro (Codex)

Preparado em 2026-12-08 por Claude Code. Revisão **somente leitura** sobre a `main`, sem alteração de produto, commit, push,
comentário no GitHub, deploy ou acesso a banco externo. **Só dados sintéticos.** Registre os achados como P0 a P3, com
arquivo:linha, e entregue no mesmo formato da auditoria M12-3a: relatório `.md` e evidências `.json`.

## Por que

O ATV-9 (revisão independente) é um dos bloqueios da ativação de `restricoes.clinicas`. Ele continua parcial porque **todas as
revisões R4 do FOOD06 foram do mesmo modelo** que implementou. As únicas revisões independentes até agora:

| Escopo | Resultado | Onde |
| --- | --- | --- |
| M12-3a (escritor da alternativa composta) | Sem P0/P1/P2. Dois P3 abertos (R4-01, R4-02) | `tasks/food06-m12-3a-revisao-codex-2026-12-08.md` |
| L5 (referências DRI em comparar cenários) | **Ainda não revisada.** Entra nesta auditoria (área G) | `tasks/food06-l5-briefing-revisao-codex.md` |

Esta auditoria cobre o restante. Ela não ativa nada: a flag continua desligada, e ATV-1 a ATV-8 seguem próprios.

## Fontes de contrato (leia antes do código)

- `tasks/food06-m11-restricoes-contrato-v3.md`: contrato das restrições, papéis, chaves D7 e a tabela ATV-1 a ATV-9.
- `tasks/food06-p2-plano-carteiras-vinculos.md`: carteira, delegação e representação.
- `tasks/food06-p3-plano.md` (§4: o que cada papel não vê) e `tasks/food06-p3-handoff.md`.
- `tasks/food06-p4-1.md`, `tasks/food06-p4-2.md` e `tasks/food06-p4-2c.md`: restrições no editor e conferência na publicação.
- `tasks/food06-m12-1.md`, `tasks/food06-m12-2.md`, `tasks/food06-m12-3.md` e `tasks/food06-l2-proxy-planos.md`: cenários.
- `tasks/food06-reauditoria-2026-12-06.md`: estado dos critérios e lacunas conhecidas.
- `AGENTS.md`, `octaclin-web/AGENTS.md` e `DECISOES_ARQUITETURA.md` (tenancy, auth e BFF).

## Regra de fronteira que vale para tudo

O BFF **nunca** decide autorização. Ele só exige sessão, a permissão grossa e Origin. Papel, concessão `restricoes.confirmar`,
carteira, delegação e vínculo de representação são provados **no backend, sob lock, na mesma transação** da leitura ou da gravação.
O tenant vem da credencial verificada, nunca do corpo, da query ou do path.

## Áreas e propriedades

### A. Tenancy, RLS e migrations 1083 a 1086

Arquivos: `octaclin-backend/src/infraestrutura/banco-dados/migracoes/1720000001083…1086-*.ts` e os `*.integracao.spec.ts` de cada
uma; `src/infraestrutura/banco-dados/rls-isolamento-tenant.integracao.spec.ts` (testes "FOOD06").

1. Toda tabela nova tem `ENABLE` e `FORCE ROW LEVEL SECURITY` e política por `tenant_id`. A role runtime não é dona nem tem
   `BYPASSRLS`.
2. Os índices únicos parciais (`ux_concessoes_permissao_usuario_ativa`, `ux_delegacoes_carteira_ativa`,
   `ux_vinculos_representacao_ativo`, `ux_pacientes_conta_unica`) impedem duplicata ativa e incluem o tenant.
3. Os `down`: 1083 e 1085 recusam com dado e exigem READ COMMITTED; 1086 só remove o índice.
4. Colunas cifradas (PHI) nunca aparecem em texto claro em índice, log, auditoria ou mensagem de erro.

### B. Autorização das restrições (profissional, colaborador)

Arquivos: `src/modulos/planos-alimentares/apresentacao/controlador-restricoes-*.ts`, `controlador-pendencias-carteira-restricoes.ts`,
`controlador-disponibilidade-restricoes.ts`; `aplicacao/autorizacao-restricao-clinica.ts`, `autorizacao-pendencia-restricao.ts`,
`servico-leitura-restricao.ts`, `servico-confirmacao-restricao.ts`, `servico-reconfirmacao-restricao.ts`,
`servico-registro-pendencia-restricao.ts`, `servico-solicitacoes-restricao.ts`, `servico-pendencias-carteira-restricoes.ts`,
`integridade-avaliacao-restricoes.ts` e `falha-restricao.ts`.

1. Confirmar, rejeitar, reavaliar, inativar, reconfirmar e decidir exigem a concessão `restricoes.confirmar` **ativa**, lida sob
   lock. Uma revogação concorrente vence ou perde de forma determinística, sem gravação parcial.
2. Collaborator registra pendência e vê **só as que registrou**. Nunca lê observação ou justificativa de outro autor nem
   confirma.
3. Profissional sem concessão vê só o que registrou; com concessão, tudo do paciente na carteira (própria ou delegada).
4. Recurso de outro tenant, de outra carteira ou inexistente responde igual (403), sem oráculo de existência.
5. CAS por revisão em toda escrita; replay e revisão velha dão 409 sem gravar. O teto de 200 e os limites de 100/50 dão 409.
6. A transição para `restricoes_registradas` (correção Q-B da P3-0a) e a corrida com `sem_restricoes_declaradas` são
   serializadas pelo lock do paciente.
7. Com a flag do tenant desligada, toda rota responde 403 antes de tocar dados.

### C. Portal (paciente e representante)

Arquivos: `controlador-portal-restricoes.ts`, `controlador-portal-restricoes-paciente.ts`, `servico-portal-restricoes.ts` e
`conferencia-portal-disponivel.ts`. No `octaclin-backend/src/modulos/pacientes/`: `servico-vinculos-representacao.ts` e
`controlador-representantes-paciente.ts`.

1. Paciente só acessa a própria ficha; representante só as pessoas de vínculo **ativo**, provado sob lock. O `pacienteId` do
   path nunca amplia o acesso.
2. Projeção do portal: nunca gravidade, observação interna, justificativa, autor da equipe, inativas, rejeitadas fora da janela
   de 30 dias, ids internos ou enums.
3. "Você pediu" e o cancelamento só valem para o autor e enquanto o pedido está aberto. O pedido de outro representante não pode
   ser cancelado.
4. A busca de representante por e-mail exato dá a **mesma** resposta para "não existe" e "não elegível". O e-mail nunca entra
   em URL, log ou auditoria. Há limite de taxa.

### D. Carteira e delegação

Arquivos: `src/modulos/profissionais/apresentacao/controlador-delegacoes-carteira.ts`, `aplicacao/servico-profissionais.ts` e
`src/modulos/clientes/aplicacao/servico-usuarios-cliente.ts`.

1. Só o titular concede e revoga. Os candidatos são Collaborators ativos do mesmo tenant, só com nome e id.
2. Cascatas: desativar conta, trocar papel, arquivar profissional e arquivar ou eliminar paciente revogam delegações e vínculos
   na mesma transação, **também com a flag desligada** (dependem da 1085).
3. O acesso delegado acaba no instante da revogação, inclusive para requisições em andamento que ainda não pegaram o lock.

### E. Conferência de restrições na publicação (P4)

Arquivos: `controlador-conferencia-restricoes.ts`, `aplicacao/conferencia-restricoes-publicacao.ts` e o caminho de publicação
em `servico-planos-alimentares.ts`.

1. Publicar exige a impressão da lista conferida igual à lista atual, recalculada no servidor sob o lock do paciente. Se mudou,
   409 sem publicar.
2. Quem não vê todas as restrições (sem concessão) é bloqueado, sem saber quais são.
3. A corrida "confirmação de restrição × publicação" fica fechada pelo lock. Isso foi registrado como BAIXA 5, sem prova em
   banco real: verifique se a suíte PostgreSQL atual cobre.
4. Nenhum texto ou campo afirma que o plano é "seguro" ou "compatível". O sistema não compara alimentos (ATV-1).

### F. Cenários do rascunho (M12, exceto o escritor já auditado)

Arquivos: `aplicacao/dtos-cenarios-rascunho.ts` e as rotas de comparar em `controlador-planos-alimentares.ts` e
`servico-planos-alimentares.ts`.

1. Comparar é somente leitura: não grava, não materializa e não muda revisão.
2. Os limites de cenários e operações e o contexto de confirmação são estritos (ver o achado sistêmico abaixo).

### G. Referências DRI em comparar cenários (L5a e L5b)

Use as propriedades 1 a 10 de `tasks/food06-l5-briefing-revisao-codex.md`, sem repetir o que a M12-3a já cobriu.

### H. BFF e navegador

Arquivos: as rotas em `octaclin-web/app/api/` com `restricoes`, `representantes`, `delegacoes-carteira` ou `cenarios` no caminho
(cerca de 33); `lib/server/restricoes-*-bff.ts` (`restricoes-bff-comum.ts`, `-portal-`, `-prontuario-`, `-equipe-`, `-pendencias-carteira-`); `app/api/pacientes/[id]/planos-alimentares/_proxy.ts`; `lib/server/sessao-bff.ts`;
`lib/server/configuracao-acesso-bff.ts`; `middleware.ts`; e `public/sw.js`.

1. Sem sessão: 401 sem chamar o backend. Sem a permissão grossa: 403. Origin hostil: 403. `tenantId` ou `pacienteId` no corpo:
   400.
2. O corpo de erro do backend **nunca** é repassado: mensagens fixas ou de catálogo, leitura limitada.
3. `cache-control: private, no-store` em toda resposta. Nada clínico em Cache Storage, `localStorage`, `sessionStorage`,
   IndexedDB, telemetria ou log.
4. Com `OCTACLIN_WEB_RESTRICOES_CLINICAS` diferente de `true`, as rotas respondem 404 sem chamar o backend.
5. O BFF não tem lista própria de papéis ou concessões que divirja do backend.

## Achado sistêmico a verificar (vem da M12-3a)

**R4-01:** o `ValidationPipe` global (`src/infraestrutura/http/pipe-validacao-http.ts`, `transform: true`) remove `__proto__` e
`constructor` antes da validação. Por isso, validadores estritos que dizem recusar essas chaves só as recusam quando chamados
diretamente.

Verifique se o mesmo vale para os outros DTOs e validadores FOOD06 (restrições, portal, delegação, representação, conferência,
comparar cenários) e liste quais testes chamam só o validador.

Este achado já está registrado: não o reporte de novo para a rota de aplicar. Reporte apenas onde ele se repete ou onde tem
impacto maior.

## Não reabrir (decisões do proprietário)

São decisões de produto, não falhas. Comente só se encontrar um risco de segurança novo e verificável.

- As decisões Q-A a Q-I de 2026-11-17 (plano da P3, §10):
  - busca de representante por e-mail exato;
  - gravidade fora do portal;
  - "Não sei dizer" gravado como `outra_restricao_clinica`;
  - "Corrigir registro" em três passos;
  - histórico de revogados não exibido.
- Inativação sem aviso ao paciente (NUX-21).
- 409 com mensagem única (F6).
- Comparar cenários com referências só com "dia completo" confirmado.
- Mobile NO-GO.

## Fora do escopo

- Produção, staging, deploy e banco externo. O ATV-8 tem plano próprio em `tasks/food06-atv8-plano-por-ambiente.md`.
- Validação clínica dos textos (ATV-1) e teste com pessoas (ATV-7).
- Migrations 1087 e 1088 (questionários).

## Gates esperados no relatório

Informe PASS, FAIL, NA ou SKIPPED, com o motivo, para:

- Backend: `pnpm typecheck`, `pnpm build` e o Jest das suítes FOOD06.
- PostgreSQL/Testcontainers: local, ou o job "Backend NestJS" do SHA auditado, com o log consultado diretamente.
- Web: `pnpm test:authz`, `pnpm test:restricoes:bff` e `pnpm test:planos-alimentares:bff`.

Se o checkout for Windows, informe qualquer ajuste temporário de CRLF, como na M12-3a.

## Formato da entrega

- **Parecer de uma linha**, depois os achados por prioridade, com local, reprodução, impacto e correção mínima.
- **Uma tabela por área (A a H):** propriedade, resultado e evidência.
- **Gates executados e consultados**, com versões de Node e pnpm.
- **SHA auditado**, reconfirmado ao final.
- **Limites da revisão.**

Se o tempo não cobrir todas as áreas, priorize **B, C, D, A e H**, nesta ordem, e marque as demais como não revisadas. Nunca as
marque como PASS.
