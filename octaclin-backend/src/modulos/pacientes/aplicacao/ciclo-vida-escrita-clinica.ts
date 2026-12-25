import { ConflictException } from '@nestjs/common';

/**
 * Decisão do proprietário (2026-12-08): ficha em DELETION_PENDING mantém a leitura da equipe e nega
 * novas escritas clínicas; DELETED bloqueia tudo (filtrado na consulta). Allowlist: qualquer estado
 * ausente ou desconhecido falha fechado.
 */
export const MENSAGEM_ESCRITA_CLINICA_BLOQUEADA = 'Ficha em processo de eliminação: novas alterações clínicas estão bloqueadas.';

export const ESTADOS_QUE_ACEITAM_ESCRITA = ['ACTIVE', 'ARCHIVED', 'RETENTION_HELD'] as const;
const ESTADOS_QUE_ACEITAM_ESCRITA_CLINICA = new Set<string>(ESTADOS_QUE_ACEITAM_ESCRITA);

export type FinalidadeAcessoClinico = 'leitura' | 'escrita_clinica';

export function exigirFichaAceitaEscritaClinica(status: string | null | undefined): void {
  if (!status || !ESTADOS_QUE_ACEITAM_ESCRITA_CLINICA.has(status)) {
    throw new ConflictException(MENSAGEM_ESCRITA_CLINICA_BLOQUEADA);
  }
}

/**
 * CV-02 (decisão do proprietário, 2026-12-10): em DELETION_PENDING toda escrita é bloqueada, não só a
 * clínica (cadastro, agenda, tarefas, gestações...). Leitura e listagem continuam. Mesma allowlist.
 */
export const MENSAGEM_ESCRITA_FICHA_BLOQUEADA = 'Ficha em processo de eliminação: novas alterações estão bloqueadas.';

export type FinalidadeAcessoFicha = 'leitura' | 'escrita';

export function fichaAceitaEscrita(status: string | null | undefined): boolean {
  return !!status && ESTADOS_QUE_ACEITAM_ESCRITA_CLINICA.has(status);
}

export function exigirFichaAceitaEscrita(status: string | null | undefined): void {
  if (!fichaAceitaEscrita(status)) {
    throw new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA);
  }
}
