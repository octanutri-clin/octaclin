# Parecer — persona nutricionista, FOOD06 P4-2 etapa A

Transcrição do parecer do subagente (papel `octaclin-nutricionista-ux.toml`, leu só o papel e o `brief.md`, sem tela).

## Achados

| ID | Prior. | Achado | Recomendação |
| --- | --- | --- | --- |
| NUX-A1 | P1 | Opção 1 de B: quem só vê o que registrou não vê a alergia registrada por outra profissional; o diálogo fica igual ao de paciente sem restrição (falso "nada a conferir") | AJUSTAR: opção 2 (aviso genérico, sem tipo, gravidade nem contagem); quem não vê não marca "Conferi"; bloquear ou ciência própria fica com o proprietário |
| NUX-A2 | P1 | Proteger só o simulador empurra o uso para o editor livre, sem nenhum ponto de conferência | AJUSTAR o mínimo (painel visível ao editar; um ponto único de conferência ao finalizar/enviar o plano, não a cada salvamento; lacuna registrada) e BACKLOG da cobertura completa |
| NUX-A3 | P1 | Na nova prévia depois da recusa, a restrição que mudou não aparece em destaque | AJUSTAR: manter a seleção, marcar "Novo desde a prévia anterior" no topo, texto da recusa com a quantidade |
| NUX-A4 | P1 | Inserir receita sem mostrar os ingredientes esvazia a conferência | AJUSTAR: listar os ingredientes cadastrados como texto, sem cruzar com as restrições |
| NUX-A5 | P2 | "Restrições não verificadas" colide com a situação "confirmada" | AJUSTAR: "O sistema não comparou esta alteração com as restrições abaixo"; nunca "verificad*" qualificando a restrição |
| NUX-A6 | P2 | Marcação genérica vira clique automático em trocas seguidas | AJUSTAR: nomear o item na marcação; sem "não perguntar de novo"; dispensa para mudança só de porção é decisão do proprietário |
| NUX-A7 | P2 | "Número de informações para conferir" ambíguo | AJUSTAR: dizer que não entram na marcação |
| NUX-A8 | P2 | Falha na leitura não pode perder a prévia | AJUSTAR: "Tentar de novo" recarrega só as restrições |
| NUX-A9 | P3 | Escolhas como linha informativa sem marcação | BACKLOG |
| NUX-A10 | P3 | Motivo do botão desabilitado ligado ao botão e rótulo explícito | AJUSTAR, provar na etapa B |

## Respostas

1. Os textos são honestos; ambíguos: o título (A5), a marcação (A6) e a contagem (A7).
2. Marcação obrigatória proporcional se nomear o item, mostrar ingredientes da receita e a lista for curta; nada "por sessão".
3. B: opção 2; a opção 1 gera falso negativo.
4. C: só como lacuna explícita e temporária, com o mínimo do NUX-A2.
5. Nenhum texto sugere "seguro" ou "compatível".

## Não avaliado

Tela real, cliques e tempo; se a prévia de receita mostra ingredientes; se existe momento de finalizar/enviar; salvamento automático,
concorrência e falha reais; acessibilidade real; jornada do paciente (N/A); authz, LGPD, R4 e validação clínica.
