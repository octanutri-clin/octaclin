import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { registrarAuditoriaNaTransacao } from '../../../infraestrutura/auditoria/servico-auditoria';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { limparGoogleDaFichaEliminada } from './escrita-google';

const LIMITE = 50;

/** O bastante para achar o evento na agenda do profissional. Nada do paciente, da consulta ou do evento. */
export interface EventoGoogleBloqueado {
  id: string;
  motivo: string;
  profissional: string | null;
  consultaInicioEm: string;
  consultaFimEm: string;
  bloqueadoEm: string;
}

export interface EventosGoogleBloqueados {
  /** Ainda na fila: o OctaClin apaga sozinho. */
  aguardando: number;
  total: number;
  itens: EventoGoogleBloqueado[];
}

/** CV-04 fatia 3c: o que a rotina de remoção não conseguiu apagar no Google, para uma pessoa conferir. */
@Injectable()
export class ServicoRemocoesGoogleBloqueadas {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {}

  async listar(tenantId: string): Promise<EventosGoogleBloqueados> {
    return this.executorTenant.executar(tenantId, async (g) => {
      const [totais] = await g.query<Array<{ aguardando: number; total: number }>>(
        `select count(*) filter (where estado = 'pendente')::int as aguardando, count(*) filter (where estado = 'bloqueada')::int as total
          from agenda_remocoes_google where tenant_id = $1`, [tenantId]);
      const linhas = await g.query<Array<{ id: string; ultimo_erro: string | null; atualizado_em: Date; inicio_em: Date; fim_em: Date; nome: Buffer | null }>>(
        `select t.id, t.ultimo_erro, t.atualizado_em, c.inicio_em, c.fim_em, p.nome_criptografado as nome
          from agenda_remocoes_google t
          join agenda_consultas c on c.tenant_id = t.tenant_id and c.id = t.consulta_id
          left join profissionais p on p.tenant_id = c.tenant_id and p.id = c.profissional_id
          where t.tenant_id = $1 and t.estado = 'bloqueada'
          order by p.id, c.inicio_em, t.id limit $2`, [tenantId, LIMITE]);
      return {
        ...totais,
        itens: linhas.map((linha) => ({
          id: linha.id,
          motivo: linha.ultimo_erro ?? 'falha_google_calendar',
          profissional: this.lerNome(linha.nome),
          consultaInicioEm: linha.inicio_em.toISOString(),
          consultaFimEm: linha.fim_em.toISOString(),
          bloqueadoEm: linha.atualizado_em.toISOString()
        }))
      };
    });
  }

  /** Alguém conferiu no Google que o evento não existe mais. A confirmação e a trilha saem juntas ou não saem. */
  async encerrar(tenantId: string, tarefaId: string, usuarioId: string): Promise<void> {
    await this.executorTenant.executar(tenantId, async (g) => {
      // Consulta antes da tarefa: a ordem da rotina de remoção e da eliminação.
      const [consulta] = await g.query<Array<{ id: string; situacao: string }>>(
        `select c.id, p.status_ciclo_vida as situacao from agenda_consultas c
          join pacientes p on p.tenant_id = c.tenant_id and p.id = c.paciente_id
          where c.tenant_id = $1 and c.id = (select consulta_id from agenda_remocoes_google where tenant_id = $1 and id = $2)
          for no key update of c`, [tenantId, tarefaId]);
      const [tarefa] = consulta ? await g.query<Array<{ estado: string; ultimo_erro: string | null }>>(
        'select estado, ultimo_erro from agenda_remocoes_google where tenant_id = $1 and id = $2 for update', [tenantId, tarefaId]) : [];
      if (!tarefa) throw new NotFoundException('Este evento já saiu da lista.');
      if (tarefa.estado !== 'bloqueada') throw new ConflictException('O OctaClin voltou a tentar apagar este evento. Atualize a lista.');
      if (consulta.situacao !== 'DELETED') throw new ConflictException('A ficha desta consulta não está eliminada. Fale com o suporte.');
      await limparGoogleDaFichaEliminada(g, tenantId, consulta.id);
      await g.query('delete from agenda_remocoes_google where tenant_id = $1 and id = $2', [tenantId, tarefaId]);
      await registrarAuditoriaNaTransacao(g, {
        tenantId, usuarioId, acao: 'operacoes.google_evento_eliminado.encerrar', recursoTipo: 'agenda_consulta', recursoId: consulta.id,
        metadados: { motivoTecnico: tarefa.ultimo_erro }
      });
    });
  }

  private lerNome(valor: Buffer | null): string | null {
    try {
      return valor && this.criptografia.descriptografar(valor);
    } catch {
      return null;
    }
  }
}
