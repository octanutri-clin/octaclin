# Brief sintético — FOOD06 P3-4c, etapa B

Marca de "alteração informada sem restrição registrada" na conferência geral da aba "Restrições" do prontuário, para a
equipe (decisão do proprietário de 2026-12-02 sobre o NUX-01 (c) da P3-4b). Base: branch
`claude/food06-p3-4c-alteracao-pendente` sobre `main` (`51e99581`), mudanças não commitadas. Dados sintéticos; BFF simulado;
flag desligada.

Regras já decididas (não reabrir por gosto):
- "Alteração informada" numa reconfirmação geral faz a conferência voltar a "não conferida"; as restrições confirmadas continuam
  valendo (Q2). O diálogo já avisa antes e leva o foco ao formulário de registro (P3-4b, PUX-01).
- A marca aparece quando a **última** reconfirmação geral foi "Alteração informada" e nenhuma restrição foi registrada depois
  dela (registro depois rejeitado não conta). Some quando uma restrição é registrada depois ou quando há nova reconfirmação geral.
- Só o profissional com a permissão clínica vê a conferência geral e a marca. Quem atestou e o meio não aparecem (NUX-10 segue
  em BACKLOG).
- Se a alteração foi tratada sem registro novo (inativar ou corrigir), a marca só some com uma nova conferência geral: a tela
  não sabe que a alteração foi tratada.

Evidência: texto renderizado no Chromium, celular Pixel 5, dados sintéticos, depois de "Alteração informada" em 30/11/2026 e
duas restrições confirmadas antigas.

## Conferência geral com a marca

Conferência geral das restrições

Restrições ainda não conferidas com o paciente. As restrições confirmadas continuam valendo.

Em 30/11/2026, foi informada uma alteração nas restrições e nenhuma restrição foi registrada depois. Registre o que o paciente
relatou ou, se a alteração já foi tratada de outra forma, faça uma nova conferência.

[botão] Registrar restrição relatada  → leva o foco ao campo "Tipo" do formulário de registro
[botão] Registrar reconfirmação

## Quando a marca não aparece

- Restrição registrada depois de 30/11/2026 (mesmo pendente de conferência).
- Última conferência geral foi "Sem alteração", "Pendência mantida" ou "Sem restrições declaradas".
- Colaborador ou profissional sem a permissão clínica (não veem a conferência geral).

Perguntas: a marca é clara e acionável para a nutricionista? O texto cria falsa segurança ou falso alarme? A saída "nova
conferência" faz sentido quando a alteração foi uma remoção (inativar) ou correção?
