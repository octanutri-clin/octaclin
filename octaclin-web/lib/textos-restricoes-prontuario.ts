/**
 * Textos da aba "Restrições" do prontuário (FOOD06 P3-3), para a equipe. Fonte única; o teste
 * `scripts/restricoes-prontuario.spec.ts` barra termos técnicos. Os rótulos vêm do plano §5.
 */
export const TEXTOS_RESTRICOES_PRONTUARIO = Object.freeze({
  titulo: "Restrições alimentares",
  avisoSemAlerta: "Estes registros ainda não geram alerta automático no plano alimentar. Confira antes de prescrever.",
  vazioCompleto: "Nenhuma restrição registrada. Ausência de registro não significa ausência de restrição.",
  vazioAutoria: "Você vê apenas os registros que fez. Outros registros podem existir.",
  avisoAutoria: "Você vê só os registros que fez. Confirmar ou rejeitar restrições exige profissional com permissão clínica.",
  grupoPendentes: "Para conferir",
  grupoConfirmadas: "Confirmadas",
  grupoReavaliacao: "Em reavaliação",
  grupoRecolhidas: "Inativas e rejeitadas",
  tipoNaoInformado: "Tipo não informado pelo paciente",
  semNomeCatalogo: "Item de catálogo (nome indisponível nesta tela)",
  observacao: "Observação da equipe",
  registradaEm: (data: string) => `Registrada em ${data}`,
  // Registro
  tituloRegistrar: "Registrar restrição",
  ajudaRegistrar: "O registro fica para conferência; confirmar é um passo separado.",
  rotuloTipo: "Tipo",
  rotuloAlimento: "Alimento ou item",
  ajudaAlimento: "Até 200 caracteres.",
  rotuloGravidade: "Gravidade",
  rotuloObservacao: "Observação (opcional, só a equipe vê)",
  ajudaObservacao: "Até 1000 caracteres. Quebras de linha viram espaço.",
  avisoQuebraLinha: "As quebras de linha foram trocadas por espaços.",
  botaoRegistrar: "Registrar para conferência",
  registrado: (alimento: string) => `${alimento} foi registrado para conferência.`,
  erroAlimento: "Informe o alimento ou item.",
  erroTipo: "Escolha o tipo.",
  // Confirmar e rejeitar
  botaoConfirmar: "Confirmar",
  botaoRejeitar: "Rejeitar",
  confirmarTitulo: (descricao: string) => `Confirmar ${descricao}?`,
  confirmarTexto: "A restrição passa a valer como confirmada no acompanhamento deste paciente.",
  confirmarNaoSabe: "O tipo e a gravidade continuam não informados. Depois de confirmar, use \"Corrigir registro\" para informá-los.",
  descricaoNaoSabe: "restrição de tipo não informado",
  linkRegistrar: "Ir para registrar restrição",
  // C-01 (UX C final da P3, aprovado em 2026-12-03): o portal mostra a rejeitada por 30 dias como "Revisada" (PUX-01/05).
  avisoRejeicaoPaciente:
    'O paciente não é avisado automaticamente. No portal, ele verá esta informação por 30 dias como "Revisada", sem a sua justificativa. Combine como avisá-lo.',
  confirmado: (descricao: string) => `${descricao} foi confirmada.`,
  rejeitarTitulo: (descricao: string) => `Rejeitar ${descricao}?`,
  rotuloJustificativa: "Justificativa (só a equipe vê)",
  ajudaJustificativa: "Obrigatória. Até 4000 caracteres.",
  erroJustificativa: "Escreva a justificativa.",
  botaoConfirmarRejeicao: "Rejeitar registro",
  rejeitado: (descricao: string) => `${descricao} foi rejeitada.`,
  manter: "Voltar",
  // P3-4a: ações protegidas sobre restrição confirmada
  botaoReavaliar: "Marcar para reavaliação",
  ajudaReavaliar: "A restrição continua valendo enquanto é reavaliada.",
  reavaliarTitulo: (descricao: string) => `Marcar ${descricao} para reavaliação?`,
  reavaliado: (descricao: string) => `${descricao} foi marcada para reavaliação e continua valendo.`,
  botaoManterConfirmada: "Manter como confirmada",
  ajudaManterConfirmada: "Encerra a reavaliação sem mudar a restrição.",
  manterTitulo: (descricao: string) => `Encerrar a reavaliação de ${descricao}?`,
  mantida: (descricao: string) => `${descricao} continua confirmada.`,
  botaoInativar: "Inativar",
  inativarTitulo: (descricao: string) => `Inativar ${descricao}?`,
  ajudaInativar: "Use quando a restrição deixou de valer. Para trocar tipo, alimento ou gravidade, prefira \"Corrigir registro\".",
  rotuloMotivo: "Motivo",
  escolhaMotivo: "Escolha o motivo",
  erroMotivo: "Escolha o motivo.",
  rotuloJustificativaInativar: "Justificativa (só a equipe vê)",
  ajudaJustificativaInativar: "Obrigatória. Até 1000 caracteres. Quebras de linha viram espaço.",
  botaoContinuar: "Continuar",
  inativarConfirmacao: (tipo: string, alimento: string) => `Você está inativando ${tipo} confirmada: ${alimento}. O histórico é preservado.`,
  botaoInativarTipo: (tipo: string) => `Inativar ${tipo}`,
  inativado: (descricao: string) => `${descricao} foi inativada. O histórico foi preservado.`,
  // "Corrigir registro" (NUX-01): a nova é registrada e confirmada antes de a antiga ser inativada.
  botaoCorrigir: "Corrigir registro",
  ajudaCorrigir: "A restrição atual continua valendo até a nova estar confirmada. São três passos: registrar a nova, confirmá-la e inativar a atual.",
  corrigirTitulo: (descricao: string) => `Corrigir ${descricao}`,
  passoCorrecao: (n: number) => `Passo ${n} de 3`,
  passoRegistrarNova: "Registrar a restrição corrigida",
  passoConfirmarNova: "Confirmar a restrição corrigida",
  passoInativarAntiga: "Inativar a restrição anterior",
  botaoRegistrarNova: "Registrar a corrigida",
  botaoConfirmarNova: "Confirmar a corrigida",
  novaRegistrada: "A restrição corrigida foi registrada. Confirme-a para seguir.",
  novaConfirmada: "A restrição corrigida foi confirmada. Agora inative a anterior.",
  correcaoConcluida: (descricao: string) => `Correção concluída: a restrição anterior (${descricao}) foi inativada e a corrigida está confirmada.`,
  correcaoParouRegistro: "A correção parou no passo 1. Se a corrigida chegou a ser registrada, ela aparece em \"Para conferir\"; a restrição antiga continua valendo.",
  correcaoNovaIndisponivel: "A correção parou no passo 3: a restrição corrigida não está mais confirmada. A anterior continua ativa; confira a lista.",
  correcaoSemNova: "A anterior foi inativada, mas a restrição corrigida não está mais confirmada. Confira a lista e registre de novo se for preciso.",
  avisoConferenciaGeral: "A conferência geral das restrições volta para \"não conferida\" e precisa ser refeita com o paciente.",
  erroCaracteres: "Remova caracteres invisíveis ou especiais da justificativa.",
  correcaoParouConfirmacao: "A correção parou no passo 2. A corrigida está em \"Para conferir\" e a restrição antiga continua valendo. Para concluir, confirme a corrigida e depois inative a anterior.",
  correcaoParouInativacao: "A correção parou no passo 3. A nova já está confirmada e a anterior continua ativa. Para concluir, inative a anterior.",
  detalheAnterior: (gravidade: string | null, data: string) => `Anterior: ${gravidade ? `gravidade ${gravidade.toLocaleLowerCase("pt-BR")}, ` : ""}registrada em ${data}.`,
  motivoEscolhido: (motivo: string) => `Motivo: ${motivo}.`,
  avisoPortalInativar: "O paciente deixa de ver esta restrição no portal e não recebe aviso automático. Combine como avisá-lo.",
  avisoPortalCorrecao: "No portal, o paciente deixa de ver a anterior e passa a ver a corrigida, sem aviso automático. Combine como avisá-lo.",
  justificativaCorrecao: (descricao: string) => `Substituída por registro corrigido de ${descricao}.`,
  fecharCorrecao: "Parar a correção aqui",
  // P3-4b: reconfirmação de 180 dias (Q10). É uma atestação: o sistema não verifica que a pergunta ocorreu.
  botaoReconfirmar: "Registrar reconfirmação",
  tituloReconfirmar: "Reconfirmar as restrições com o paciente",
  ajudaReconfirmar: "Registre o que o paciente ou responsável disse ao ser perguntado. Só \"Lista atual correta\" e \"Sem restrições declaradas\" renovam a conferência por 180 dias.",
  rotuloMeio: "Como foi a conversa",
  escolhaMeio: "Escolha como foi",
  erroMeio: "Escolha como foi a conversa.",
  rotuloResultado: "O que o paciente ou responsável disse",
  erroResultado: "Escolha o resultado.",
  atestacao: "Confirmo que perguntei ao paciente ou responsável sobre alergias, intolerâncias e outras restrições alimentares por este meio.",
  erroAtestacao: "Marque a confirmação para registrar.",
  confirmacaoAusencia: "Confirmo que o paciente ou responsável declarou não ter alergias, intolerâncias nem outras restrições alimentares.",
  erroConfirmacaoAusencia: "Marque a confirmação da declaração de ausência.",
  avisoInvalidaConferencia: "Este registro faz a conferência geral voltar para \"não conferida\" até uma nova reconfirmação que a renove. As restrições confirmadas continuam valendo.",
  avisoAlteracaoInformada: "Depois, registre ou corrija as restrições informadas.",
  motivoPendentes: "Indisponível: há registros esperando conferência. Confirme ou rejeite antes.",
  motivoSemAlteracaoSemConfirmadas: "Indisponível: não há restrição confirmada. Se o paciente não tem restrições, use \"Sem restrições declaradas\".",
  motivoSemAlteracaoComConfirmadas: "Indisponível: a conferência anterior registrou ausência, mas agora há restrição confirmada.",
  motivoAusenciaComConfirmadas: "Indisponível: há restrição confirmada. Se o paciente informou que alguma deixou de existir, revise-a na lista; senão, escolha outra opção.",
  semRenovacaoDisponivel: "Nesta situação nenhuma opção renova a conferência. Confira primeiro os registros que esperam conferência.",
  reconfirmacaoIncerta: "Não conseguimos confirmar se a reconfirmação foi registrada. Tente de novo por aqui, com as mesmas respostas: fechar agora pode registrar duas vezes.",
  respostasTravadas: "As respostas ficam travadas até confirmarmos o registro anterior.",
  alvoIndisponivel: "Esta restrição mudou e não está mais disponível para reconfirmação. Feche e confira a lista.",
  botaoRegistrarReconfirmacao: "Registrar",
  reconfirmado: (resultado: string) => `Reconfirmação registrada: ${resultado}.`,
  avaliacaoNecessaria: "Inicie a conferência geral para poder reconfirmar.",
  // Individual
  botaoReconfirmarIndividual: "Reconfirmar com o paciente",
  tituloReconfirmarIndividual: (descricao: string) => `Reconfirmar ${descricao}`,
  individualNaoRenova: "A reconfirmação de uma restrição não renova a conferência geral.",
  propositoIndividual: "Registra que esta restrição foi perguntada ao paciente; ela continua confirmada.",
  // PUX-03 (etapa B): a individual atesta só a conversa sobre aquela restrição, não sobre todas.
  atestacaoIndividual: (descricao: string) => `Confirmo que perguntei ao paciente ou responsável sobre ${descricao} por este meio.`,
  // PUX-01 (etapa B): a alteração relatada precisa virar registro; o foco vai para o formulário.
  // P3-4c (NUX-01c): pendência explícita de alteração informada ainda sem registro.
  alteracaoSemRegistro: (iso: string) =>
    `Em ${data(iso)}, foi informada uma alteração nas restrições e nenhuma restrição foi registrada depois. Registre o que o paciente relatou. Se você já inativou ou corrigiu a restrição, registre uma nova reconfirmação.`,
  // P3-4d (decisão do proprietário, NUX-02 da P3-4c): o resultado descreve a lista atual, depois de tratar a alteração.
  orientacaoAposTratarAlteracao:
    'Se você já inativou ou corrigiu o que o paciente relatou, escolha o resultado que descreve a lista agora: "Lista atual correta" se ela está correta, ou "Sem restrições declaradas" se não restou nenhuma. Se ainda não tratou, volte e trate antes de registrar.',
  botaoRegistrarRelatada: "Registrar restrição relatada",
  reconfirmadoAlteracao: "Reconfirmação registrada: Alteração informada. Registre ou corrija agora, no formulário, o que o paciente informou.",
  // Avaliação
  tituloAvaliacao: "Conferência geral das restrições",
  avaliacaoAusente: "A conferência geral das restrições deste paciente ainda não foi iniciada.",
  ajudaIniciarAvaliacao: "Iniciar não confere nenhuma restrição: só abre o registro usado para reconfirmar as restrições com o paciente.",
  pendentesNaConferencia: (n: number) => (n === 1 ? "1 registro ainda aguarda conferência." : `${n} registros ainda aguardam conferência.`),
  botaoIniciarAvaliacao: "Iniciar conferência",
  avaliacaoIniciada: "Conferência iniciada.",
  // Estados
  indisponivel: "Esta área ainda não está disponível.",
  semPermissao: "Não foi possível abrir esta informação com esta conta.",
  carregarFalhou: "Não foi possível carregar agora. Tente de novo em instantes.",
  mudou: "Esta informação mudou ou um limite foi atingido. A lista foi recarregada; confira antes de tentar de novo.",
  incerto: "Não conseguimos confirmar se a ação foi concluída. Confira a lista antes de tentar de novo.",
  invalida: "Revise os campos destacados.",
  sessao: "Sua sessão terminou. Entre novamente.",
  tentarNovamente: "Tentar novamente",
});

const TIPOS: Readonly<Record<string, string>> = Object.freeze({
  alergia_alimentar: "Alergia alimentar",
  intolerancia_alimentar: "Intolerância alimentar",
  doenca_ou_condicao_com_restricao: "Doença ou condição com restrição",
  outra_restricao_clinica: "Outra restrição clínica",
});

/** Opções do formulário de registro (valor simples → rótulo). Preferência não entra neste fluxo (Q8). */
export const OPCOES_TIPO_REGISTRO = Object.freeze([
  { valor: "alergia", rotulo: "Alergia alimentar" },
  { valor: "intolerancia", rotulo: "Intolerância alimentar" },
  { valor: "condicao", rotulo: "Doença ou condição com restrição (ex.: doença celíaca)" },
  { valor: "outra", rotulo: "Outra restrição clínica" },
  { valor: "escolha", rotulo: "Escolha alimentar" },
] as const);

export const OPCOES_MOTIVO_INATIVACAO = Object.freeze([
  { valor: "registro_incorreto", rotulo: "Registro incorreto" },
  { valor: "informacao_clinica_revisada", rotulo: "Informação clínica revisada" },
  { valor: "solicitacao_fundamentada", rotulo: "Solicitação fundamentada do paciente" },
  { valor: "outro", rotulo: "Outro" },
] as const);

export const OPCOES_MEIO_RECONFIRMACAO = Object.freeze([
  { valor: "presencial", rotulo: "Presencial" },
  { valor: "teleconsulta", rotulo: "Teleconsulta" },
  { valor: "portal", rotulo: "Pelo portal" },
  { valor: "contato_documentado", rotulo: "Contato documentado" },
] as const);

export const OPCOES_RESULTADO_RECONFIRMACAO = Object.freeze([
  { valor: "sem_alteracao", rotulo: "Lista atual correta" },
  { valor: "alteracao_informada", rotulo: "Alteração informada" },
  { valor: "pendencia_mantida", rotulo: "Pendência mantida (não foi possível confirmar ou a resposta não foi clara)" },
  { valor: "sem_restricoes_declaradas", rotulo: "Sem restrições declaradas" },
] as const);
export const rotuloResultadoReconfirmacao = (r: string) => OPCOES_RESULTADO_RECONFIRMACAO.find((o) => o.valor === r)?.rotulo ?? "Resultado não reconhecido";

export const OPCOES_GRAVIDADE = Object.freeze([
  { valor: "nao_informada", rotulo: "Não informada" },
  { valor: "leve", rotulo: "Leve" },
  { valor: "moderada", rotulo: "Moderada" },
  { valor: "grave", rotulo: "Grave" },
] as const);

export function rotuloTipoRestricao(natureza: string, subtipo?: string): string {
  if (natureza === "escolha") return "Escolha alimentar";
  if (natureza === "clinica" && subtipo && TIPOS[subtipo]) return TIPOS[subtipo];
  return "Tipo não reconhecido";
}

export function rotuloGravidade(g?: string): string {
  return OPCOES_GRAVIDADE.find((o) => o.valor === g)?.rotulo ?? "Não informada";
}

const ORIGENS: Readonly<Record<string, string>> = Object.freeze({
  profissional: "Registrada por profissional",
  colaborador: "Registrada por colaborador",
  declaracao_paciente: "Informada pelo paciente ou responsável",
  questionario_legado: "Questionário antigo",
});
export const rotuloOrigem = (o: string) => ORIGENS[o] ?? "Origem não reconhecida";

export function rotuloEstadoRestricao(estado: string, confirmacao: string): string {
  if (estado === "inativa") return "Inativa";
  if (confirmacao === "rejeitada") return "Rejeitada";
  if (estado === "em_reavaliacao") return "Em reavaliação";
  if (confirmacao === "confirmada") return "Confirmada";
  if (confirmacao === "pendente") return "Pendente de conferência";
  return "Situação não reconhecida";
}

function data(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(d);
}
export const formatarDataProntuario = (iso: string) => data(iso);

export function textoSituacaoAvaliacao(a: { situacao: string; confirmadoEm: string | null; venceEm: string | null }): string {
  if (a.situacao === "restricoes_registradas") return `Restrições conferidas em ${data(a.confirmadoEm)}. Reconferir até ${data(a.venceEm)}.`;
  if (a.situacao === "sem_restricoes_confirmadas") return `Paciente sem restrições declaradas, conferido em ${data(a.confirmadoEm)}. Reconferir até ${data(a.venceEm)}.`;
  return "Restrições ainda não conferidas com o paciente. As restrições confirmadas continuam valendo.";
}

/** Aviso do prazo de reconfirmação (Q2): só aparece vencida ou a 30 dias ou menos do vencimento. */
export function textoPrazoAvaliacao(p: { tipo: string; dias: number | null }, venceEm: string | null): string {
  // NUX-02 (etapa B): vencer não tira a validade das restrições confirmadas (Q2); NUX-03: o dia-limite é "vence hoje".
  if (p.tipo === "vencida") return `A conferência geral venceu em ${data(venceEm)}. As restrições confirmadas continuam valendo; reconfira com o paciente.`;
  if (p.tipo === "vence_em_breve" && p.dias === 0) return `A conferência geral vence hoje (${data(venceEm)}).`;
  if (p.tipo === "vence_em_breve") return `A conferência geral vence em ${p.dias} ${p.dias === 1 ? "dia" : "dias"} (${data(venceEm)}).`;
  return "";
}

/**
 * FOOD06 P4-1 (NUX-C6): bloco só de leitura no editor do plano. Textos provisórios (etapa UX A, 2026-12-04), pendentes do
 * proprietário. Nunca prometem conferência automática nem compatibilidade.
 */
export const TEXTOS_RESTRICOES_PLANO = Object.freeze({
  titulo: "Restrições alimentares",
  abrir: "Abrir restrições",
  irParaConferir: "Ver o que falta conferir",
  mostrarTodas: "Mostrar todas",
  mostrarMenos: "Mostrar menos",
  voltarAoPlano: "Voltar ao plano alimentar",
  paraConferir: (n: number) => (n === 1 ? "1 informação para conferir. Ela não aparece nesta lista." : `${n} informações para conferir. Elas não aparecem nesta lista.`),
  // NUX-B2: as que ficam de fora nunca são graves (resumirRestricoesPlano mostra todas as graves).
  mais: (n: number) => (n === 1 ? "E mais 1 restrição, não grave." : `E mais ${n} restrições, nenhuma grave.`),
  // NUX-B3: não começa com "Nenhuma", para não ser lido como ausência.
  semAtivas: "Ainda não há restrições confirmadas ou em reavaliação.",
  carregando: "Carregando restrições…",
  vazioAutoria: "Você não registrou restrições para este paciente. Pode haver registros de outros profissionais que você não vê.",
  falha: "Não foi possível carregar as restrições agora. Confira a aba Restrições antes de prescrever.",
});
