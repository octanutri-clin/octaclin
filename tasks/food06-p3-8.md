# FOOD06 P3-8 — texto da rejeição e disponibilidade do portal

- **Origem:** decisão 2 do proprietário (2026-12-03) sobre a UX C final da P3 (`docs/agents/ux/reports/FOOD06-P3-C-2026-12-03/`).
- **Risco:** R2. Só web: um texto do profissional e a disponibilidade do portal no BFF. Sem backend, migration, rota nova ou mudança
  de autorização (a disponibilidade só mostra ou esconde a entrada; o backend continua negando sem a flag do tenant). Flags
  desligadas; ativação bloqueada por ATV-1..9; mobile NO-GO.

## O que entrou

1. **C-01 (defeito de texto comprovado):** o diálogo de rejeição dizia que a informação "deixa de aparecer no portal", mas o portal
   a mostra por 30 dias como "Revisada" (`projecao-portal-restricoes.ts`, decisão PUX-01/05 de 2026-11-20). Texto novo, aprovado:
   "O paciente não é avisado automaticamente. No portal, ele verá esta informação por 30 dias como "Revisada", sem a sua
   justificativa. Combine como avisá-lo."
2. **Disponibilidade do portal com o tenant:** `/api/portal/paciente/restricoes/disponibilidade` passa a exigir a flag da web **e**
   a do tenant (`restricoes/disponibilidade` do backend), como a de equipe. A consulta foi extraída para
   `restricoesDisponiveisParaTenant()` em `lib/server/restricoes-bff-comum.ts` e é usada pelas duas. Fecha a parte do portal do
   achado MÉDIA da R4 da #555.

## Provas (TDD)

- RED antes da implementação: os dois testes novos falharam (`test:restricoes:bff` 100/2).
- `scripts/restricoes-bff.spec.ts`: portal com tenant ligado, desligado, 500, 403, formato inesperado, corpo não JSON e erro de rede;
  uma chamada só, `POST` com corpo `{}`, `private, no-store`. Os testes antigos (web desligada sem chamar o backend; sem sessão 401)
  continuam valendo.
- `scripts/restricoes-prontuario.spec.ts`: texto exato do aviso e ausência de "deixa de aparecer".
- Playwright `food06-restricoes-prontuario.spec.mjs`: o diálogo de rejeição mostra o texto novo (desktop e celular).

## UX

Sem nova rodada: o texto é o aprovado pelo proprietário a partir da UX C final, e a disponibilidade não cria texto. Paciente: a
única mudança visível é a entrada "Restrições" deixar de aparecer quando o tenant está desligado, em vez de levar a uma falha.

## Limites

- A tela do portal continua tratando 403 do backend (revogação no meio, flag desligada depois de carregar) como antes.
- Leitor de tela real e pessoas: ATV-7, não executado.
