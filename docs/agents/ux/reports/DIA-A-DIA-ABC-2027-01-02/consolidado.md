# Consolidado: mais valor no dia a dia (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01 a NUX-05 | Aplicados e cobertos por teste |
| NUX-B-01 | Aplicado |
| PUX-01 a PUX-04 | Aplicados e cobertos por teste |

## Limites

- As vagas usam o relógio do aparelho, como o resto da agenda, e a duração do formulário de nova consulta. O servidor continua recusando conflito ao agendar.
- O próximo horário livre procura nos próximos 30 dias.
- As respostas prontas são seis textos fixos. Textos criados pela clínica precisam de dado novo no servidor e ficaram no backlog.
- O valor "150.000" fica fora do gráfico, porque pode ser lido de dois jeitos.
- Calendário conferido pelo conteúdo do arquivo, não em aparelho real. Sem leitor de tela real e sem pessoas.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `2ca0e166d62a6628c620cefc01b53a57dc606304c1c758f6298f093bd640b476` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `d2cebffc8d15d6b128e12a3b05305967773197b2f17c44ec8ab6e4deaa174ba3` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `dbd0d21d3adb0dd5f40a53c8af4a5cd2f655fe9f85035339c41bedad0aaccc66` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
