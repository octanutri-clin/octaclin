import { ConflictException } from '@nestjs/common';

/**
 * Decisão do proprietário (2026-12-08): ficha em DELETION_PENDING mantém a leitura da equipe e nega
 * novas escritas clínicas; DELETED bloqueia tudo (filtrado na consulta). Allowlist: qualquer estado
 * ausente ou desconhecido falha fechado.
 */
export const MENSAGEM_ESCRITA_CLINICA_BLOQUEADA = 'Ficha em processo de eliminação: novas alterações clínicas estão bloqueadas.';

const ESTADOS_QUE_ACEITAM_ESCRITA_CLINICA = new Set(['ACTIVE', 'ARCHIVED', 'RETENTION_HELD']);

export type FinalidadeAcessoClinico = 'leitura' | 'escrita_clinica';

export function exigirFichaAceitaEscritaClinica(status: string | null | undefined): void {
  if (!status || !ESTADOS_QUE_ACEITAM_ESCRITA_CLINICA.has(status)) {
    throw new ConflictException(MENSAGEM_ESCRITA_CLINICA_BLOQUEADA);
  }
}
