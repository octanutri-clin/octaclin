# FOOD06 CV-03 — exportar a ficha completa, UX/produto, etapa C

## Contexto e execução

- Escopo: conclusão da PR #760, depois das correções R4-759-01 a 04 e R4-760-01 e 02. Etapas anteriores: [A e B](../FOOD06-CV03-EXPORTAR-FICHA-AB-2026-12-24/consolidado.md).
- Modalidade: simulações sequenciais pelo agente principal, não independentes. Sem pessoas reais.
- Evidência: tela executada no Chromium, em computador e em celular emulado, com dados sintéticos; capturas do diálogo com erro nos dois tamanhos.
- Limitações: sem leitor de tela, sem celular real, sem validação clínica, jurídica ou R4.

## Nutricionista

- Jornada principal (prontuário e lista de arquivados) sem regressão: senha, espera, download e aviso final.
- **NUX-C-01 (P1, defeito comprovado):** um arquivo cortado podia ser salvo e anunciado como baixado. Corrigido: a tela confere o ZIP antes de salvar. Se faltar um pedaço, nada é salvo, a senha continua preenchida e basta tentar de novo.
- **NUX-C-02 (P2, defeito comprovado):** a mensagem de indisponibilidade dizia que outra ficha estava sendo preparada, mesmo quando o motivo era outro. Agora diz só que a exportação está indisponível no momento.

- **NUX-C-03 (P1, defeito comprovado, R4-760-03):** um arquivo estragado no meio, com o fim intacto, podia ser salvo e anunciado como baixado. Corrigido: a tela confere o conteúdo de cada arquivo do ZIP. A mensagem é a mesma do arquivo cortado, e a espera extra é de segundos (524 MB em 3,2 s no computador de teste, fora do navegador).

## Paciente

- **PUX-C-01 (P2, defeito comprovado):** um relato escrito em formato parecido com JSON perdia partes na cópia. Corrigido: texto livre sai como foi escrito.
- O link da sala da teleconsulta não vai mais na cópia, nem no texto dos avisos de consulta, onde aparece "[link da sala]". A data, o horário e a modalidade continuam.

## Consolidação

| ID | Prioridade | Estado |
| --- | --- | --- |
| NUX-01 a 04, PUX-01, PUX-02, NUX-B-01 | P1/P2 | Mantidos, com os mesmos testes verdes |
| NUX-C-01 | P1 | Aplicado: `food06-exportar-ficha.spec.mjs`, quatro formas de arquivo incompleto |
| NUX-C-03 | P1 | Aplicado: `zip-completo.spec.ts` e `food06-exportar-ficha.spec.mjs` |
| NUX-C-02 | P2 | Aplicado: `exportacao-ficha-bff.spec.ts` |
| PUX-C-01 | P2 | Aplicado: `exportacao-ficha.integracao.spec.ts` |
| NUX-05, PUX-03 | P3 | BACKLOG, sem mudança |

Sem P0 e sem P1 aberto. Próxima revisão: D, no início da próxima fase.
