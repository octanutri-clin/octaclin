# FOOD06 P3 — etapa C final (consolidada), brief comum

- **Etapa:** C (pré-conclusão da fase P3), consolidada na P3-7. Também serve de D para a próxima fase (P4).
- **Base avaliada:** `main` em `dd6547cc` (merge da #629, fim da P3-5c). Nenhum código novo nesta etapa.
- **Escopo autorizado:** reavaliar as jornadas da P3 inteira contra os achados A/B/C anteriores e as decisões do proprietário.
  Não autoriza implementação; tudo que vier daqui é recomendação para decisão ou BACKLOG.
- **O que não está em execução:** a flag da web e a flag do backend estão **desligadas**. Ninguém real usou as telas. Leitor de
  tela real e teste com pessoas (ATV-7) **não foram executados**. Os textos clínicos dependem de validação clínica (ATV-1).
  Mobile (app) é NO-GO; "mobile" abaixo é a web responsiva no celular.
- **Evidência fornecida:** textos exatos do código (abaixo), descrição das jornadas e resultados dos testes automatizados
  (Playwright desktop e celular com axe, teclado e foco; testes de contrato do BFF). Sem capturas de tela neste brief.
- **Dados:** só cenários sintéticos.

## Cenários sintéticos

- **Ana**, nutricionista autônoma, com permissão clínica para confirmar restrições.
- **Bruno**, titular de clínica, e **Carla**, colaboradora a quem Bruno deu acesso à carteira.
- **Júlia**, paciente com conta própria no portal.
- **Marcos**, que acompanha pelo portal a mãe (Dona Lia) e o filho (Theo), além de ter conta própria. Usa leitor de tela.

## Superfícies entregues na P3

### 1. Portal: "Restrições alimentares" (paciente e responsável)

- Seletor "De quem você quer ver as informações?" com "Você" e "Você acompanha como responsável" (some quando há uma pessoa só).
  Ao trocar: "Mostrando as informações de {nome}."
- Abertura: "Estas são as restrições alimentares registradas no seu acompanhamento. Solicite uma correção se alguma informação
  estiver desatualizada." (responsável: "no acompanhamento de {nome}").
- Grupos: "Alergias", "Intolerâncias", "Outras condições", "Alimentos que você evita por escolha". Gravidade **não** aparece.
- Selos por item: "Restrição registrada no seu acompanhamento" · "Informação enviada pelo portal; ainda será conferida" ·
  "Anotado por quem faz seu acompanhamento; ainda será conferido" · informação rejeitada fica visível 30 dias com
  "Revisada por quem faz seu acompanhamento. Se tiver dúvida, converse na próxima consulta."
- "Última conferência geral por quem faz seu acompanhamento: {data}. Itens marcados como "ainda será conferido" ainda não foram
  confirmados."
- "Registrar uma restrição aqui não muda seu plano alimentar automaticamente. Se algo mudou, fale com quem faz seu acompanhamento."
- Convite: "Respondeu um questionário há algum tempo? Se algo mudou, conte para quem faz seu acompanhamento. As respostas antigas
  não viram restrição automaticamente."
- Vazio: "Nenhuma restrição registrada até agora. Isso não quer dizer que você não tenha restrições. Se tiver alguma alergia ou
  restrição, fale com quem faz seu acompanhamento."
- Link "Escrever para quem faz seu acompanhamento" (vai para Mensagens do portal).
- **Informar uma restrição:** "Que tipo de restrição é?" (Alergia / Intolerância / Outra condição de saúde / Não sei dizer /
  Evito por escolha, cada um com uma frase de ajuda); "Qual alimento?" ("Um alimento por vez. Exemplo: amendoim, leite,
  camarão."); aviso de urgência (rascunho clínico): "Se você tiver uma reação forte agora, como falta de ar ou inchaço na boca ou
  na garganta, procure atendimento de urgência ou ligue 192 (SAMU)."; sucesso: "Enviamos a informação. Quem faz seu
  acompanhamento vai conferir. Em caso de dúvida ou sintomas, fale com quem faz seu acompanhamento."
- **Pedir correção ou remoção** de um item: "Corrigir esta informação" / "Remover esta informação"; texto obrigatório; sucesso
  "Pedido enviado. A informação atual continua valendo até quem faz seu acompanhamento conferir."
- **Pedidos** ("Seus pedidos" / "Pedidos sobre {nome}"):
  - aberto, autor: "Você pediu uma correção" + "A informação atual continua valendo até quem faz seu acompanhamento conferir.";
    botão "Cancelar pedido" → "Cancelar este pedido?" / "Sim, cancelar pedido" / "Não, manter pedido" (foco no "manter");
  - aberto, feito por outro responsável: "Pedido de correção feito por outra pessoa que acompanha {nome}" (sem botão);
  - em análise: "Sua solicitação está sendo analisada";
  - atendido: "Sua informação foi revisada e atualizada" (+ "Veja na lista acima como ela ficou." só quando o cartão não mostra a
    situação de hoje);
  - parcial: "Sua informação foi atualizada parcialmente";
  - sem alteração: "Sua solicitação foi analisada. Sua informação continua como estava.";
  - decidido: "Resposta de quem faz seu acompanhamento: {texto escrito pelo profissional}";
  - **P3-5c**, em todo pedido decidido: "Hoje na sua lista: {alimento}" com o selo do item em linha própria, ou "Esta informação
    não aparece mais na sua lista. A resposta acima explica o que foi feito."
- Limites antecipados: 50 informações esperando conferência, 50 pedidos abertos; resultado incerto permite repetir com segurança
  ("não vamos registrar duas vezes") ou "Descartar e conferir a lista".

### 2. Prontuário: aba "Restrições" (profissional e colaborador)

- Aviso fixo: "Estes registros ainda não geram alerta automático no plano alimentar. Confira antes de prescrever."
- Lista por estado (pendente, confirmada, em reavaliação; inativas e rejeitadas recolhidas), origem ("Registrada por
  profissional", "Registrada por colaborador", "Informada pelo paciente ou responsável"), "Tipo não informado pelo paciente"
  quando o paciente escolheu "Não sei dizer".
- Vazio do profissional: "Nenhuma restrição registrada. Ausência de registro não significa ausência de restrição."
  Colaborador: "Você vê só os registros que fez. Confirmar ou rejeitar restrições exige profissional com permissão clínica."
- Registrar ("O registro fica para conferência; confirmar é um passo separado."), confirmar, rejeitar, reavaliar ("A restrição
  continua valendo enquanto é reavaliada."), inativar em dois passos ("Você está inativando {tipo} confirmada: {alimento}. O
  histórico é preservado."; justificativa até 1000 caracteres, quebras viram espaço) e **Corrigir registro** em três passos
  (registrar a nova, confirmar a nova, só então inativar a anterior; se parar, a tela diz em qual passo e a anterior continua
  valendo).
- Avisos ao profissional de que o paciente "deixa de ver no portal e não recebe aviso automático. Combine como avisá-lo."
- **Conferência geral de 180 dias:** iniciar, reconfirmar ("Lista atual correta", "Alteração informada", "Pendência mantida",
  "Sem restrições declaradas"), meio da conversa, atestação; aviso de prazo ("vence em N dias", "vence hoje", "venceu em…");
  opções indisponíveis com o motivo; marca de "alteração informada" ainda sem registro, com orientação para tratar antes de
  reconfirmar.

### 3. Prontuário: "Solicitações do paciente" (profissional)

- "Pedidos de correção ou remoção feitos pelo portal. O pedido não muda a restrição: altere-a na lista acima e depois registre a
  resposta aqui."
- Esperando resposta primeiro; respondidas recolhidas; "Mostrando as 100 mais recentes."
- "Iniciar análise" explícito ("O paciente passa a ver que o pedido está sendo analisado.").
- Diálogo "Responder ao pedido do paciente": o que o paciente escreveu, situação atual da restrição, "O que foi feito com este
  pedido" (Alterei a restrição / Não alterei…), "O paciente verá este texto no portal." × "Anotação para a equipe (opcional)" —
  "Fica só no prontuário: não aparece para o paciente.", "Prévia do que o paciente verá no portal", ajuda de coerência, "Ir para
  a restrição" mantendo o rascunho só em memória.
- 409 e resultado incerto recarregam a lista e mantêm o texto digitado.

### 4. Equipe

- "Colaboradores na sua carteira" (menu da conta, só o titular): "Quem você adicionar aqui pode registrar informações de
  restrição para conferência e cuidar de quem acompanha pelo portal em todos os seus pacientes, inclusive os futuros, até você
  remover o acesso. Colaboradores nunca confirmam restrições."
- "Quem acompanha pelo portal" (na ficha do paciente): busca por e-mail exato, conferência de identidade e vínculo ("Documento
  apresentado", "Presencial", "Procuração", "Outro"), "Registrar como responsável", remover com aviso do que acontece com os
  pedidos já feitos.

## Decisões do proprietário já tomadas (não reabrir sem fato novo)

- Selo neutro "enviada pelo portal"; "quem faz seu acompanhamento" em todo o portal; gravidade fora do portal; "Não sei dizer"
  grava outra restrição clínica com a marca "não sabia classificar"; confirmar sempre separado de registrar.
- Sem aviso ao paciente quando a equipe inativa uma restrição (NUX-21); o portal só mostra vigentes; histórico de revogados no
  BACKLOG.
- PUX-01 e PUX-04 da P3-5: textos de "atendido" e "sem alteração" acima, aplicados na #628 e na #629.
- **2026-12-03, sobre a P3-5c:** o selo "ainda será conferido" **fica como está** ao lado da resposta, e será observado no ATV-7;
  "Hoje na sua lista" aparece em **todos** os pedidos decididos, não só no mais recente de cada item.
- NUX-06 da P3-5: "Iniciar análise" continua explícito; revisitar no ATV-7.
- Condição de ativação NUX-26: a escrita do portal só liga junto com a tela do profissional que mostra as pendências.

## BACKLOG conhecido (não reabrir como achado novo)

Aviso de duplicata; indicador no cabeçalho da ficha; legenda dos selos; aviso ao paciente quando um pedido é decidido; autor das
ações (quem analisou, quem respondeu, quem conferiu); separar as causas do 409; contador de solicitações fora da seção; histórico
de reconfirmações e de revogados; "substituir" atômico no backend; vínculo "correção de"; campo de reação (NUX-25); link externo
de contato configurável; frase padrão para correção que terminou em remoção.

## Testes automatizados que passaram no CI da `main` (não são prova de compreensão)

Playwright desktop e celular nas quatro superfícies, com axe (WCAG 2.0/2.1 A/AA) por região, jornadas só com teclado, foco
devolvido depois dos diálogos, troca de pessoa com resposta tardia, nada clínico em Web Storage/IndexedDB/Cache Storage.

## Pedido aos revisores

Reavaliar as jornadas **da fase inteira**, de ponta a ponta e entre superfícies (por exemplo: o paciente informa → o profissional
vê a pendência → confirma ou rejeita → o paciente vê o resultado; o paciente pede correção → o profissional corrige em três passos
e responde → o paciente vê "Hoje na sua lista"). Apontar só o que ainda falta para a P3 estar coerente, ou o que deve ser
observado no ATV-7. Formato de cada achado: cenário, objetivo, comportamento, dificuldade, evidência ou hipótese, impacto,
sugestão, aceite mensurável, prioridade (P0–P3) e estado sugerido (APROVAR, AVALIAR, JÁ COBERTO, REJEITAR, BACKLOG). Responder
sem usar ferramentas.
