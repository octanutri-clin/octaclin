# Brief sintético — FOOD06 M12 (cenários), etapa A (planejamento)

Base: `main` 7fdac80f. Sem tela ainda. Dados sintéticos.

## O que existe hoje

- **Editor do plano** (rascunho salvo): refeições com itens (alimento do catálogo ou personalizado, quantidade, unidade, gramas,
  alternativas liberadas ou não ao paciente).
- **"Simular alteração"** por item (M04): diálogo para **uma** alteração por vez — mudar a porção em gramas ou trocar por alimento do
  catálogo. "Calcular prévia" mostra antes × depois (energia, macros, 22 micronutrientes, cobertura por nutriente — ausência nunca
  vira zero —, diferenças). "Confirmar alteração no rascunho" grava só se nada mudou desde a prévia (revisão/fingerprint).
- **Inserir receita** (biblioteca): prévia de porções e "Calcular impacto no rascunho" (mesma comparação), confirmação no rascunho.
- Publicar o plano é outro passo, com conferência humana das restrições (flag desligada).

## Proposta M12 (requisito do proprietário: "cenários temporários lado a lado")

Comparar **o plano atual com até N alternativas** ao mesmo tempo, antes de decidir, sem gravar nada:

1. No editor, ação **"Comparar cenários"**. O profissional monta alternativas; cada alternativa é **uma** operação do M04
   (trocar o alimento X por Y, mudar a porção de X, ou inserir a receita R com P porções numa refeição) e recebe um nome curto
   (ex.: "Peixe no almoço", "Ovo no almoço", "Frango 120 g").
2. "Comparar" calcula todas no servidor; a tela mostra o original e as alternativas **lado a lado**: energia, macros, micros com
   cobertura e diferenças em relação ao original; incompatibilidades em texto ("cobertura incompleta", "escopo diferente").
   Alternativas **nunca** são somadas entre si.
3. **"Aplicar este cenário"** em uma coluna usa a confirmação já existente do M04 (só grava se o rascunho não mudou desde a
   comparação). As demais são descartadas.
4. Sair do editor, trocar de paciente, salvar outra alteração ou recarregar **descarta** os cenários (aviso antes de descartar
   quando a navegação permitir; sem promessa de recuperação). Nada fica no navegador.

**Fora desta proposta (fase posterior):** alternativa composta por **várias** operações (ex.: "dia vegetariano" trocando 3 itens
em refeições diferentes), comparação com referências DRI (bloqueada por direitos), sugestão automática de alternativas.

## Perguntas abertas para a persona

- Quantas alternativas lado a lado são úteis (2, 3, 4)? Celular?
- Onde iniciar: a partir do item ("Simular alteração" ganha "Adicionar como cenário") ou painel próprio?
- Uma operação por alternativa resolve o uso real, ou a alternativa composta é essencial já na primeira entrega?
