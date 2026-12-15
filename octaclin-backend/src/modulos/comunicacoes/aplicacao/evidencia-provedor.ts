import { IsNull, Raw } from 'typeorm';

/**
 * R4-703-12/13: falha comprovadamente anterior ao provedor. Sem a marca de tentativa (R4-691-38) e sem nenhum
 * rastro de que o provedor recebeu a mensagem: `enviado_em` e `payload.resultadoEnvio` são gravados juntos no envio
 * aceito; `status_entrega_whatsapp` e o id externo vêm do provedor. Linhas legadas, anteriores à marca, com qualquer
 * desses rastros exigem reenvio explícito.
 */
export const SEM_EVIDENCIA_DE_PROVEDOR = {
  tentativaExternaEm: IsNull(),
  enviadoEm: IsNull(),
  statusEntregaWhatsapp: IsNull(),
  payload: Raw((coluna) => `(${coluna} -> 'resultadoEnvio') IS NULL AND (${coluna} -> 'idExterno') IS NULL`)
};

/** Chaves do payload que só o envio ou o webhook gravam; o predicado acima as trata como rastro mesmo em JSON null. */
const CHAVES_RASTRO_PROVEDOR = ['idExterno', 'resultadoEnvio'] as const;

/** R4-703-14: remove do payload de entrada as chaves reservadas ao rastro do provedor. */
export function semRastroDeProvedor(payload: Record<string, unknown>): Record<string, unknown> {
  const limpo = { ...payload };
  for (const chave of CHAVES_RASTRO_PROVEDOR) delete limpo[chave];
  return limpo;
}
