# Consolidado: guias rápidos e textos (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01, NUX-B-01 | Aplicados em `docs/product/GUIA_RAPIDO_CLINICA.md` |
| PUX-01 | Aplicado em `docs/product/GUIA_RAPIDO_PACIENTE.md` |
| PUX-02 | Aplicado no portal |
| Chave do plano | Corrigida, com teste que mede a posição da bolinha |
| Rótulos de uma palavra | Corrigidos, e o verificador de linguagem passou a ver esse caso |

O nome da categoria gravada "Nutricao" continua igual no banco, porque é chave. A tela já mostra "Nutrição".

## Limites

Guias não testados com pessoas. Os textos não substituem os documentos legais.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `e83f392113aad254917d5bc943101e1025fbb738567de5ed412d8c5c6336d79a` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `6085eacf2fbd50cf8ebcb6694362bc9c6a69a3a6b8acd88b9100d55975221345` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `bc4447d77a8df55aa92dc06f4cdc8552dcd7fb5b64daaa3628be8b7180c93f39` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
