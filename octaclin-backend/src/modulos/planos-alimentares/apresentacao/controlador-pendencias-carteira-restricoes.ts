import { Body, Controller, Header, HttpCode, HttpException, InternalServerErrorException, Post, UseFilters, UseGuards } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { Papeis, Permissoes, UsuarioAtual } from '../../auth/apresentacao/decorators';
import { GuardaJwt } from '../../auth/apresentacao/guarda-jwt';
import { GuardaPapeis } from '../../auth/apresentacao/guarda-papeis';
import { GuardaPermissoes } from '../../auth/apresentacao/guarda-permissoes';
import { FeatureFlag, GuardaFeatureFlag } from '../../../infraestrutura/feature-flags/guarda-feature-flag';
import { GuardaChavesProibidasCorpo } from '../../../infraestrutura/http/guarda-chaves-proibidas-corpo';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { LIMITE_PENDENCIAS_CARTEIRA, ServicoPendenciasCarteiraRestricoes } from '../aplicacao/servico-pendencias-carteira-restricoes';
import { FiltroRestricoesClinicas } from './controlador-restricoes-clinicas';

/** Allowlist da resposta: só id, nome, informações, pedidos e data da mais antiga de cada paciente, e o aviso de excedente. */
export function projetarPendenciasCarteira(entrada: unknown): { pacientes: unknown[]; maisPacientes: boolean } {
  const falha = () => new InternalServerErrorException('Operação indisponível.');
  const contagem = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
  const valor = entrada as { pacientes?: unknown; maisPacientes?: unknown } | null;
  if (!valor || !Array.isArray(valor.pacientes) || valor.pacientes.length > LIMITE_PENDENCIAS_CARTEIRA ||
    typeof valor.maisPacientes !== 'boolean') throw falha();
  return { maisPacientes: valor.maisPacientes, pacientes: valor.pacientes.map(item => {
    const p = item as Record<string, unknown> | null;
    if (!p || typeof p.pacienteId !== 'string' || !isUUID(p.pacienteId) || typeof p.nome !== 'string' || p.nome.trim() === '' ||
      !contagem(p.informacoes) || !contagem(p.pedidos) || (p.informacoes as number) + (p.pedidos as number) < 1 || typeof p.maisAntigaEm !== 'string' ||
      Number.isNaN(Date.parse(p.maisAntigaEm))) throw falha();
    return { pacienteId: p.pacienteId, nome: p.nome, informacoes: p.informacoes, pedidos: p.pedidos, maisAntigaEm: p.maisAntigaEm };
  }) };
}

/**
 * FOOD06 P3-9 (NUX-26 / NUX-C1): pendências de restrições da carteira do profissional, atrás da flag `restricoes.clinicas`.
 * A guarda só exige papel e `pacientes.ler`; a concessão `restricoes.confirmar` e a carteira são provadas no serviço.
 */
@Controller('profissional/restricoes/pendencias')
@UseGuards(GuardaJwt, GuardaPapeis, GuardaPermissoes, GuardaFeatureFlag, GuardaChavesProibidasCorpo)
@FeatureFlag('restricoes.clinicas')
@Papeis('Professional')
@UseFilters(FiltroRestricoesClinicas)
export class ControladorPendenciasCarteiraRestricoes {
  constructor(private readonly servico: ServicoPendenciasCarteiraRestricoes) {}

  @Post('listar') @HttpCode(200) @Permissoes('pacientes.ler') @Header('Cache-Control', 'private, no-store')
  async listar(@UsuarioAtual() usuario: UsuarioAutenticado, @Body() dados: unknown): Promise<unknown> {
    if (!dados || typeof dados !== 'object' || Array.isArray(dados) || Reflect.ownKeys(dados).length !== 0) throw new HttpException('Solicitação inválida.', 400);
    return projetarPendenciasCarteira(await this.servico.listar(usuario));
  }
}
