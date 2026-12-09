import { ConflictException } from '@nestjs/common';
import { exigirFichaAceitaEscritaClinica, MENSAGEM_ESCRITA_CLINICA_BLOQUEADA } from './ciclo-vida-escrita-clinica';

describe('ciclo de vida: nova escrita clínica', () => {
  it.each(['ACTIVE', 'ARCHIVED', 'RETENTION_HELD'])('aceita ficha %s', status => {
    expect(() => exigirFichaAceitaEscritaClinica(status)).not.toThrow();
  });
  it('DELETION_PENDING nega com 409 e mensagem fixa, sem dado da ficha', () => {
    expect(() => exigirFichaAceitaEscritaClinica('DELETION_PENDING')).toThrow(ConflictException);
    expect(() => exigirFichaAceitaEscritaClinica('DELETION_PENDING')).toThrow(MENSAGEM_ESCRITA_CLINICA_BLOQUEADA);
  });
  it.each(['DELETED', undefined, null, '', 'OUTRO'])('falha fechado para %p (estado eliminado, ausente ou desconhecido)', status => {
    expect(() => exigirFichaAceitaEscritaClinica(status as string)).toThrow(ConflictException);
  });
});
