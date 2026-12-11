import { ConflictException, NotFoundException } from '@nestjs/common';
import { FindOperator } from 'typeorm';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { ArquivoMidiaOrm } from '../../mobile/infraestrutura/arquivo-midia.orm';
import { ConsentimentoEvolucaoFotograficaOrm } from '../infraestrutura/consentimento-evolucao-fotografica.orm';
import { DocumentoEmitidoOrm } from '../infraestrutura/documento-emitido.orm';
import { EvolucaoFotograficaArquivoOrm } from '../infraestrutura/evolucao-fotografica-arquivo.orm';
import { EvolucaoFotograficaOrm } from '../infraestrutura/evolucao-fotografica.orm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { MENSAGEM_ESCRITA_FICHA_BLOQUEADA } from './ciclo-vida-escrita-clinica';
import { ServicoCondutasTerapeuticas } from './servico-condutas-terapeuticas';
import { ServicoConsentimentosEvolucaoFotografica } from './servico-consentimentos-evolucao-fotografica';
import { ServicoDocumentosClinicos } from './servico-documentos-clinicos';
import { ServicoEvolucoesFotograficas } from './servico-evolucoes-fotograficas';
import { ServicoExamesLaboratoriais } from './servico-exames-laboratoriais';

/**
 * CV-02b (lote 1, prontuário clínico): DELETED some para qualquer finalidade (404 uniforme) e
 * DELETION_PENDING mantém a leitura e recusa toda escrita com 409, antes de gravar ou de qualquer
 * efeito externo. Dados sintéticos.
 */
type Status = 'ACTIVE' | 'ARCHIVED' | 'RETENTION_HELD' | 'DELETION_PENDING' | 'DELETED';

const superAdmin = { usuarioId: 'u-1', tenantId: 't-1', papel: 'SuperAdmin', permissoes: ['pacientes.ler', 'pacientes.gerenciar'] } as unknown as UsuarioAutenticado;
const profissionalUsuario = { usuarioId: 'u-1', tenantId: 't-1', papel: 'Professional', emailHash: 'h', permissoes: [] } as unknown as UsuarioAutenticado;
const profissional = { id: 'prof-1', tenantId: 't-1', usuarioId: 'u-1', nomeCriptografado: Buffer.from('Profissional Sintetico'), registroProfissional: 'CRN-0 0000', especialidade: 'Nutricao', arquivadoEm: null };

function excluiDeleted(where: Record<string, unknown> | undefined) {
  const operador = where?.statusCicloVida;
  return operador instanceof FindOperator && operador.type === 'not' && operador.value === 'DELETED';
}

function montar(status: Status) {
  const gravacoes: string[] = [];
  const locksPaciente: unknown[] = [];
  const ficha: { statusCicloVida: Status } & Record<string, unknown> = {
    id: 'p-1', tenantId: 't-1', profissionalResponsavelId: 'prof-1', statusCicloVida: status,
    nomeCriptografado: Buffer.from('Paciente Sintetico'), contatoCriptografado: Buffer.from('{"email":"sintetico@example.test"}')
  };
  const repoPaciente = {
    findOne: jest.fn(async (opcoes: { where?: Record<string, unknown>; lock?: unknown }) => {
      locksPaciente.push(opcoes.lock);
      if (ficha.statusCicloVida === 'DELETED' && excluiDeleted(opcoes.where)) return null;
      return ficha;
    }),
    createQueryBuilder: jest.fn(() => {
      const sql: string[] = [];
      const cadeia: Record<string, jest.Mock> = {
        setLock: jest.fn((modo: string): unknown => { locksPaciente.push({ mode: modo }); return cadeia; }),
        where: jest.fn((trecho: string): unknown => { sql.push(trecho); return cadeia; }),
        andWhere: jest.fn((trecho: string): unknown => { sql.push(trecho); return cadeia; }),
        getOne: jest.fn(async () => (ficha.statusCicloVida === 'DELETED' && sql.join(' ').includes("status_ciclo_vida <> 'DELETED'") ? null : ficha))
      };
      return cadeia;
    })
  };
  const repoProfissional = {
    findOne: jest.fn(async () => profissional),
    createQueryBuilder: jest.fn(() => {
      const cadeia: Record<string, jest.Mock> = { setLock: jest.fn((): unknown => cadeia), where: jest.fn((): unknown => cadeia), getOne: jest.fn(async () => profissional) };
      return cadeia;
    })
  };
  const registrar = (nome: string) => jest.fn(async (valor?: unknown) => { gravacoes.push(nome); return { id: 'gravado-1', criadoEm: new Date(), ...(valor as object) }; });
  const repoGenerico = () => ({
    create: jest.fn((valor: unknown) => valor),
    save: registrar('save'), update: registrar('update'), delete: registrar('delete'), insert: registrar('insert'),
    find: jest.fn(async () => []), findOne: jest.fn(async () => null)
  });
  const repos = new Map<unknown, ReturnType<typeof repoGenerico>>();
  const gerenciador = {
    query: jest.fn(async () => undefined),
    getRepository: jest.fn((entidade: unknown) => {
      if (entidade === PacienteOrm) return repoPaciente;
      if (entidade === ProfissionalOrm) return repoProfissional;
      if (!repos.has(entidade)) repos.set(entidade, repoGenerico());
      return repos.get(entidade);
    })
  };
  const executor = { executar: jest.fn(async (_t: string, acao: (m: never) => Promise<unknown>) => acao(gerenciador as never)) };
  const criptografia = {
    criptografar: jest.fn((valor: string) => Buffer.from(`cifrado:${valor}`)),
    descriptografar: jest.fn((valor: Buffer) => valor.toString())
  };
  const portal = {
    obterConfiguracoes: jest.fn(async () => ({ timezone: 'America/Sao_Paulo', marca: { nomeExibido: 'Clinica Sintetica' } })),
    obterPerfilEmpresa: jest.fn(async () => ({ documento: '', nomeLegal: 'Clinica', nomeFantasia: 'Clinica', endereco: { cidade: 'Cidade', logradouro: '', numero: '', bairro: '', uf: '', cep: '' } })),
    obterModelosDocumento: jest.fn(async () => ({ tenantId: 't-1', modelos: [] }))
  };
  const comunicacoes = {
    listarCanais: jest.fn(async () => [{ id: 'canal-1', tipo: 'email', ativo: true }]),
    listarTemplates: jest.fn(async () => [{ id: 'tpl-1', canal: 'email' }]),
    dispararMensagemDocumentoClinico: jest.fn(async () => ({ id: 'mensagem-1' })),
    publicarEventoNotificacao: jest.fn(async () => undefined)
  };
  const mobile = { solicitarUploadMidia: jest.fn(async () => ({ url: 'https://upload.example.test' })) };
  const armazenamento = { excluirObjetoVerificado: jest.fn(async () => undefined) };
  const repo = (entidade: unknown) => gerenciador.getRepository(entidade) as ReturnType<typeof repoGenerico>;
  return {
    gravacoes, locksPaciente, comunicacoes, mobile, armazenamento, portal, ficha, repo,
    documentos: new ServicoDocumentosClinicos(executor as never, criptografia as never, portal as never, comunicacoes as never),
    exames: new ServicoExamesLaboratoriais(executor as never, criptografia as never),
    condutas: new ServicoCondutasTerapeuticas(executor as never, criptografia as never),
    fotos: new ServicoEvolucoesFotograficas(executor as never, criptografia as never, mobile as never, armazenamento as never),
    consentimentos: new ServicoConsentimentosEvolucaoFotografica(executor as never, criptografia as never)
  };
}

const encaminhamento = { destinoServico: 'Servico sintetico', motivoEncaminhamento: 'Motivo sintetico.' };
const conduta = { tipo: 'orientacao', titulo: 'Titulo sintetico', conteudo: 'Conteudo sintetico' } as never;

type Ctx = ReturnType<typeof montar>;
const escritas: Array<[string, (c: Ctx) => Promise<unknown>]> = [
  ['documentos.emitir', (c) => c.documentos.emitir('t-1', 'p-1', superAdmin, { tipo: 'declaracao_comparecimento' } as never)],
  ['documentos.emitirEncaminhamento', (c) => c.documentos.emitir('t-1', 'p-1', profissionalUsuario, {
    tipo: 'encaminhamento', encaminhamento, confirmacao: true, hashPrevia: 'a'.repeat(64),
    chaveEmissao: '11111111-1111-4111-8111-111111111111'
  } as never)],
  ['documentos.cancelar', (c) => c.documentos.cancelar('t-1', 'p-1', 'doc-1', superAdmin, { motivo: 'sintetico' } as never)],
  ['documentos.enviarPorEmail', (c) => c.documentos.enviarPorEmail('t-1', 'p-1', 'doc-1', superAdmin)],
  ['exames.criar', (c) => c.exames.criar('t-1', 'p-1', { coletadaEm: '2026-01-01', marcadores: [] } as never, superAdmin)],
  ['condutas.criar', (c) => c.condutas.criar('t-1', 'p-1', superAdmin, conduta)],
  ['condutas.atualizarRascunho', (c) => c.condutas.atualizarRascunho('t-1', 'p-1', 'conduta-1', superAdmin, conduta)],
  ['condutas.publicar', (c) => c.condutas.publicar('t-1', 'p-1', 'conduta-1', superAdmin)],
  ['condutas.criarNovaVersao', (c) => c.condutas.criarNovaVersao('t-1', 'p-1', 'conduta-1', superAdmin)],
  ['condutas.arquivar', (c) => c.condutas.arquivar('t-1', 'p-1', 'conduta-1', superAdmin)],
  ['fotos.solicitarUpload', (c) => c.fotos.solicitarUpload('t-1', 'p-1', {
    consentimentoId: 'consentimento-1', protocolo: 'frente', capturadaEm: '2026-01-01', mimeType: 'image/jpeg', tamanhoBytes: 10, nomeArquivo: 'sintetico.jpg'
  } as never, superAdmin)],
  ['fotos.excluir', (c) => {
    c.repo(EvolucaoFotograficaOrm).findOne.mockResolvedValue({ id: 'evolucao-1', tenantId: 't-1', pacienteId: 'p-1', excluidaEm: null } as never);
    return c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin);
  }],
  ['consentimentos.registrar', (c) => c.consentimentos.registrar('t-1', 'p-1', { versao: 'v1', retencaoAte: '2099-01-01' } as never, superAdmin)]
];

const leituras: Array<[string, (c: Ctx) => Promise<unknown>]> = [
  ['documentos.listar', (c) => c.documentos.listar('t-1', 'p-1', superAdmin)],
  ['exames.listar', (c) => c.exames.listar('t-1', 'p-1', superAdmin)],
  ['condutas.listar', (c) => c.condutas.listar('t-1', 'p-1', superAdmin)],
  ['fotos.listar', (c) => c.fotos.listar('t-1', 'p-1', superAdmin)],
  ['consentimentos.listar', (c) => c.consentimentos.listar('t-1', 'p-1', superAdmin)]
];

describe('CV-02b — prontuário clínico respeita o ciclo de vida da ficha', () => {
  it.each(escritas)('%s: DELETION_PENDING recebe 409 sem gravar nem efeito externo', async (_nome, executar) => {
    const c = montar('DELETION_PENDING');
    const erro = await executar(c).then(() => undefined, (e: unknown) => e);
    expect(erro).toBeInstanceOf(ConflictException);
    expect((erro as Error).message).toBe(MENSAGEM_ESCRITA_FICHA_BLOQUEADA);
    expect(c.gravacoes).toEqual([]);
    expect(c.comunicacoes.dispararMensagemDocumentoClinico).not.toHaveBeenCalled();
    expect(c.mobile.solicitarUploadMidia).not.toHaveBeenCalled();
    expect(c.armazenamento.excluirObjetoVerificado).not.toHaveBeenCalled();
  });

  it.each(escritas)('%s: DELETED recebe o 404 de ficha inexistente', async (_nome, executar) => {
    const c = montar('DELETED');
    const erro = await executar(c).then(() => undefined, (e: unknown) => e);
    expect(erro).toBeInstanceOf(NotFoundException);
    expect((erro as Error).message).toBe('Paciente nao encontrado.');
    expect(c.gravacoes).toEqual([]);
  });

  it.each(leituras)('%s: DELETION_PENDING continua legível', async (_nome, executar) => {
    await expect(executar(montar('DELETION_PENDING'))).resolves.toBeDefined();
  });

  it.each(leituras)('%s: DELETED recebe o 404 de ficha inexistente', async (_nome, executar) => {
    await expect(executar(montar('DELETED'))).rejects.toThrow(new NotFoundException('Paciente nao encontrado.'));
  });

  it('a prévia do encaminhamento é leitura: DELETED recebe 404', async () => {
    const c = montar('DELETED');
    await expect(c.documentos.preverEncaminhamento('t-1', 'p-1', profissionalUsuario, { encaminhamento } as never))
      .rejects.toThrow(new NotFoundException('Paciente nao encontrado.'));
  });

  it('escrita sem lock exclusivo trava a ficha em modo compartilhado (serializa com a eliminação)', async () => {
    const c = montar('ACTIVE');
    await c.exames.criar('t-1', 'p-1', { coletadaEm: '2026-01-01', marcadores: [] } as never, superAdmin);
    expect(c.locksPaciente).toContainEqual({ mode: 'pessimistic_read' });
  });

  it.each(['ACTIVE', 'ARCHIVED', 'RETENTION_HELD'] as const)('%s aceita escrita', async (status) => {
    const c = montar(status);
    await expect(c.consentimentos.registrar('t-1', 'p-1', { versao: 'v1', retencaoAte: '2099-01-01' } as never, superAdmin))
      .resolves.toMatchObject({ versao: 'v1' });
  });

  it('revogar consentimento é protetivo: continua em DELETION_PENDING; DELETED recebe 404', async () => {
    const pendente = montar('DELETION_PENDING');
    await expect(pendente.consentimentos.revogar('t-1', 'p-1', 'consentimento-1', superAdmin))
      .rejects.toThrow('Consentimento ativo nao encontrado.'); // passou pela ficha; o consentimento falso não existe
    const eliminada = montar('DELETED');
    await expect(eliminada.consentimentos.revogar('t-1', 'p-1', 'consentimento-1', superAdmin))
      .rejects.toThrow('Paciente nao encontrado.');
  });

  it('envio por e-mail: eliminação depois da primeira transação não carimba o documento como enviado', async () => {
    const c = montar('ACTIVE');
    c.repo(DocumentoEmitidoOrm).findOne.mockResolvedValue({
      id: 'doc-1', tenantId: 't-1', pacienteId: 'p-1', tipo: 'declaracao_comparecimento', titulo: 'Declaracao',
      corpoCriptografado: Buffer.from('corpo sintetico'), cabecalhoCriptografado: Buffer.from('{}'), emitidoEm: new Date()
    } as never);
    c.comunicacoes.dispararMensagemDocumentoClinico.mockImplementation(async () => {
      c.ficha.statusCicloVida = 'DELETION_PENDING';
      return { id: 'mensagem-1' };
    });
    // A mensagem já está na outbox; o processador a cancela (R4-684-12). Aqui só não marcamos enviado.
    await expect(c.documentos.enviarPorEmail('t-1', 'p-1', 'doc-1', superAdmin)).resolves.toMatchObject({ mensagemId: 'mensagem-1' });
    expect(c.repo(DocumentoEmitidoOrm).update).not.toHaveBeenCalled();
    expect(c.locksPaciente.at(-1)).toEqual({ mode: 'pessimistic_read' });
  });

  it('envio por e-mail com a ficha ativa continua carimbando o envio', async () => {
    const c = montar('ACTIVE');
    c.repo(DocumentoEmitidoOrm).findOne.mockResolvedValue({
      id: 'doc-1', tenantId: 't-1', pacienteId: 'p-1', tipo: 'declaracao_comparecimento', titulo: 'Declaracao',
      corpoCriptografado: Buffer.from('corpo sintetico'), cabecalhoCriptografado: Buffer.from('{}'), emitidoEm: new Date()
    } as never);
    await c.documentos.enviarPorEmail('t-1', 'p-1', 'doc-1', superAdmin);
    expect(c.repo(DocumentoEmitidoOrm).update).toHaveBeenCalledTimes(1);
  });

  it('excluir foto: eliminação depois de apagar o storage ainda conclui a limpeza dos metadados', async () => {
    const c = montar('ACTIVE');
    c.repo(EvolucaoFotograficaOrm).findOne.mockResolvedValue({ id: 'evolucao-1', tenantId: 't-1', pacienteId: 'p-1' } as never);
    c.repo(EvolucaoFotograficaArquivoOrm).find.mockResolvedValue([{ arquivoMidiaId: 'arquivo-1' }] as never);
    c.repo(ArquivoMidiaOrm).find.mockResolvedValue([{ id: 'arquivo-1', bucket: 'b', chaveObjeto: 'k' }] as never);
    c.armazenamento.excluirObjetoVerificado.mockImplementation(async () => { c.ficha.statusCicloVida = 'DELETION_PENDING'; });
    await expect(c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin)).resolves.toEqual({ arquivosRemovidos: 1 });
    expect(c.repo(EvolucaoFotograficaOrm).delete).toHaveBeenCalledTimes(1);
  });
  it('revogar trava a ficha FOR UPDATE antes do consentimento (R4-688-04: serializa com a eliminação)', async () => {
    const c = montar('ACTIVE');
    await c.consentimentos.revogar('t-1', 'p-1', 'consentimento-1', superAdmin).catch(() => undefined);
    expect(c.locksPaciente[0]).toEqual({ mode: 'pessimistic_write' });
  });

  describe('excluir série fotográfica (R4-688-02)', () => {
    const prepararSerie = (c: Ctx, excluidaEm: Date | null = null) => {
      const serie = { id: 'evolucao-1', tenantId: 't-1', pacienteId: 'p-1', excluidaEm };
      c.repo(EvolucaoFotograficaOrm).findOne.mockResolvedValue(serie as never);
      c.repo(EvolucaoFotograficaArquivoOrm).find.mockResolvedValue([{ arquivoMidiaId: 'arquivo-1' }] as never);
      c.repo(ArquivoMidiaOrm).find.mockResolvedValue([{ id: 'arquivo-1', bucket: 'b', chaveObjeto: 'k' }] as never);
      return serie;
    };

    it('grava a decisão (excluidaEm) sob FOR UPDATE da ficha antes de apagar o storage', async () => {
      const c = montar('ACTIVE');
      prepararSerie(c);
      await c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin);
      expect(c.locksPaciente[0]).toEqual({ mode: 'pessimistic_write' });
      const salvar = c.repo(EvolucaoFotograficaOrm).save;
      expect(salvar).toHaveBeenCalledWith(expect.objectContaining({ id: 'evolucao-1', excluidaEm: expect.any(Date) }));
      expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(c.armazenamento.excluirObjetoVerificado.mock.invocationCallOrder[0]);
    });

    it('continuação de exclusão já decidida segue em DELETION_PENDING (protetiva)', async () => {
      const c = montar('DELETION_PENDING');
      prepararSerie(c, new Date('2026-01-01T00:00:00Z'));
      await expect(c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin)).resolves.toEqual({ arquivosRemovidos: 1 });
      expect(c.armazenamento.excluirObjetoVerificado).toHaveBeenCalledWith('b', 'k');
      expect(c.repo(EvolucaoFotograficaOrm).delete).toHaveBeenCalledTimes(1);
      expect(c.repo(EvolucaoFotograficaOrm).save).not.toHaveBeenCalled();
    });

    it('ficha eliminada (DELETED) depois do storage: linhas ficam como lápide para a eliminação', async () => {
      const c = montar('ACTIVE');
      prepararSerie(c);
      c.armazenamento.excluirObjetoVerificado.mockImplementation(async () => { c.ficha.statusCicloVida = 'DELETED'; });
      await expect(c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin)).resolves.toEqual({ arquivosRemovidos: 1 });
      expect(c.repo(EvolucaoFotograficaOrm).delete).not.toHaveBeenCalled();
      expect(c.repo(EvolucaoFotograficaArquivoOrm).delete).not.toHaveBeenCalled();
      expect(c.repo(ArquivoMidiaOrm).delete).not.toHaveBeenCalled();
    });
    it('R4-688-07: eliminação depois da decisão e antes do storage: nenhum objeto removido, 404, lápide mantida', async () => {
      const c = montar('ACTIVE');
      prepararSerie(c);
      c.repo(EvolucaoFotograficaOrm).save.mockImplementation(async (valor?: unknown) => { c.ficha.statusCicloVida = 'DELETED'; return valor as never; });
      await expect(c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin)).rejects.toThrow(new NotFoundException('Paciente nao encontrado.'));
      expect(c.armazenamento.excluirObjetoVerificado).not.toHaveBeenCalled();
      expect(c.repo(EvolucaoFotograficaOrm).delete).not.toHaveBeenCalled();
    });

    it('R4-688-07: continuação iniciada em DELETION_PENDING para se a ficha vira DELETED antes do storage', async () => {
      const c = montar('DELETION_PENDING');
      prepararSerie(c, new Date('2026-01-01T00:00:00Z'));
      c.repo(ArquivoMidiaOrm).find.mockImplementation(async () => {
        c.ficha.statusCicloVida = 'DELETED';
        return [{ id: 'arquivo-1', bucket: 'b', chaveObjeto: 'k' }] as never;
      });
      await expect(c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin)).rejects.toThrow('Paciente nao encontrado.');
      expect(c.armazenamento.excluirObjetoVerificado).not.toHaveBeenCalled();
    });

    it('R4-688-07: relê a ficha antes de cada remoção e para ao observar DELETED', async () => {
      const c = montar('ACTIVE');
      prepararSerie(c);
      c.repo(EvolucaoFotograficaArquivoOrm).find.mockResolvedValue([{ arquivoMidiaId: 'arquivo-1' }, { arquivoMidiaId: 'arquivo-2' }] as never);
      c.repo(ArquivoMidiaOrm).find.mockResolvedValue([
        { id: 'arquivo-1', bucket: 'b', chaveObjeto: 'k1' }, { id: 'arquivo-2', bucket: 'b', chaveObjeto: 'k2' }
      ] as never);
      c.armazenamento.excluirObjetoVerificado.mockImplementation(async () => { c.ficha.statusCicloVida = 'DELETED'; });
      await expect(c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin)).rejects.toThrow('Paciente nao encontrado.');
      expect(c.armazenamento.excluirObjetoVerificado).toHaveBeenCalledTimes(1);
      expect(c.repo(EvolucaoFotograficaOrm).delete).not.toHaveBeenCalled();
    });

    it('exclusão nova em DELETION_PENDING dá 409 antes da conferência de integridade dos anexos', async () => {
      const c = montar('DELETION_PENDING');
      prepararSerie(c);
      c.repo(ArquivoMidiaOrm).find.mockResolvedValue([] as never); // inconsistente: daria 400
      await expect(c.fotos.excluir('t-1', 'p-1', 'evolucao-1', superAdmin)).rejects.toThrow(MENSAGEM_ESCRITA_FICHA_BLOQUEADA);
    });
  });

  describe('compensação do upload de foto (R4-688-01)', () => {
    const dadosUpload = {
      consentimentoId: 'consentimento-1', protocolo: 'frente', capturadaEm: '2026-01-01', mimeType: 'image/jpeg', tamanhoBytes: 10, nomeArquivo: 'sintetico.jpg'
    } as never;
    const preparar = (c: Ctx) => {
      c.repo(ConsentimentoEvolucaoFotograficaOrm).findOne.mockResolvedValue({ id: 'consentimento-1', retencaoAte: '2099-01-01' } as never);
      c.repo(EvolucaoFotograficaOrm).findOne.mockResolvedValue({ id: 'gravado-1', tenantId: 't-1', pacienteId: 'p-1', excluidaEm: null } as never);
    };

    it('ficha em eliminação durante a reserva: esconde a série sob FOR UPDATE e devolve o erro original', async () => {
      const c = montar('ACTIVE');
      preparar(c);
      const original = new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA);
      c.mobile.solicitarUploadMidia.mockImplementation(async () => { c.ficha.statusCicloVida = 'DELETION_PENDING'; throw original; });
      await expect(c.fotos.solicitarUpload('t-1', 'p-1', dadosUpload, superAdmin)).rejects.toBe(original);
      expect(c.locksPaciente.at(-1)).toEqual({ mode: 'pessimistic_write' });
      expect(c.repo(EvolucaoFotograficaOrm).save).toHaveBeenLastCalledWith(expect.objectContaining({ excluidaEm: expect.any(Date) }));
    });

    it('ficha eliminada (DELETED) durante a reserva: não grava compensação e devolve o erro original', async () => {
      const c = montar('ACTIVE');
      preparar(c);
      const original = new NotFoundException('Paciente nao encontrado.');
      c.mobile.solicitarUploadMidia.mockImplementation(async () => { c.ficha.statusCicloVida = 'DELETED'; throw original; });
      await expect(c.fotos.solicitarUpload('t-1', 'p-1', dadosUpload, superAdmin)).rejects.toBe(original);
      expect(c.repo(EvolucaoFotograficaOrm).save).toHaveBeenCalledTimes(1); // só a criação da série
    });
  });
});
