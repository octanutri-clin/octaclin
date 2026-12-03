# FOOD06 P3-5c — situação de hoje da restrição no pedido respondido (backend + web, R4)

- **Origem:** PUX-01 (parte 2) da UX B da P3-5, aprovado pelo proprietário em 2026-12-03 após a #628.
- **Escopo:** sem migration. Flag `OCTACLIN_WEB_RESTRICOES_CLINICAS` desligada por padrão; ativação segue bloqueada por ATV-1..9.
  Mobile segue NO-GO.

## O que entrou

- **Backend** (`projecao-portal-solicitacao.ts`, `servico-portal-restricoes.ts`, `controlador-portal-restricoes-paciente.ts`)
  - Pedido **decidido** (atendida, parcial, recusada) passa a sair com `restricaoId`, a restrição a que o próprio pedido se refere.
    Aberto ou cancelado nunca leva o campo; inclusão (`restricao_id` nulo) não o inventa.
  - A projeção do domínio e a allowlist do controlador falham fechado (500 fixo, sem eco) se o id vier malformado ou sem decisão.
  - Nenhuma consulta nova: o id é coluna da mesma linha já filtrada por tenant e paciente depois de `autorizarPacientePortal`.
    A FK composta da 1083 impede pedido apontando para restrição de outro paciente ou tenant.
- **Web** (`lib/restricoes-portal.ts`, `components/portal/restricoes-portal.tsx`, `lib/textos-restricoes.ts`)
  - A projeção guarda o id só em pedido decidido (aberto com id ou id malformado descarta o pedido); ids do resumo e do pedido em
    minúsculas.
  - O cartão do pedido respondido mostra "Hoje na sua lista: {item}" e o selo do item em linha própria, a partir do resumo já
    carregado; se o item não aparece mais: "Esta informação não aparece mais na sua lista. A resposta acima explica o que foi feito."
  - Atendido: título "Sua informação foi revisada e atualizada"; "Veja na lista acima como ela ficou." virou apoio e some quando
    o cartão já mostra a situação de hoje (UX B, PUX-02). A prévia do prontuário mostra o título.

## Provas

- **Backend unitário/HTTP:** `projecao-portal-solicitacao.spec.ts`, `servico-portal-restricoes.pedidos.spec.ts`,
  `controlador-portal-restricoes-paciente.jwt.http.spec.ts` (guardas reais; aberto com id e id malformado → 500 sem eco).
- **PostgreSQL/RLS:** `rls-isolamento-tenant.integracao.spec.ts`, P2d-3b: pedido aberto sem id; decidido com o id para a conta do
  paciente e para o representante; outro tenant 403; outro paciente 403; lista de outro representado não contém o id.
- **Web:** `scripts/restricoes-portal.spec.ts`; Playwright `food06-restricoes-portal.spec.mjs` (item presente e item removido).

## Revisão R4 (`tenant-security-reviewer`, mesmo modelo, não independente)

- **Resultado:** nenhum achado ALTA.
- **MÉDIA-1 corrigida:** faltava prova PostgreSQL de `listarPedidos` com pedido decidido e negativos de tenant e paciente.
- **BAIXA-2 corrigida:** ids do resumo em minúsculas, como o do pedido.
- **BAIXA-1 aceita:** quem acessa o paciente (a própria conta e cada representante) passa a ver a qual item se referia um pedido
  decidido feito por outra dessas pessoas. Todos já veem o resumo desse paciente; restringir ao autor quebraria o caso do paciente
  que vê o pedido do representante.
- **BAIXA-3 aceita (anterior):** a web descarta só o pedido inconsistente; o backend falha a lista inteira.
- **BAIXA-4:** item de catálogo aparece como "um item da lista" (texto revisado pela UX B).
- **BAIXA-5:** arquivos gerados pelo `next dev` revertidos antes do commit.

## UX B (`docs/agents/ux/reports/FOOD06-P3-5c-B-2026-12-03/`)

Paciente: sem P0/P1; PUX-02 a PUX-06 corrigidos. Nutricionista: N/A (tela do profissional inalterada). Decisão do proprietário:
PUX-01 (selo "ainda será conferido" ao lado de "Conferimos…") e se a linha vale só no pedido mais recente do item.

## Limites

- A linha mostra o estado de **hoje**, não o de logo após a resposta.
- Leitor de tela real e pessoas: ATV-7, não executado.
