# Parecer nutricionista — FOOD06 L5 etapa A (condensado)

Subagente do runtime com o papel `.codex/agents/octaclin-nutricionista-ux.toml`, só com `brief.md`, 2 leituras, sem escrita.
Mesmo modelo do coordenador: **não independente**. Sem tela, pessoas ou leitor de tela; não é validação clínica.

| ID | Prioridade | Achado | Recomendação |
| --- | --- | --- | --- |
| NUX-01 | P1 (bloqueia o desenho da web, não o backend) | Rascunho com duas opções de café ativas: confirmar "todas as refeições ativas formam um dia" por hábito infla % da RDA/AI e pode marcar UL "acima" sem ser verdade | Confirmação Sim/Não nunca marcada por padrão; "Não" → indisponível com motivo explicando opções da mesma refeição; texto de ajuda com o exemplo; teste de UI com duas opções de café |
| NUX-02 | P2 | Seis respostas só em memória sem dizer até quando valem | Texto visível sobre quando são descartadas; comportamento previsível ao salvar |
| NUX-03 | P2 | % antigo visível ao lado de resposta nova | Esconder ou "—" com "Desatualizado, compare de novo" até recalcular |
| NUX-04 | P2 | Tabela densa (22 × até 4 colunas); "—" lido como travessão | Rótulo "não disponível"; cabeçalhos de linha e coluna associados; destacar mudanças de posição no UL; prova real na etapa B |
| NUX-05 | P3 | Indisponível por falta de nascimento não diz onde corrigir | Indicar o caminho sem perder os cenários |
| NUX-06 | P3 | Bloco opcional empurra a tabela para baixo | Recolhido por padrão, em uma linha |

Perguntas: o plano marca refeições como "opção"? Indisponível ou aviso quando o dia não pode ser confirmado (recomenda indisponível)?
