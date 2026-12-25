/** Textos literais do backend quando a ficha está em `DELETION_PENDING` (CV-02b). */
export const MENSAGENS_BACKEND_FICHA_EM_EXCLUSAO: readonly string[] = [
  'Ficha em processo de eliminação: novas alterações estão bloqueadas.',
  'Ficha em processo de eliminação: novas alterações clínicas estão bloqueadas.'
];

/** Texto para o paciente: atualizar a página ou tentar de novo não resolve, então não sugere isso. */
export const MENSAGEM_FICHA_EM_EXCLUSAO =
  'Seu cadastro está em processo de exclusão e não aceita novos registros. Se precisar, fale com quem faz seu acompanhamento.';
