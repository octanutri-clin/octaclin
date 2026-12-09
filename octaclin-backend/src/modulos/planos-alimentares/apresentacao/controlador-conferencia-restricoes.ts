import { Body, Controller, Header, HttpCode, HttpException, InternalServerErrorException, Param, ParseUUIDPipe, Post, UseFilters, UseGuards } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { Papeis, Permissoes, UsuarioAtual } from '../../auth/apresentacao/decorators';
import { GuardaJwt } from '../../auth/apresentacao/guarda-jwt';
import { GuardaPapeis } from '../../auth/apresentacao/guarda-papeis';
import { GuardaPermissoes } from '../../auth/apresentacao/guarda-permissoes';
import { FeatureFlag, GuardaFeatureFlag } from '../../../infraestrutura/feature-flags/guarda-feature-flag';
import { GuardaChavesProibidasCorpo } from '../../../infraestrutura/http/guarda-chaves-proibidas-corpo';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ConferenciaRestricoesPublicacao } from '../aplicacao/conferencia-restricoes-publicacao';
import { FiltroRestricoesClinicas } from './controlador-restricoes-clinicas';

const ESTADOS = ['ativa', 'em_reavaliacao'];
const SUBTIPOS = ['alergia_alimentar', 'intolerancia_alimentar', 'doenca_ou_condicao_com_restricao', 'outra_restricao_clinica'];
const GRAVIDADES = ['leve', 'moderada', 'grave', 'nao_informada'];
const malformada = (): never => { throw new InternalServerErrorException('Operação indisponível.'); };

function item(v: unknown): Record<string, unknown> {
  const i = v as Record<string, unknown>;
  if (!i || typeof i !== 'object' || typeof i.id !== 'string' || !isUUID(i.id) || !ESTADOS.includes(i.estado as string)) return malformada();
  if (i.alvoDeclarado !== undefined && typeof i.alvoDeclarado !== 'string') return malformada();
  if (i.subtipoClinico !== undefined && !SUBTIPOS.includes(i.subtipoClinico as string)) return malformada();
  if (i.gravidade !== undefined && !GRAVIDADES.includes(i.gravidade as string)) return malformada();
  if (i.classificacaoPeloPaciente !== undefined && i.classificacaoPeloPaciente !== 'nao_sabe') return malformada();
  return { id: i.id, estado: i.estado,
    ...(i.alvoDeclarado !== undefined ? { alvoDeclarado: i.alvoDeclarado } : {}),
    ...(i.subtipoClinico !== undefined ? { subtipoClinico: i.subtipoClinico } : {}),
    ...(i.gravidade !== undefined ? { gravidade: i.gravidade } : {}),
    ...(i.classificacaoPeloPaciente !== undefined ? { classificacaoPeloPaciente: 'nao_sabe' } : {}) };
}

/** Allowlist da conferência: sem observação, autor, revisão ou origem. Malformado vira 500 genérico. */
export function projetarConferencia(entrada: unknown): Record<string, unknown> {
  const c = entrada as Record<string, unknown>;
  if (!c || typeof c !== 'object' || (c.escopo !== 'completo' && c.escopo !== 'autoria') || typeof c.exigeConferencia !== 'boolean' ||
    typeof c.registrosNaoVisiveis !== 'boolean' || !Array.isArray(c.clinicas) || !Array.isArray(c.escolhas) ||
    !Number.isSafeInteger(c.paraConferir) || Number(c.paraConferir) < 0 || typeof c.impressao !== 'string' || !/^[0-9a-f]{64}$/.test(c.impressao)) return malformada();
  return { escopo: c.escopo, exigeConferencia: c.exigeConferencia, registrosNaoVisiveis: c.registrosNaoVisiveis,
    clinicas: c.clinicas.map(item), escolhas: c.escolhas.map(item), paraConferir: c.paraConferir, impressao: c.impressao };
}

/**
 * FOOD06 P4-2a: lista que o profissional confere antes de publicar o plano. Mesmas guardas e flag das rotas clínicas;
 * carteira e concessão provadas no serviço, na transação. A publicação refaz a mesma leitura e compara a impressão.
 */
@Controller('pacientes/:pacienteId/restricoes/conferencia-publicacao')
@UseGuards(GuardaJwt, GuardaPapeis, GuardaPermissoes, GuardaFeatureFlag, GuardaChavesProibidasCorpo)
@FeatureFlag('restricoes.clinicas')
@Papeis('Professional')
@UseFilters(FiltroRestricoesClinicas)
export class ControladorConferenciaRestricoes {
  constructor(private readonly conferencia: ConferenciaRestricoesPublicacao) {}

  @Post() @HttpCode(200) @Permissoes('pacientes.ler', 'planos_alimentares.gerenciar') @Header('Cache-Control', 'private, no-store')
  async consultar(@UsuarioAtual() usuario: UsuarioAutenticado, @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Body() dados: unknown): Promise<unknown> {
    if (!dados || typeof dados !== 'object' || Array.isArray(dados) || Reflect.ownKeys(dados).length !== 0) throw new HttpException('Solicitação inválida.', 400);
    return projetarConferencia(await this.conferencia.consultar(usuario, pacienteId));
  }
}
