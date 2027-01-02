# Consolidado: acentos nas mensagens do servidor (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** textos conferidos no código e nos testes, sem envio real; sem pessoas reais, sem validação clínica ou jurídica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P2 | APROVAR (aplicado) | `octaclin-backend/src/modulos/pacientes/dominio/documentos-clinicos.ts` |
| NUX-02 | P2 | Já atendido | O modelo da clínica fica no banco e tem preferência |
| NUX-B-01 | P3 | BACKLOG | Modelos prontos de questionário |
| PUX-01 | P2 | APROVAR (aplicado) | `octaclin-backend/src/modulos/automacoes/aplicacao/servico-lembretes-agenda.ts` |
| PUX-02 | P2 | APROVAR (aplicado) | `octaclin-backend/src/modulos/operacoes/aplicacao/servico-operacoes.spec.ts` |
| PUX-B-01 | P3 | BACKLOG, decisão do proprietário | Nova versão do termo gestacional |

Durante um deploy, o portal e o cadastro aceitam o texto antigo e o novo (`octaclin-web/scripts/portal-paciente-bff.spec.ts` e
`octaclin-web/scripts/erros-cadastro.spec.mjs`).

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `e90b427271b160b5a97834bf67237437f6064f5d5763bb13f1474a7da702dd21` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `a929b94b4304a230f62846182750614a65abbbc2c2e19c96c85fe2d87fa90502` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `0d3f5ae4d3aa9063d4068a4e716009e3fe4ce3a07c5878cec9cb421c77558370` |
| Execução | 2027-01-01, agente principal, uma passagem por papel |
