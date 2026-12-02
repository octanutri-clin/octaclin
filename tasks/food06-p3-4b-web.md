# FOOD06 P3-4b — reconfirmação de 180 dias (web, R4)

- **Plano:** `tasks/food06-p3-plano.md` (§1 P3-4, §3), contrato `tasks/food06-m11-restricoes-contrato-v3.md` (Q2, Q10, item 8).
- **Dependências:** rota da P2 `reconfirmar`, leitura da avaliação da P3-0a (`venceEm`), correção F3 da P3-0a e a aba da P3-3/P3-4a.
  Sem mudança no backend.
- **Escopo:** sem migration. Flag `OCTACLIN_WEB_RESTRICOES_CLINICAS` desligada por padrão. Mobile segue NO-GO.

## O que entrou

- **BFF** (`lib/server/restricoes-prontuario-bff.ts`)
  - **Rota:** `/api/pacientes/:id/restricoes/reconfirmar`.
  - **Permissão:** só a grossa, igual à do backend: `pacientes.ler` + `pacientes.gerenciar`.
  - **Corpo exato** (`montarReconfirmacao`), espelhando o controlador:
    - avaliação, revisão, chave de idempotência, meio (presencial, teleconsulta, portal, contato documentado), `atestacao: true` e
      resultado;
    - restrição individual opcional, sempre com a revisão;
    - a ausência (`sem_restricoes_declaradas`) exige `confirmacaoExplicitaAusencia` e nunca é individual;
    - a confirmação explícita só vale para a ausência.
  - **Resposta conferida** (`projetarReconfirmacao`): mesmo resultado; a individual confere escopo e revisões. Só id, resultado e
    escopo voltam.
  - **Quem decide:** se o estado permite o resultado, a carteira e a concessão `restricoes.confirmar` continuam no backend, sob lock.
- **Tela** (`components/pacientes/reconfirmacao-restricoes.tsx` e a aba)
  - **Aviso de prazo (Q2)** na conferência geral: "vence em N dias" com 30 dias ou menos, e "venceu em … Reconfira" depois do
    vencimento. Em dia, não aparece. Vencer nunca vira ausência de restrição.
  - **Reconfirmação global:** quatro resultados.
    - Cada opção indisponível diz o motivo (NUX-09), com a mesma contagem do backend: vigentes ou em reavaliação, sem preferência.
    - "Pendência mantida" e "Alteração informada" avisam que a conferência volta para "não conferida".
    - A ausência exige uma segunda confirmação explícita.
  - **Reconfirmação individual:** em restrição confirmada, com o aviso de que não renova a conferência geral, e sem a opção de
    ausência.
  - **Atestação (Q10):** é obrigatória e diz que o profissional perguntou por aquele meio. O sistema não verifica isso.
  - **Idempotência:** a chave nasce com o diálogo e é reaproveitada depois de um resultado incerto, então repetir não duplica.
  - **Conflito (409):** a lista é recarregada e o diálogo continua aberto com a versão atual. A tela guarda a última versão
    carregada para não desmontar o diálogo durante a recarga.

## Provas

- **Unitários e BFF:** `scripts/restricoes-reconfirmacao.spec.ts`, encadeado em `test:authz` via `test:restricoes:bff`.
- **Playwright:** `food06-restricoes-prontuario.spec.mjs`, bloco "P3-4b", em desktop e mobile, com axe nos diálogos.
- **Matriz de acessibilidade:** gate `web-food06-restricoes-prontuario`, com a descrição atualizada.
- **UX B:** `docs/agents/ux/reports/FOOD06-P3-4b-B-2026-12-02/`.

## Revisão R4 (`tenant-security-reviewer`, mesmo modelo, não independente)

- **Resultado:** nenhum achado ALTA. Tenancy e autorização OK: o tenant vem do usuário autenticado, as buscas são filtradas por
  tenant sob lock, e a carteira e a concessão são checadas na transação. O montador e a projeção batem com o controlador. Se a tela
  divergir na contagem de restrições, o backend reconta e recusa, então isso nunca vira declaração de ausência.
- **MÉDIA (corrigida, com teste):** depois de um resultado incerto, mudar a resposta com a mesma chave levava a um 409 permanente.
  Agora as respostas ficam travadas depois de "incerto" (só dá para repetir igual), e um 409 gera chave nova e libera as respostas.
- **BAIXA corrigidas:**
  - o texto de "incerto" avisa que fechar pode registrar duas vezes;
  - uma restrição individual que mudou fica indisponível no diálogo, em vez de entrar em laço de 409;
  - o diálogo fecha de vez quando a conferência deixa de ser válida.
- **Lacuna fora do escopo web:** teste negativo cross-tenant da rota `reconfirmar` no backend. A rota é da P2 e não mudou aqui.

## Fora desta fatia

- **P3-4c (aprovada em 2026-12-02):** NUX-01 (c), marca no cartão de "alteração informada" ainda sem restrição registrada,
  com leitura nova da última reconfirmação no backend (sem migration).
- **PUX-02 (BACKLOG, 2026-12-02):** registrar quem respondeu; exige migration, revisitar com a P3-6.

- **P3-5:** solicitações do paciente.
- **Histórico de reconfirmações:** a tela não lista as reconfirmações anteriores; a API não tem leitura delas.
- **Separar as causas do 409:** "mudou" e "limite" seguem indistintos (F6).
