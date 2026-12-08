# Parecer — octaclin-nutricionista-ux, FOOD06 L5b, etapa B (condensado)

Modalidade: subagente do runtime com o papel como prompt, mesmo modelo do coordenador (não independente). Só capturas sintéticas e
código; sem interação, leitor de tela, teclado real ou validação clínica. 5 leituras (papel, consolidado A, duas capturas,
`comparacao-referencias-factuais.tsx`).

Decisões da etapa A: NUX-01, UL só em texto, NUX-02 e NUX-06 cumpridas; NUX-03 pede teste; NUX-04 em parte (leitor real SKIPPED).

| ID | Prioridade | Achado | Recomendação |
| --- | --- | --- | --- |
| NUX-B-01 | P2 | 21 das 22 linhas repetem "Desconhecido / Diferença indisponível / RDA/AI e UL: não disponível (faltam dados…)"; o resumo já conta os 21 | Linha sem dados mostra só o valor; motivo no resumo |
| NUX-B-02 | P2 | Celular: três colunas espremidas, cabeçalho da alternativa em 5 linhas | Cabeçalho curto ("Alt. 1") com detalhe na legenda |
| NUX-B-03 | P2 | Captura do celular mostra "Pular para o conteúdo" e indicador "N" sobre o conteúdo | Confirmar fora do modo de desenvolvimento |
| NUX-B-04 | P2 | Ao mudar resposta, confirmar status visível e não só o sumiço dos percentuais | Status explícito |
| NUX-B-05 | P3 | Dois expansores parecidos ("Como interpretar estes valores", "Como ler esta comparação") | Unificar ou diferenciar |
| NUX-B-06 | P3 | Topo diz "trocar de paciente"; bloco DRI diz "trocar de plano" | Alinhar |
| NUX-B-07 | P3 | "Desconhecido" seguido de "Diferença indisponível" na alternativa | Reduzir redundância |

Sem P0 nem P1.
