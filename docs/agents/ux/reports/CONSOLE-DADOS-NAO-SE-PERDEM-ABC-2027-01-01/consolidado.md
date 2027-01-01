# Consolidado: expediente, data à noite e falha que parecia lista vazia (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | "Expediente que não carregou" em `octaclin-web/tests/visual/console-dados-nao-se-perdem.spec.mjs` |
| NUX-02 | P1 | APROVAR (aplicado) | "Falha de carga não parece lista vazia", uma prova por tela, no mesmo arquivo |
| NUX-03 | P2 | APROVAR (aplicado) | "Data sugerida à noite", no mesmo arquivo |
| NUX-04 | P2 | Já atendido | Falha ao salvar o expediente mantém o que foi digitado, no mesmo arquivo |
| NUX-B-01 | P2 | APROVAR (aplicado) | Troca de paciente nos pacotes, no mesmo arquivo |
| NUX-B-02 | P3 | BACKLOG | Botão "Tentar novamente" nas filas que já não parecem vazias |
| PUX-01 | P1 | APROVAR (aplicado) | Preferências do portal, no mesmo arquivo |
| PUX-02 | P2 | APROVAR (aplicado) | Receitas do portal, no mesmo arquivo |
| PUX-B-01 | P2 | APROVAR (aplicado) | "sessão encerrada também oferece Entrar" em `octaclin-web/tests/visual/portal-avisos.spec.mjs` |

## Fora do escopo

Duas datas continuam em UTC porque o servidor compara em UTC: a prioridade de acompanhamento e a validade do aceite de fotos. Mudar só a tela
criaria diferença de um dia entre o que se vê e o que vale.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `72d605ed7034753453b66be625752a93043b70de84e7bac413945e19a4843db6` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `11ef97855fb56dff332fb1c648a677c11379d0155266e5f25002a522ec2c5373` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `c59aad1499eec82aaae1aee4fbfec766d021f4684d6ff1b96c0e812021337f73` |
| Execução | 2027-01-01, agente principal, uma passagem por papel (B e C com a tela executada) |
