# Brief sintético — FOOD06 P3-4b, etapa B

Reconfirmação de 180 dias das restrições na aba "Restrições" do prontuário, para a equipe. Base: branch
`claude/food06-p3-4b-reconfirmacao` sobre `main` (`653cb82d`) com mudanças não commitadas. Dados sintéticos; BFF simulado;
flag desligada.

Regras já decididas (não reabrir por gosto):
- Q10: a reconfirmação é uma **atestação**. O sistema não verifica que a pergunta aconteceu. Registra meio (presencial,
  teleconsulta, portal, contato documentado) e resultado. É permitido manter a pendência sem criar uma declaração falsa de
  ausência.
- Q2: uma restrição confirmada **nunca vence**. Os 180 dias valem para a conferência geral. Vencida, gera pendência e nunca vira
  ausência de restrição.
- Só a reconfirmação **global** com "Sem alteração" ou "Sem restrições declaradas" (ausência, com confirmação explícita) renova os
  180 dias. "Alteração informada" e "Pendência mantida" fazem a conferência voltar a "não conferida". A individual nunca renova
  a global nem vale como ausência.
- O backend recusa "sem alteração" e ausência quando há registro esperando conferência, e recusa ausência quando há restrição
  confirmada. A tela antecipa isso e diz o motivo de cada opção indisponível.
- Só o profissional com a permissão clínica vê as ações. O aviso de prazo aparece só se a conferência estiver vencida ou a 30
  dias ou menos do vencimento.

Evidência: texto renderizado no Chromium, celular Pixel 5, dados sintéticos. Botões de rádio e caixas de seleção aparecem só
pelo rótulo; o texto não mostra o estado marcado nem o desabilitado: "Sem restrições declaradas" está desabilitado no primeiro
diálogo, e "Sem alteração" está desabilitado nos dois últimos.

## Conferência geral: vence em 12 dias

Conferência geral das restrições

Restrições conferidas em 17/06/2026. Reconferir até 14/12/2026.

A conferência geral vence em 12 dias (14/12/2026).

Registrar reconfirmação

## Reconfirmação global (restrições confirmadas, nada pendente), enviado vazio

Reconfirmar as restrições com o paciente

Registre o que o paciente ou responsável disse ao ser perguntado. Só "Sem alteração" e "Sem restrições declaradas" renovam a conferência por 180 dias.

COMO FOI A CONVERSA
Escolha como foi
Presencial
Teleconsulta
Pelo portal
Contato documentado

Escolha como foi a conversa.

O que o paciente ou responsável disse
Sem alteração
Alteração informada
Pendência mantida (não foi possível confirmar)
Sem restrições declaradas

Indisponível: há restrição confirmada. Para registrar ausência, inative-a antes.

Escolha o resultado.

Confirmo que perguntei ao paciente ou responsável sobre alergias, intolerâncias e outras restrições alimentares por este meio.

Marque a confirmação para registrar.

Voltar
Registrar

## Reconfirmação global: escolheu "Pendência mantida"

Reconfirmar as restrições com o paciente

Registre o que o paciente ou responsável disse ao ser perguntado. Só "Sem alteração" e "Sem restrições declaradas" renovam a conferência por 180 dias.

COMO FOI A CONVERSA
Escolha como foi
Presencial
Teleconsulta
Pelo portal
Contato documentado

Escolha como foi a conversa.

O que o paciente ou responsável disse
Sem alteração
Alteração informada
Pendência mantida (não foi possível confirmar)
Sem restrições declaradas

Indisponível: há restrição confirmada. Para registrar ausência, inative-a antes.

Este registro faz a conferência geral voltar para "não conferida" até uma nova reconfirmação sem alteração.

Confirmo que perguntei ao paciente ou responsável sobre alergias, intolerâncias e outras restrições alimentares por este meio.

Marque a confirmação para registrar.

Voltar
Registrar

## Reconfirmação individual de uma alergia confirmada

Reconfirmar alergia alimentar: Amendoim

A reconfirmação de uma restrição não renova a conferência geral.

COMO FOI A CONVERSA
Escolha como foi
Presencial
Teleconsulta
Pelo portal
Contato documentado
O que o paciente ou responsável disse
Sem alteração
Alteração informada
Pendência mantida (não foi possível confirmar)
Confirmo que perguntei ao paciente ou responsável sobre alergias, intolerâncias e outras restrições alimentares por este meio.
Voltar
Registrar

## Conferência geral: vencida há 3 dias

Conferência geral das restrições

Restrições conferidas em 02/06/2026. Reconferir até 29/11/2026.

A conferência geral venceu em 29/11/2026. Reconfira as restrições com o paciente.

Registrar reconfirmação

## Reconfirmação global sem restrições vigentes: escolheu "Sem restrições declaradas"

Reconfirmar as restrições com o paciente

Registre o que o paciente ou responsável disse ao ser perguntado. Só "Sem alteração" e "Sem restrições declaradas" renovam a conferência por 180 dias.

COMO FOI A CONVERSA
Escolha como foi
Presencial
Teleconsulta
Pelo portal
Contato documentado
O que o paciente ou responsável disse
Sem alteração

Indisponível: não há restrição confirmada. Se o paciente não tem restrições, use "Sem restrições declaradas".

Alteração informada
Pendência mantida (não foi possível confirmar)
Sem restrições declaradas
Confirmo que o paciente ou responsável declarou não ter alergias, intolerâncias nem outras restrições alimentares.
Confirmo que perguntei ao paciente ou responsável sobre alergias, intolerâncias e outras restrições alimentares por este meio.
Voltar
Registrar

## Reconfirmação global com registros esperando conferência

Reconfirmar as restrições com o paciente

Registre o que o paciente ou responsável disse ao ser perguntado. Só "Sem alteração" e "Sem restrições declaradas" renovam a conferência por 180 dias.

COMO FOI A CONVERSA
Escolha como foi
Presencial
Teleconsulta
Pelo portal
Contato documentado
O que o paciente ou responsável disse
Sem alteração

Indisponível: há registros esperando conferência. Confirme ou rejeite antes.

Alteração informada
Pendência mantida (não foi possível confirmar)
Sem restrições declaradas

Indisponível: há registros esperando conferência. Confirme ou rejeite antes.

Confirmo que perguntei ao paciente ou responsável sobre alergias, intolerâncias e outras restrições alimentares por este meio.
Voltar
Registrar
