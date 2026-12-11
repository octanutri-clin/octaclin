import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager, In, IsNull, Not } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { ServicoArmazenamentoObjetos } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { exigirFichaAceitaEscrita } from './ciclo-vida-escrita-clinica';
import { garantirEscopoPaciente } from './escopo-paciente';
import { ServicoMobile } from '../../mobile/aplicacao/servico-mobile';
import { ArquivoMidiaOrm } from '../../mobile/infraestrutura/arquivo-midia.orm';
import { ConsentimentoEvolucaoFotograficaOrm } from '../infraestrutura/consentimento-evolucao-fotografica.orm';
import { EvolucaoFotograficaArquivoOrm } from '../infraestrutura/evolucao-fotografica-arquivo.orm';
import { EvolucaoFotograficaOrm } from '../infraestrutura/evolucao-fotografica.orm';
import { SolicitarUploadEvolucaoFotograficaDto } from './dtos';

export type EvolucaoFotograficaResposta = {
  id: string;
  consentimentoId: string;
  protocolo: string;
  capturadaEm: string;
  observacoes?: string;
  arquivos: Array<{ id: string; nomeArquivo?: string; mimeType: string; tamanhoBytes: string }>;
};

@Injectable()
export class ServicoEvolucoesFotograficas {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis,
    private readonly servicoMobile: ServicoMobile,
    private readonly armazenamento: ServicoArmazenamentoObjetos
  ) {}

  async solicitarUpload(tenantId: string, pacienteId: string, dados: SolicitarUploadEvolucaoFotograficaDto, usuario: UsuarioAutenticado) {
    this.garantirPapelClinico(usuario);
    const evolucaoId = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      await garantirEscopoPaciente(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');
      await this.garantirConsentimentoAtivo(gerenciador, tenantId, pacienteId, dados.consentimentoId);
      const evolucao = await gerenciador.getRepository(EvolucaoFotograficaOrm).save(
        gerenciador.getRepository(EvolucaoFotograficaOrm).create({
          tenantId,
          pacienteId,
          consentimentoId: dados.consentimentoId,
          autorUsuarioId: usuario.usuarioId,
          protocoloCriptografado: this.criptografia.criptografar(dados.protocolo.trim()),
          capturadaEm: dados.capturadaEm.slice(0, 10),
          observacoesCriptografadas: dados.observacoes?.trim()
            ? this.criptografia.criptografar(dados.observacoes.trim())
            : undefined
        })
      );
      return evolucao.id;
    });

    try {
      const upload = await this.servicoMobile.solicitarUploadMidia(
        tenantId,
        {
          pacienteId,
          tipo: 'imagem',
          categoria: 'foto',
          mimeType: dados.mimeType,
          tamanhoBytes: dados.tamanhoBytes,
          nomeArquivo: dados.nomeArquivo,
          vinculoClinico: { tipo: 'evolucao_fotografica', recursoId: evolucaoId }
        },
        usuario
      );
      return { evolucaoId, upload };
    } catch (erro) {
      // CV-02b (R4-688-01): a compensação só esconde a série que este pedido criou; é protetiva, então
      // vale em DELETION_PENDING, mas trava a ficha FOR UPDATE (ordem ficha → série) e não toca ficha
      // DELETED, cujos dados pertencem à eliminação. O erro original é sempre o que volta.
      await this.executorTenant.executar(tenantId, async (gerenciador) => {
        try {
          await garantirEscopoPaciente(gerenciador, tenantId, pacienteId, usuario, true, 'leitura');
        } catch (erroEscopo) {
          if (erroEscopo instanceof NotFoundException) return;
          throw erroEscopo;
        }
        const evolucao = await gerenciador.getRepository(EvolucaoFotograficaOrm).findOne({ where: { id: evolucaoId, tenantId, pacienteId } });
        if (evolucao && !evolucao.excluidaEm) {
          evolucao.excluidaEm = new Date();
          await gerenciador.getRepository(EvolucaoFotograficaOrm).save(evolucao);
        }
      }).catch(() => undefined);
      throw erro;
    }
  }

  async listar(tenantId: string, pacienteId: string, usuario: UsuarioAutenticado): Promise<EvolucaoFotograficaResposta[]> {
    this.garantirPapelClinico(usuario);
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await garantirEscopoPaciente(gerenciador, tenantId, pacienteId, usuario);
      const evolucoes = await gerenciador.getRepository(EvolucaoFotograficaOrm).find({
        where: { tenantId, pacienteId, excluidaEm: IsNull() }, order: { capturadaEm: 'DESC', criadoEm: 'DESC' }
      });
      if (!evolucoes.length) return [];
      const consentimentos = await gerenciador.getRepository(ConsentimentoEvolucaoFotograficaOrm).find({
        where: { tenantId, pacienteId, id: In(evolucoes.map((item) => item.consentimentoId)) }
      });
      const hoje = new Date().toISOString().slice(0, 10);
      const consentimentosDentroDoPrazo = new Set(consentimentos
        .filter((item) => item.retencaoAte >= hoje)
        .map((item) => item.id));
      const visiveis = evolucoes.filter((item) => consentimentosDentroDoPrazo.has(item.consentimentoId));
      if (!visiveis.length) return [];
      const vinculos = await gerenciador.getRepository(EvolucaoFotograficaArquivoOrm).find({
        where: { tenantId, evolucaoFotograficaId: In(visiveis.map((item) => item.id)) }
      });
      const arquivoIds = vinculos.map((item) => item.arquivoMidiaId);
      const arquivos = arquivoIds.length
        ? await gerenciador.getRepository(ArquivoMidiaOrm).find({ where: { tenantId, id: In(arquivoIds), status: 'confirmado' } })
        : [];
      return visiveis.map((item) => ({
        id: item.id,
        consentimentoId: item.consentimentoId,
        protocolo: this.criptografia.descriptografar(item.protocoloCriptografado),
        capturadaEm: item.capturadaEm,
        observacoes: item.observacoesCriptografadas ? this.criptografia.descriptografar(item.observacoesCriptografadas) : undefined,
        arquivos: vinculos
          .filter((vinculo) => vinculo.evolucaoFotograficaId === item.id)
          .map((vinculo) => arquivos.find((arquivo) => arquivo.id === vinculo.arquivoMidiaId))
          .filter((arquivo): arquivo is ArquivoMidiaOrm => Boolean(arquivo))
          .map((arquivo) => ({
            id: arquivo.id,
            nomeArquivo: arquivo.nomeOriginalCriptografado ? this.criptografia.descriptografar(arquivo.nomeOriginalCriptografado) : undefined,
            mimeType: arquivo.mimeType,
            tamanhoBytes: arquivo.tamanhoBytes
          }))
      }));
    });
  }

  async excluir(tenantId: string, pacienteId: string, evolucaoId: string, usuario: UsuarioAutenticado): Promise<{ arquivosRemovidos: number }> {
    this.garantirPapelClinico(usuario);
    // CV-02b (R4-688-02): a decisão de excluir é gravada (excluidaEm) sob FOR UPDATE da ficha enquanto
    // ela aceita escrita, antes de qualquer efeito no storage. Uma nova exclusão em DELETION_PENDING é 409;
    // a continuação de uma exclusão já decidida (retentativa) é protetiva e segue.
    const arquivos = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const ficha = await garantirEscopoPaciente(gerenciador, tenantId, pacienteId, usuario, true, 'leitura');
      const evolucao = await gerenciador.getRepository(EvolucaoFotograficaOrm).findOne({
        where: { id: evolucaoId, tenantId, pacienteId }
      });
      if (!evolucao) throw new NotFoundException('Serie fotografica nao encontrada.');
      // Exclusão nova numa ficha bloqueada: 409 antes de qualquer outra conferência.
      if (!evolucao.excluidaEm) exigirFichaAceitaEscrita(ficha.statusCicloVida);

      const vinculos = await gerenciador.getRepository(EvolucaoFotograficaArquivoOrm).find({
        where: { tenantId, evolucaoFotograficaId: evolucaoId }
      });
      const arquivoIds = vinculos.map((vinculo) => vinculo.arquivoMidiaId);
      const arquivosMidia = arquivoIds.length
        ? await gerenciador.getRepository(ArquivoMidiaOrm).find({
          where: { tenantId, pacienteId, id: In(arquivoIds), categoria: 'foto' }
        })
        : [];
      if (arquivosMidia.length !== arquivoIds.length) {
        throw new BadRequestException('A serie fotografica possui arquivos inconsistentes e nao pode ser excluida.');
      }
      if (!evolucao.excluidaEm) {
        evolucao.excluidaEm = new Date();
        await gerenciador.getRepository(EvolucaoFotograficaOrm).save(evolucao);
      }
      return arquivosMidia.map((arquivo) => ({ id: arquivo.id, bucket: arquivo.bucket, chaveObjeto: arquivo.chaveObjeto }));
    });

    // R4-688-07: antes de cada remoção, uma releitura curta (sem lock durante o storage) confirma que a
    // ficha continua visível e a decisão continua registrada. DELETED: para sem tocar os objetos restantes,
    // mantém a lápide e responde o 404 uniforme.
    for (const arquivo of arquivos) {
      await this.executorTenant.executar(tenantId, async (gerenciador) => {
        await garantirEscopoPaciente(gerenciador, tenantId, pacienteId, usuario);
        const decidida = await gerenciador.getRepository(EvolucaoFotograficaOrm).findOne({
          where: { id: evolucaoId, tenantId, pacienteId, excluidaEm: Not(IsNull()) }
        });
        if (!decidida) throw new NotFoundException('Serie fotografica nao encontrada.');
      });
      await this.armazenamento.excluirObjetoVerificado(arquivo.bucket, arquivo.chaveObjeto);
    }

    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      // Concluir a limpeza é protetivo: vale em DELETION_PENDING, sob FOR UPDATE. Se a ficha já foi
      // eliminada (DELETED), as linhas ficam como lápide (excluidaEm) para o fluxo de eliminação.
      try {
        await garantirEscopoPaciente(gerenciador, tenantId, pacienteId, usuario, true, 'leitura');
      } catch (erro) {
        if (erro instanceof NotFoundException) return;
        throw erro;
      }
      await gerenciador.getRepository(EvolucaoFotograficaArquivoOrm).delete({ tenantId, evolucaoFotograficaId: evolucaoId });
      if (arquivos.length) await gerenciador.getRepository(ArquivoMidiaOrm).delete({ tenantId, pacienteId, id: In(arquivos.map((arquivo) => arquivo.id)) });
      await gerenciador.getRepository(EvolucaoFotograficaOrm).delete({ id: evolucaoId, tenantId, pacienteId });
    });

    return { arquivosRemovidos: arquivos.length };
  }

  private async garantirConsentimentoAtivo(gerenciador: EntityManager, tenantId: string, pacienteId: string, consentimentoId: string) {
    const consentimento = await gerenciador.getRepository(ConsentimentoEvolucaoFotograficaOrm).findOne({
      where: { id: consentimentoId, tenantId, pacienteId, revogadoEm: IsNull() }
    });
    if (!consentimento || consentimento.retencaoAte < new Date().toISOString().slice(0, 10)) {
      throw new BadRequestException('E necessario um consentimento fotografico ativo, dentro do prazo de retencao.');
    }
  }


  private garantirPapelClinico(usuario: UsuarioAutenticado): void {
    if (usuario.papel !== 'Professional' && usuario.papel !== 'SuperAdmin') {
      throw new ForbiddenException('Acesso a evolucao fotografica restrito a equipe clinica.');
    }
  }
}
