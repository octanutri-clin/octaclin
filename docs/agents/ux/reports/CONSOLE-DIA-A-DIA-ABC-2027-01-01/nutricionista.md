# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P1, decisão sobre informação incompleta).** Cenário 1: quem não acha a ficha conclui que ela foi apagada. Aceite: a tela diz
  quantas mostra e quantas existem, e a busca percorre todas.
- **NUX-02 (P2, privacidade).** O nome buscado não deve sair da tela. Aceite: nenhum pedido ao servidor leva o texto da busca.
- **NUX-03 (P2, perda de atendimento).** Cenário 3: sem o aviso, a clínica supõe que Ana sabe do novo horário. Aceite: o aviso só aparece
  quando a consulta já começou.
- **NUX-04 (P3, fricção).** Cenário 2: o convite no celular abre a mesma janela do computador.

## Etapa B (tela executada, computador e celular)

- **NUX-B-01 (P2, risco plausível).** Depois de restaurar alguém, "Carregar mais" não pode pular uma ficha. Aceite: teste com restauração no meio.
- **NUX-B-02 (P2, risco plausível).** Se a rede falhar no meio da busca, "nenhum" seria falso. Aceite: a tela diz que a conferência ficou
  incompleta e permite tentar de novo.
- **NUX-B-03 (P3, sugestão).** A área de auditoria da clínica ainda mostra UTC.

## Etapa C (reavaliação)

Cenários 1 a 3 e 5 repetidos, sem P0 ou P1 aberto.
