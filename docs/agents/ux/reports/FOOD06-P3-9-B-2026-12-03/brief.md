# Brief — FOOD06 P3-9, etapa B: lista de pendências da carteira (implementada)

- **Etapa:** B (primeira interface utilizável). Implementação local em branch, flags desligadas; ninguém real usou. Cenários e
  nomes sintéticos. Sem capturas: descrição textual do que a tela mostra, conferida nos testes automatizados (Playwright, desktop
  e celular).
- **Paciente: N/A.** Só o console do profissional muda; nada no portal, notificações ou documentos.
- **Etapa A:** `../FOOD06-P3-9-A-2026-12-03/consolidado.md` (NUX-A1, A2 e A5 aplicados; A3 e A4 aguardam o proprietário).

## O que a tela mostra

Página "Hoje", seção "Pendentes", primeiro bloco (antes de "Formulários pendentes" e "Tarefas vencidas"). Só para o profissional;
a colaboradora é levada para fora do painel, como já acontecia.

- Título: **"Restrições para conferir"**; abaixo: "Informações para conferir e pedidos para responder, enviados pelo portal."
- Uma linha por paciente, mais antigas primeiro:
  - **Júlia Sintética** — "2 itens · o mais antigo chegou em 12/11/2026" — botão-link "Abrir restrições" (leitor de tela:
    "Abrir restrições de Júlia Sintética"), que abre a ficha direto na aba "Restrições".
  - **Marcos Sintético** — "1 item · chegou em 01/12/2026" — "Abrir restrições".
- Mais de 50 pacientes: mostra 50 e o aviso "Mostrando os 50 pacientes com pendências mais antigas."
- Vazio: "Nada do portal para conferir" / "Informações e pedidos enviados pelo portal aparecerão aqui."
- Carregando: esqueleto com rótulo "Carregando restrições para conferir".
- Falha: "Não foi possível carregar as restrições para conferir." / "Tente de novo em instantes." e botão "Tentar de novo".
- Sem a permissão clínica ou com a área desligada: o bloco não aparece (nenhum texto).
- Ao voltar para a aba do navegador ou pelo botão "voltar", a lista é lida de novo.
- Conta: declarações do portal esperando conferência e pedidos de correção/remoção ainda não respondidos (novos ou em análise).
  Confirmar, rejeitar ou responder tira o item. Pedido cancelado pelo paciente não conta. Pacientes arquivados ou excluídos não
  aparecem. Pendências registradas pela colaboradora não entram.

## Cenários sintéticos

1. Ana abre "Hoje" de manhã: Júlia (2 itens, o mais antigo há 3 semanas) e Marcos (1 pedido, há 2 dias).
2. Ana abre Júlia, confirma uma e rejeita outra, e volta pelo botão "voltar": Júlia some.
3. Ana deixa "Hoje" aberto numa aba; Marcos manda um pedido; Ana volta para a aba.
4. A rede cai ao abrir "Hoje".
5. Ana usa só o teclado no celular.

## Perguntas ao revisor

1. A linha basta para decidir por onde começar? (A3/A4 já estão com o proprietário; não repetir.)
2. A posição antes de "Formulários pendentes" está certa?
3. Algum estado (vazio, falha, área desligada, mais de 50) confunde ou esconde risco?
