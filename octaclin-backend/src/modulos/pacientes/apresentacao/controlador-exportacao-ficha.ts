import { Controller, Header, HttpCode, Param, ParseUUIDPipe, Post, Req, StreamableFile, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Readable } from 'node:stream';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { Permissoes, ReautenticacaoObrigatoria, UsuarioAtual } from '../../auth/apresentacao/decorators';
import { GuardaJwt } from '../../auth/apresentacao/guarda-jwt';
import { GuardaPapeis } from '../../auth/apresentacao/guarda-papeis';
import { GuardaPermissoes } from '../../auth/apresentacao/guarda-permissoes';
import { GuardaReautenticacao } from '../../auth/apresentacao/guarda-reautenticacao';
import { ServicoExportacaoFicha } from '../aplicacao/exportacao-ficha/servico-exportacao-ficha';

/** Download parado seguraria uma das poucas vagas para sempre. */
const PRAZO_DOWNLOAD_MS = 30 * 60_000;

/** POST, e não GET: a exportação deixa trilha e não pode ser repetida sozinha nem guardada em cache. */
@Controller('pacientes')
@UseGuards(GuardaJwt, GuardaPapeis, GuardaPermissoes, GuardaReautenticacao)
export class ControladorExportacaoFicha {
  constructor(private readonly exportacao: ServicoExportacaoFicha) {}

  @Post(':id/exportacao')
  @HttpCode(200)
  @Permissoes('pacientes.gerenciar')
  @ReautenticacaoObrigatoria()
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async exportar(@UsuarioAtual() usuario: UsuarioAutenticado, @Req() requisicao: Request, @Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    const agente = requisicao.headers['user-agent'];
    const zip = await this.exportacao.exportar(usuario, id, { ip: requisicao.ip, userAgent: Array.isArray(agente) ? agente.join(', ') : agente });
    const fluxo = Readable.from(zip, { objectMode: false });
    const prazo = setTimeout(() => fluxo.destroy(new Error('Prazo do download esgotado.')), PRAZO_DOWNLOAD_MS);
    fluxo.once('close', () => clearTimeout(prazo));
    // Sem nome do paciente no arquivo: o nome fica no histórico de downloads do computador.
    return new StreamableFile(fluxo, { type: 'application/zip', disposition: 'attachment; filename="ficha-paciente.zip"' });
  }
}
