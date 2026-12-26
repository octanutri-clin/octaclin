import { Controller, Header, HttpCode, Param, ParseUUIDPipe, Post, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { addAbortSignal, Readable } from 'node:stream';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { Permissoes, ReautenticacaoObrigatoria, UsuarioAtual } from '../../auth/apresentacao/decorators';
import { GuardaJwt } from '../../auth/apresentacao/guarda-jwt';
import { GuardaPapeis } from '../../auth/apresentacao/guarda-papeis';
import { GuardaPermissoes } from '../../auth/apresentacao/guarda-permissoes';
import { GuardaReautenticacao } from '../../auth/apresentacao/guarda-reautenticacao';
import { ServicoExportacaoFicha } from '../aplicacao/exportacao-ficha/servico-exportacao-ficha';

/** Pedido parado seguraria a vaga para sempre. Conta desde a chegada: leitura da ficha, anexos e download. */
const PRAZO_EXPORTACAO_MS = 30 * 60_000;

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
  async exportar(
    @UsuarioAtual() usuario: UsuarioAutenticado, @Req() requisicao: Request, @Res({ passthrough: true }) resposta: Response, @Param('id', ParseUUIDPipe) id: string
  ): Promise<StreamableFile> {
    const cancelamento = new AbortController();
    const prazo = setTimeout(() => cancelamento.abort(), PRAZO_EXPORTACAO_MS);
    // `close` vem no fim normal e também quando quem pediu fecha a aba, em qualquer etapa.
    resposta.once('close', () => { clearTimeout(prazo); cancelamento.abort(); });
    if (resposta.destroyed) cancelamento.abort();
    const agente = requisicao.headers['user-agent'];
    const zip = await this.exportacao.exportar(usuario, id, { ip: requisicao.ip, userAgent: Array.isArray(agente) ? agente.join(', ') : agente }, cancelamento.signal);
    const fluxo = addAbortSignal(cancelamento.signal, Readable.from(zip, { objectMode: false }));
    // Sem nome do paciente no arquivo: o nome fica no histórico de downloads do computador.
    return new StreamableFile(fluxo, { type: 'application/zip', disposition: 'attachment; filename="ficha-paciente.zip"' });
  }
}
