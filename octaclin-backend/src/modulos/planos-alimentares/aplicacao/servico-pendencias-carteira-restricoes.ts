import { BadRequestException, ForbiddenException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { IsNull } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { registrarAuditoriaNaTransacao } from '../../../infraestrutura/auditoria/servico-auditoria';
import { ServicoConcessoesPermissao } from '../../auth/aplicacao/servico-concessoes-permissao';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { exigirReadCommitted } from './integridade-avaliacao-restricoes';
import { falharRestricao } from './falha-restricao';

/** Pacientes mostrados; o excedente vira `maisPacientes` em vez de cortar em silêncio. */
export const LIMITE_PENDENCIAS_CARTEIRA = 50;

/** NUX-A3 (P3-10): informações do portal para conferir e pedidos para responder, contados à parte. */
export interface PendenciaCarteira { pacienteId: string; nome: string; informacoes: number; pedidos: number; maisAntigaEm: string }

/**
 * Pendências: declarações do portal esperando conferência e pedidos não respondidos. Pendências registradas pela equipe
 * não entram (decisão de escopo da P3-9). Ficha arquivada ou excluída não aparece, como no seletor do portal.
 */
const SQL_PENDENCIAS = `
  with pendencias as (
    select paciente_id, criado_em, 'informacao' as tipo from restricoes_pacientes
     where tenant_id = $1 and origem = 'declaracao_paciente' and confirmacao = 'pendente' and estado <> 'inativa'
    union all
    select paciente_id, criado_em, 'pedido' as tipo from solicitacoes_restricoes_pacientes
     where tenant_id = $1 and estado in ('criada', 'em_analise')
  )
  select p.id, p.nome_criptografado,
         count(*) filter (where x.tipo = 'informacao')::int as informacoes,
         count(*) filter (where x.tipo = 'pedido')::int as pedidos,
         min(x.criado_em) as mais_antiga_em
    from pacientes p join pendencias x on x.paciente_id = p.id
   where p.tenant_id = $1 and p.profissional_responsavel_id = $2 and p.arquivado_em is null and p.status_ciclo_vida <> 'DELETED'
   group by p.id, p.nome_criptografado
   order by mais_antiga_em asc, p.id asc limit $3`;

/**
 * FOOD06 P3-9 (NUX-26 / NUX-C1): lista de pendências da carteira do profissional. Só `Professional` com a concessão
 * `restricoes.confirmar`, no próprio tenant e na própria carteira (titular), provados na transação, com o cadastro do
 * profissional sob lock compartilhado. Devolve só id, nome, as duas contagens e a data da mais antiga; nenhum conteúdo clínico.
 * Qualquer linha malformada ou nome ilegível falha fechado. Uma auditoria por leitura, sem conteúdo.
 */
@Injectable()
export class ServicoPendenciasCarteiraRestricoes {
  constructor(private readonly executor: ExecutorTenant, private readonly cripto: CriptografiaDadosSensiveis,
    private readonly concessoes: ServicoConcessoesPermissao) {}

  async listar(usuarioEntrada: UsuarioAutenticado): Promise<{ pacientes: PendenciaCarteira[]; maisPacientes: boolean }> {
    if (!usuarioEntrada || !isUUID(usuarioEntrada.tenantId) || !isUUID(usuarioEntrada.usuarioId)) throw new BadRequestException('Solicitação inválida.');
    if (usuarioEntrada.papel !== 'Professional') throw new ForbiddenException('Operação não autorizada.');
    const usuario = { ...usuarioEntrada, tenantId: usuarioEntrada.tenantId.toLowerCase(), usuarioId: usuarioEntrada.usuarioId.toLowerCase() };
    try { return await this.executor.executar(usuario.tenantId, async g => {
      if (!g.queryRunner?.isTransactionActive) throw new ForbiddenException('Operação não autorizada.');
      await exigirReadCommitted(g);
      await this.concessoes.exigir(usuario.tenantId, usuario.usuarioId, 'restricoes.confirmar', g);
      const profissional = await g.getRepository(ProfissionalOrm).findOne({
        where: { usuarioId: usuario.usuarioId, tenantId: usuario.tenantId, arquivadoEm: IsNull() }, lock: { mode: 'pessimistic_read' } });
      if (!profissional) throw new ForbiddenException('Operação não autorizada.');
      const linhas = await g.query(SQL_PENDENCIAS, [usuario.tenantId, profissional.id, LIMITE_PENDENCIAS_CARTEIRA + 1]) as Array<Record<string, unknown>>;
      if (!Array.isArray(linhas)) throw new InternalServerErrorException('Operação indisponível.');
      const pacientes = linhas.slice(0, LIMITE_PENDENCIAS_CARTEIRA).map(linha => this.projetar(linha));
      await registrarAuditoriaNaTransacao(g, { tenantId: usuario.tenantId, usuarioId: usuario.usuarioId,
        acao: 'restricoes.pendencias_carteira_listar', recursoTipo: 'profissional', recursoId: profissional.id, metadados: {} });
      return { pacientes, maisPacientes: linhas.length > LIMITE_PENDENCIAS_CARTEIRA };
    }); } catch (erro) { return falharRestricao(erro); }
  }

  private projetar(linha: Record<string, unknown>): PendenciaCarteira {
    const { id, nome_criptografado: cifra, informacoes, pedidos, mais_antiga_em: data } = linha;
    const contagem = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
    if (typeof id !== 'string' || !isUUID(id) || !Buffer.isBuffer(cifra) || !contagem(informacoes) || !contagem(pedidos) ||
      (informacoes as number) + (pedidos as number) < 1 ||
      !(data instanceof Date) || Number.isNaN(data.getTime())) throw new InternalServerErrorException('Operação indisponível.');
    let nome: string;
    try { nome = this.cripto.descriptografar(cifra); } catch { throw new InternalServerErrorException('Operação indisponível.'); }
    if (typeof nome !== 'string' || nome.trim() === '') throw new InternalServerErrorException('Operação indisponível.');
    return { pacienteId: id.toLowerCase(), nome, informacoes: informacoes as number, pedidos: pedidos as number, maisAntigaEm: data.toISOString() };
  }
}
