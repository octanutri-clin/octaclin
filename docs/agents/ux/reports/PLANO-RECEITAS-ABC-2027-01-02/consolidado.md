# Consolidado: plano e receitas (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01 a NUX-04 | Aplicados |
| NUX-B-01 e NUX-B-02 | Aplicados |
| PUX-01 a PUX-04 | Aplicados |

## Limites

- Desfazer guarda até 50 passos, só na memória, e recomeça quando o plano é lido de novo (ao revisar, publicar ou aplicar um cenário). Salvar não apaga os passos.
- O índice das refeições fica na barra fixa, e não numa coluna lateral: a lateral já é do painel nutricional, e assim ele também serve no celular.
- "Usados há pouco" vale para o plano aberto. Valer entre planos precisa de dado novo no servidor e ficou no backlog.
- O resumo impresso é feito para caber em uma página, mas um plano muito longo pode passar disso.
- O cronômetro não toca se o navegador for fechado ou se o celular suspender a página. Som, vibração e tela acesa não foram conferidos em aparelho real.
- Sem leitor de tela real e sem pessoas.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `1c00eb7cbd9c47d7d76fc5a9af103ba0473b43cf8d61cce853bffa4fcafd5a2e` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `ebb91c0d6b096ad32b527baabf76fa65909ef72654189b42d31ad2f84de45d8a` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `35f535278a5477def6760f6a5363affc59b5988c52e025cbca386a12116daaf9` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
