# FOOD06 P3-9 — lista de pendências da carteira

- **Origem:** decisão do proprietário de 2026-12-03 sobre NUX-26 / NUX-C1 (UX C final da P3): a escrita do portal só liga com uma
  lista de pendências da carteira, não basta a aba da ficha.
- **Risco:** R4 (PHI: nome do paciente; authz; carteira; tenant). Leitura nova no backend e bloco na página "Hoje". Sem migration,
  sem escrita, sem mudança de permissão existente. Flags desligadas (`restricoes.clinicas` no tenant e
  `OCTACLIN_WEB_RESTRICOES_CLINICAS` na web); ativação bloqueada por ATV-1..9; mobile NO-GO.

## O que entrou

### Backend

- `POST /profissional/restricoes/pendencias/listar`, corpo exatamente `{}`, `private, no-store`, atrás da flag. Guardas: papel
  `Professional`, `pacientes.ler`. O serviço exige `READ COMMITTED`, a concessão `restricoes.confirmar` e o cadastro de profissional
  ativo do próprio usuário (lock `pessimistic_read`); tenant e usuário vêm só do JWT.
- Conta por paciente da carteira (`profissional_responsavel_id`), não arquivado e não excluído (`DELETED`):
  - declarações do portal (`origem = 'declaracao_paciente'`) com `confirmacao = 'pendente'` e estado diferente de `inativa`;
  - pedidos de correção/remoção em `criada` ou `em_analise`.
- Devolve só `pacienteId`, `nome` (descriptografado), `quantidade` e `maisAntigaEm` (a P3-10 trocou `quantidade` por
  `informacoes` e `pedidos`), ordenados pela mais antiga e depois pelo id;
  no máximo 50, com `maisPacientes`. Projeção com allowlist no controller; qualquer linha fora do formato vira 500 genérico.
- Auditoria `restricoes.pendencias_carteira_listar`, `recursoTipo 'profissional'`, `metadados: {}`.
- O serviço não lê colunas cifradas de conteúdo nem usa o codec de restrições (guarda nominal nova em
  `guarda-escrita-restricoes.spec.ts`).
- O middleware de `no-store` das restrições passou a cobrir `/profissional/restricoes/...`.

### Web

- BFF `POST /api/profissional/restricoes/pendencias` (`pacientes.ler`, corpo vazio, projeção com allowlist, erros fixos).
- Bloco "Restrições para conferir" na seção "Pendentes" da página "Hoje", só para o profissional: nome, "{n} itens · o mais antigo
  chegou em {data}" e "Abrir restrições" (`/pacientes/{id}?aba=restricoes`). Estados carregando, vazio, falha com "Tentar de
  novo", oculto (sem permissão ou área desligada) e aviso de mais de 50. Relê ao voltar para a aba e pelo histórico (bfcache).
- Nada guardado no navegador; a requisição usa `cache: 'no-store'`.

## Fora do escopo (decisão)

- Pendências registradas pela colaboradora (não vêm do portal).
- Tipo, gravidade, conteúdo, texto do pedido e autor.
- Separar informações e pedidos na contagem, e idade relativa: perguntas ao proprietário (NUX-A3, NUX-A4).

## Provas (TDD; RED antes de cada GREEN)

- Backend unitário (`servico-pendencias-carteira-restricoes.spec.ts`) e HTTP com JWT real
  (`controlador-pendencias-carteira-restricoes.jwt.http.spec.ts`).
- PostgreSQL com RLS real (`rls-isolamento-tenant.integracao.spec.ts`, teste "P3-9"): outra carteira, arquivado, excluído
  (`DELETED`), pendência da equipe, pedido em análise, cancelado e recusado, declaração confirmada e rejeitada, outro profissional
  sem e com a concessão, colaborador, paciente, outro tenant sem a concessão e outro tenant com profissional, concessão e pendência
  próprios (cada um vê só o seu), auditoria sem conteúdo.
- Web: `scripts/restricoes-pendencias-carteira.spec.ts` (projeção, textos, guardas e repasse do BFF) e Playwright
  `tests/visual/food06-restricoes-pendencias-carteira.spec.mjs` (desktop e celular; axe; sem scroll horizontal; nada em Web
  Storage, IndexedDB ou Cache Storage).

## Revisão R4

`tenant-security-reviewer` (mesmo modelo, **não independente**): sem ALTA nem MÉDIA. As três BAIXA (sem teste PostgreSQL de
`DELETED`; prova de outro tenant dependia só da falta de concessão; faltava pedido em estado final além de cancelado) viraram
casos no teste "P3-9". Declaração `pendente` + `inativa` não é alcançável pelos serviços (inativar exige `confirmada`); o filtro
fica como defesa. INFO: sem lock em `pacientes` (só leitura; a aba autoriza de novo sob lock); índices não conferidos
(desempenho, não isolamento).

## UX

- A: `docs/agents/ux/reports/FOOD06-P3-9-A-2026-12-03/`.
- B (com a reavaliação de fechamento): `docs/agents/ux/reports/FOOD06-P3-9-B-2026-12-03/`. NUX-B5 aplicado (teste de teclado); NUX-B1 é pergunta ao proprietário; B2–B4 no BACKLOG.
- Paciente N/A: só o console do profissional muda.

## Rollback

Só leitura, sem migration nem dado novo. Reverter o commit remove a rota, o BFF e o bloco. A auditoria já gravada
(`restricoes.pendencias_carteira_listar`, sem conteúdo) permanece.

## Limites

- Leitor de tela real e pessoas: ATV-7, não executado.
- HawkScan: não executado (sem `HAWK_API_KEY` na sessão).
- A lista é lida ao abrir a página e ao voltar a ela; não há aviso em tempo real.
