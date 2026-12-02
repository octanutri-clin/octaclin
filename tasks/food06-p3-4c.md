# FOOD06 P3-4c — alteração informada sem restrição registrada (backend + web, R4)

- **Origem:** NUX-01 (c) da UX B da P3-4b, aprovado pelo proprietário em 2026-12-02 como fatia própria
  (`docs/agents/ux/reports/FOOD06-P3-4b-B-2026-12-02/consolidado.md`).
- **Escopo:** sem migration (o resultado de cada reconfirmação já é gravado cifrado). Flag `OCTACLIN_WEB_RESTRICOES_CLINICAS`
  desligada por padrão; ativação segue bloqueada por ATV-1..9. Mobile segue NO-GO.

## Problema

O paciente relata uma mudança, o profissional registra "Alteração informada" e é interrompido antes de cadastrar a restrição.
Depois disso o cartão só dizia "não conferida", sem lembrar que havia uma alteração relatada esperando registro.

## O que entrou

- **Backend** (`servico-leitura-restricao.ts`, `consultarAvaliacao`)
  - Mesma rota `avaliacao/consultar`, mesma autorização clínica (Professional com a concessão, carteira) antes de qualquer leitura.
  - Lê a última reconfirmação **geral** (`restricao_id IS NULL`) da avaliação, filtrada por tenant, paciente e avaliação, em
    ordem `criado_em`, `atestado_em`, `id` decrescentes; a individual não interfere.
  - Decifra só o resultado, com o vínculo do registro; fora do contrato falha fechado (409), cifra ilegível vira 500 genérico.
  - Devolve `ultimaReconfirmacaoGeral: { resultado, registradaEm } | null`. `registradaEm` é o `criado_em` do banco, o mesmo
    relógio do `criado_em` das restrições com que a tela compara (R4 B1). Quem atestou, meio e chave nunca saem. Sem auditoria nova
    (a leitura da avaliação já é auditada, com `metadados: {}`).
  - A projeção do controlador valida resultado e data e copia só os dois campos.
- **Web**
  - `projetarAvaliacaoProntuario`: campo ausente (backend anterior) vira `null`; presente e malformado falha fechado.
  - `alteracaoSemRegistro`: marca quando a última conferência geral foi "Alteração informada" e nenhuma restrição foi registrada
    depois. Registro rejeitado e preferência não contam (R4 B2); declaração pelo portal conta, porque é o próprio relato registrado.
  - Conferência geral: aviso com a data, o que falta e a saída ("Se você já inativou ou corrigiu a restrição, registre uma nova
    reconfirmação", com o mesmo termo do botão), e o botão "Registrar restrição relatada", que leva ao formulário.

## Provas

- **Backend unitário:** `servico-leitura-restricao.listar.spec.ts` (filtros, ordem, vínculo da cifra, canários, falha fechada).
- **Backend HTTP com guardas reais:** `controlador-restricoes-listagem.jwt.http.spec.ts` (projeção e malformados viram 500 sem eco).
- **PostgreSQL:** `rls-isolamento-tenant.integracao.spec.ts`: sem → `sem_alteracao` → `alteracao_informada`; individual não
  substitui; outro tenant 403.
- **Web unitário/BFF:** `scripts/restricoes-reconfirmacao.spec.ts`, `scripts/restricoes-prontuario.spec.ts`.
- **Playwright:** `food06-restricoes-prontuario.spec.mjs`, bloco "P3-4c", desktop e mobile, com axe na marca.

## Revisão R4 (`tenant-security-reviewer`, mesmo modelo, não independente)

- **Resultado:** nenhum achado ALTA nem MÉDIA. Tenant só do JWT e RLS ativa; autorização clínica antes de qualquer leitura;
  filtro por tenant, paciente, avaliação e `restricao_id IS NULL`; vínculo da cifra conferido; só resultado e data saem nas três
  camadas; falha fechada sem eco; `private, no-store` mantido; auditoria com `metadados: {}`.
- **BAIXA corrigidas:** B1 (relógios diferentes: a data passou a ser o `criado_em` do banco) e B2 (preferência não apaga a marca).
- **BAIXA aceita:** B3, uma reconfirmação ilegível esconde a conferência geral inteira (falha fechada, como o histórico
  inconsistente).
- **Lacunas:** L1 coberta (RLS por SQL no tenant B e restrição registrada depois tem instante maior no PostgreSQL); L3 coberta (cifra
  ilegível vira 500 fixo, sem eco). L2 não coberta: desempate com instantes iguais só é conferido pela cláusula `order`.

## UX B (`docs/agents/ux/reports/FOOD06-P3-4c-B-2026-12-02/`)

Nutricionista: sem P0/P1; NUX-01, NUX-02 (texto), NUX-03 e NUX-06 (foco e axe) atendidos. Paciente: N/A (portal inalterado).
Decisão do proprietário: desfecho da nova reconfirmação depois de inativar ou corrigir (NUX-02). BACKLOG: NUX-04, NUX-05.

## Limites

- Se a alteração foi tratada sem registro novo (inativar, corrigir), a marca só some com nova conferência geral.
- Quem atestou e o meio da última conferência seguem em BACKLOG (NUX-10).
- PUX-02 (quem respondeu) segue em BACKLOG, ligado à P3-6.
