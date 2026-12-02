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
    ordem `atestado_em`, `criado_em`, `id` decrescentes; a individual não interfere.
  - Decifra só o resultado, com o vínculo do registro; fora do contrato falha fechado (409), cifra ilegível vira 500 genérico.
  - Devolve `ultimaReconfirmacaoGeral: { resultado, atestadoEm } | null`. Quem atestou, meio e chave nunca saem. Sem auditoria nova
    (a leitura da avaliação já é auditada, com `metadados: {}`).
  - A projeção do controlador valida resultado e data e copia só os dois campos.
- **Web**
  - `projetarAvaliacaoProntuario`: campo ausente (backend anterior) vira `null`; presente e malformado falha fechado.
  - `alteracaoSemRegistro`: marca quando a última conferência geral foi "Alteração informada" e nenhuma restrição foi registrada
    depois (registro rejeitado não conta).
  - Conferência geral: aviso com a data, o que falta e a saída ("faça uma nova conferência" quando a alteração foi tratada de outra
    forma), e o botão "Registrar restrição relatada", que leva ao formulário.

## Provas

- **Backend unitário:** `servico-leitura-restricao.listar.spec.ts` (filtros, ordem, vínculo da cifra, canários, falha fechada).
- **Backend HTTP com guardas reais:** `controlador-restricoes-listagem.jwt.http.spec.ts` (projeção e malformados viram 500 sem eco).
- **PostgreSQL:** `rls-isolamento-tenant.integracao.spec.ts`: sem → `sem_alteracao` → `alteracao_informada`; individual não
  substitui; outro tenant 403.
- **Web unitário/BFF:** `scripts/restricoes-reconfirmacao.spec.ts`, `scripts/restricoes-prontuario.spec.ts`.
- **Playwright:** `food06-restricoes-prontuario.spec.mjs`, bloco "P3-4c", desktop e mobile, com axe na marca.

## Limites

- Se a alteração foi tratada sem registro novo (inativar, corrigir), a marca só some com nova conferência geral.
- Quem atestou e o meio da última conferência seguem em BACKLOG (NUX-10).
- PUX-02 (quem respondeu) segue em BACKLOG, ligado à P3-6.
