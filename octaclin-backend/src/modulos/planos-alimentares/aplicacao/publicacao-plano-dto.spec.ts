import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PrecondicaoEdicaoPlanoDto, PublicacaoPlanoDto } from './dtos-edicao-plano';
import { ServicoPlanosAlimentares } from './servico-planos-alimentares';
import { ConferenciaRestricoesPublicacao } from './conferencia-restricoes-publicacao';
import { ModuloPlanosAlimentares } from '../modulo-planos-alimentares';

// FOOD06 P4-2a: contrato da publicação e ligação da conferência no módulo de planos.
const erros = (tipo: new () => object, v: unknown) => validateSync(plainToInstance(tipo, v) as object, { whitelist: true, forbidNonWhitelisted: true });

describe('PublicacaoPlanoDto', () => {
  it('aceita a impressão de 64 hexadecimais minúsculos ou a ausência dela', () => {
    expect(erros(PublicacaoPlanoDto, { restricoesConferidas: 'a'.repeat(64) })).toEqual([]);
    expect(erros(PublicacaoPlanoDto, {})).toEqual([]);
  });
  it('recusa impressão fora do formato', () => {
    for (const v of ['A'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), 1, null, ['a'.repeat(64)]]) {
      expect(erros(PublicacaoPlanoDto, { restricoesConferidas: v }).length).toBeGreaterThan(0);
    }
  });
  it('revisar e demais transições não aceitam o campo', () => {
    expect(erros(PrecondicaoEdicaoPlanoDto, { restricoesConferidas: 'a'.repeat(64) }).length).toBeGreaterThan(0);
  });
});

describe('ligação no módulo de planos (fail-closed no bootstrap)', () => {
  it('ServicoPlanosAlimentares recebe a conferência por injeção e o módulo a registra', () => {
    const tipos = Reflect.getMetadata('design:paramtypes', ServicoPlanosAlimentares) as unknown[];
    expect(tipos[7]).toBe(ConferenciaRestricoesPublicacao);
    expect(Reflect.getMetadata('optional:paramtypes', ServicoPlanosAlimentares) ?? []).toEqual([]);
    expect(Reflect.getMetadata('providers', ModuloPlanosAlimentares)).toContain(ConferenciaRestricoesPublicacao);
  });
});
