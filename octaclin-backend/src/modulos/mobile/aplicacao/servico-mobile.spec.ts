import { ConflictException, HttpException } from '@nestjs/common';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ConsentimentoEvolucaoFotograficaOrm } from '../../pacientes/infraestrutura/consentimento-evolucao-fotografica.orm';
import { EvolucaoFotograficaArquivoOrm } from '../../pacientes/infraestrutura/evolucao-fotografica-arquivo.orm';
import { EvolucaoFotograficaOrm } from '../../pacientes/infraestrutura/evolucao-fotografica.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { AcompanhanteOrm } from '../infraestrutura/acompanhante.orm';
import { ArquivoMidiaOrm } from '../infraestrutura/arquivo-midia.orm';
import { LogDiarioRapidoOrm } from '../infraestrutura/log-diario-rapido.orm';
import { SincronizacaoMobileOrm } from '../infraestrutura/sincronizacao-mobile.orm';
import { ServicoMobile } from './servico-mobile';

const usuarioPaciente: UsuarioAutenticado = {
  usuarioId: 'usuario-paciente-1',
  tenantId: 'tenant-1',
  papel: 'Patient',
  emailHash: 'hash-paciente',
  permissoes: []
};

const usuarioProfissional: UsuarioAutenticado = {
  usuarioId: 'usuario-profissional-1',
  tenantId: 'tenant-1',
  papel: 'Professional',
  emailHash: 'hash-profissional',
  permissoes: []
};

const usuarioSuperAdmin: UsuarioAutenticado = {
  usuarioId: 'usuario-admin-1',
  tenantId: 'tenant-1',
  papel: 'SuperAdmin',
  emailHash: 'hash-admin',
  permissoes: []
};

const usuarioColaborador: UsuarioAutenticado = {
  usuarioId: 'usuario-colaborador-1',
  tenantId: 'tenant-1',
  papel: 'Collaborator',
  emailHash: 'hash-colaborador',
  permissoes: []
};

/** R4-688-11: a cópia confirmada tem chave própria por tentativa de confirmação. */
const SUFIXO_TENTATIVA = /^\/[0-9a-f-]{36}$/;
const chaveDaTentativa = (base: string) => ({
  asymmetricMatch: (valor: unknown) =>
    typeof valor === 'string' && valor.startsWith(base) && SUFIXO_TENTATIVA.test(valor.slice(base.length)),
  toAsymmetricMatcher: () => `chaveDaTentativa(${base})`
});

/** JPEG minimo e estruturalmente valido (SOI + SOF0 4x4 + SOS + EOI), usado onde o pipeline de imagem precisa de bytes reais. */
const JPEG_SINTETICO_VALIDO = Buffer.from([
  0xff, 0xd8,
  0xff, 0xc0, 0x00, 0x08, 0x08, 0x00, 0x04, 0x00, 0x04, 0x01,
  0xff, 0xda, 0x00, 0x02,
  0x00, 0x00,
  0xff, 0xd9
]);

interface DadosFake {
  pacientes?: Record<string, unknown>[];
  profissionais?: Record<string, unknown>[];
  consultas?: Record<string, unknown>[];
  diarios?: Record<string, unknown>[];
  arquivos?: Record<string, unknown>[];
  acompanhantes?: Record<string, unknown>[];
  sincronizacoes?: Record<string, unknown>[];
  evolucoesFotograficas?: Record<string, unknown>[];
  consentimentosFotograficos?: Record<string, unknown>[];
  vinculosFotograficos?: Record<string, unknown>[];
}

/** Fichas do teste corrente, para o filtro `exists` das listagens (o SQL é provado em PostgreSQL). */
let fichasDoTeste: Record<string, unknown>[] = [];

function correspondeValor(atual: unknown, esperado: unknown): boolean {
  if (!esperado || typeof esperado !== 'object') return atual === esperado;
  const operador = esperado as { _type?: string; _value?: unknown };
  if (operador._type === 'raw') {
    const { tenantFicha, usuarioFicha, profissionalFicha, idFicha } = (esperado as { _objectLiteralParameters: Record<string, unknown> })._objectLiteralParameters;
    return fichasDoTeste.some((ficha) => ficha.id === atual && ficha.tenantId === tenantFicha && ficha.statusCicloVida !== 'DELETED' &&
      (!usuarioFicha || (ficha.usuarioId === usuarioFicha && !ficha.arquivadoEm)) &&
      (!profissionalFicha || (ficha.profissionalResponsavelId === profissionalFicha && !ficha.arquivadoEm)) &&
      (!idFicha || ficha.id === idFicha));
  }
  if (operador._type === 'in') return Array.isArray(operador._value) && operador._value.includes(atual);
  if (operador._type === 'isNull') return atual === null || atual === undefined;
  if (operador._type === 'not') return !correspondeValor(atual, operador._value);
  return atual === esperado;
}

function filtrar(itens: Record<string, unknown>[], opcoes?: { where?: Record<string, unknown> }) {
  const where = opcoes?.where ?? {};
  return itens.filter((item) => Object.entries(where).every(([chave, valor]) => correspondeValor(item[chave], valor)));
}

function criarRepositorioFake(nome: string, itens: Record<string, unknown>[]) {
  return {
    create: jest.fn((entrada: Record<string, unknown>) => ({ id: `${nome}-1`, criadoEm: new Date(), ...entrada })),
    save: jest.fn(async (entrada: Record<string, unknown>) => entrada),
    find: jest.fn(async (opcoes?: { where?: Record<string, unknown> }) => filtrar(itens, opcoes)),
    findOne: jest.fn(async (opcoes?: { where?: Record<string, unknown> }) => filtrar(itens, opcoes)[0] ?? null),
    update: jest.fn(async (where: Record<string, unknown>, alteracao: Record<string, unknown>) => {
      const alvos = filtrar(itens, { where });
      alvos.forEach((item) => Object.assign(item, alteracao));
      return { affected: alvos.length };
    })
  };
}

function criarServico(dados: DadosFake = {}, usarIfNoneMatch = true) {
  fichasDoTeste = dados.pacientes ?? [];
  const eventos: Record<string, unknown>[] = [];
  const repositorios = {
    paciente: criarRepositorioFake('paciente', dados.pacientes ?? []),
    outbox: { ...criarRepositorioFake('evento', eventos), save: jest.fn(async (entrada: Record<string, unknown>) => { eventos.push(entrada); return entrada; }) },
    profissional: criarRepositorioFake('profissional', dados.profissionais ?? []),
    consulta: criarRepositorioFake('consulta', dados.consultas ?? []),
    diario: criarRepositorioFake('diario', dados.diarios ?? []),
    arquivo: criarRepositorioFake('arquivo', dados.arquivos ?? []),
    acompanhante: criarRepositorioFake('acompanhante', dados.acompanhantes ?? []),
    sincronizacao: criarRepositorioFake('sincronizacao', dados.sincronizacoes ?? [])
    ,evolucaoFotografica: criarRepositorioFake('evolucao-fotografica', dados.evolucoesFotograficas ?? [])
    ,consentimentoFotografico: criarRepositorioFake('consentimento-fotografico', dados.consentimentosFotograficos ?? [])
    ,vinculoFotografico: criarRepositorioFake('vinculo-fotografico', dados.vinculosFotograficos ?? [])
  };
  const gerenciador = {
    query: jest.fn(async () => undefined),
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === PacienteOrm) return repositorios.paciente;
      if (entidade === OutboxEventoOrm) return repositorios.outbox;
      if (entidade === ProfissionalOrm) return repositorios.profissional;
      if (entidade === AgendaConsultaOrm) return repositorios.consulta;
      if (entidade === LogDiarioRapidoOrm) return repositorios.diario;
      if (entidade === ArquivoMidiaOrm) return repositorios.arquivo;
      if (entidade === AcompanhanteOrm) return repositorios.acompanhante;
      if (entidade === SincronizacaoMobileOrm) return repositorios.sincronizacao;
      if (entidade === EvolucaoFotograficaOrm) return repositorios.evolucaoFotografica;
      if (entidade === ConsentimentoEvolucaoFotograficaOrm) return repositorios.consentimentoFotografico;
      if (entidade === EvolucaoFotograficaArquivoOrm) return repositorios.vinculoFotografico;
      throw new Error(`Repositorio nao mapeado: ${entidade.name}`);
    })
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao(gerenciador))
  };
  const criptografia = {
    criptografar: jest.fn((valor: string) => Buffer.from(`enc:${valor}`, 'utf8')),
    descriptografar: jest.fn((valor: Buffer) => valor.toString('utf8').replace('enc:', ''))
  };
  const senhas = { gerarHash: jest.fn((valor: string) => `hash:${valor}`) };
  const armazenamento = {
    bucket: 'octaclin-midias-teste',
    usarIfNoneMatch,
    criarUploadAssinado: jest.fn(async () => 'https://upload.example/assinado'),
    inspecionarObjeto: jest.fn(async () => ({
      tamanhoBytes: 321,
      mimeType: 'application/pdf',
      hashConteudo: 'sha256-real',
      conteudo: Buffer.from('%PDF-1.7 conteudo sintetico de teste')
    })),
    criarDownloadAssinado: jest.fn(async () => 'https://download.example/assinado'),
    promoverObjeto: jest.fn(async () => undefined),
    substituirObjeto: jest.fn(async (..._args: [string, string, Buffer, string, Record<string, string>]) => undefined),
    excluirObjeto: jest.fn(async () => undefined),
    excluirObjetoVerificado: jest.fn(async () => undefined),
    excluirTodasAsVersoes: jest.fn(async () => undefined)
  };
  const portalCliente = {
    checarLimite: jest.fn(async () => ({ permitido: true, restante: null }))
  };
  const antimalware = {
    garantirConteudoLimpo: jest.fn(async () => undefined)
  };

  return {
    servico: new ServicoMobile(
      executorTenant as never,
      criptografia as never,
      senhas as never,
      armazenamento as never,
      portalCliente as never,
      antimalware as never
    ),
    repositorios,
    eventos,
    criptografia,
    senhas,
    armazenamento,
    portalCliente,
    antimalware
  };
}

describe('ServicoMobile', () => {
  const pacientes = [
    {
      id: 'paciente-1',
      tenantId: 'tenant-1',
      usuarioId: 'usuario-paciente-1',
      profissionalResponsavelId: 'profissional-1',
      statusCicloVida: 'ACTIVE'
    },
    {
      id: 'paciente-2',
      tenantId: 'tenant-1',
      usuarioId: 'usuario-paciente-2',
      profissionalResponsavelId: 'profissional-2',
      statusCicloVida: 'ACTIVE'
    }
  ];

  it('deve listar para Patient apenas registros do proprio paciente', async () => {
    const { servico } = criarServico({
      pacientes,
      diarios: [
        { id: 'diario-1', tenantId: 'tenant-1', pacienteId: 'paciente-1' },
        { id: 'diario-2', tenantId: 'tenant-1', pacienteId: 'paciente-2' }
      ]
    });

    const diarios = await servico.listarDiarioRapido('tenant-1', usuarioPaciente);

    expect(diarios).toEqual([expect.objectContaining({ id: 'diario-1', pacienteId: 'paciente-1' })]);
  });

  it('grava so o valor cifrado e devolve o conteudo decifrado ao registrar', async () => {
    const { servico, repositorios } = criarServico({ pacientes });

    const registrado = await servico.registrarDiarioRapido(
      'tenant-1',
      { pacienteId: 'paciente-1', tipo: 'humor', valor: { escala: 4 } },
      usuarioPaciente
    );

    expect(repositorios.diario.save).toHaveBeenCalledWith(
      expect.objectContaining({
        valorCriptografado: Buffer.from(`enc:${JSON.stringify({ escala: 4 })}`, 'utf8')
      })
    );
    expect(repositorios.diario.save.mock.calls[0][0]).not.toHaveProperty('valor');
    expect(registrado.valor).toEqual({ escala: 4 });
  });

  it('le registro historico so com valor em claro, sem coluna cifrada', async () => {
    const { servico } = criarServico({
      pacientes,
      diarios: [{ id: 'diario-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', valor: { escala: 2 } }]
    });

    const [diario] = await servico.listarDiarioRapido('tenant-1', usuarioPaciente);

    expect(diario.valor).toEqual({ escala: 2 });
  });

  it('esvazia o valor do registro ilegivel sem derrubar a lista', async () => {
    const { servico, criptografia } = criarServico({
      pacientes,
      diarios: [
        { id: 'diario-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', valorCriptografado: Buffer.from('ruido') }
      ]
    });
    criptografia.descriptografar.mockImplementationOnce(() => {
      throw new Error('chave rotacionada');
    });

    const [diario] = await servico.listarDiarioRapido('tenant-1', usuarioPaciente);

    expect(diario.valor).toEqual({});
  });

  it('deve impedir Patient de gravar para outro paciente', async () => {
    const { servico, repositorios } = criarServico({ pacientes });

    await expect(
      servico.registrarDiarioRapido(
        'tenant-1',
        { pacienteId: 'paciente-2', tipo: 'humor', valor: { escala: 4 } },
        usuarioPaciente
      )
    ).rejects.toThrow('Paciente nao encontrado.');
    expect(repositorios.diario.save).not.toHaveBeenCalled();
  });

  it('deve listar para Professional apenas pacientes sob sua responsabilidade', async () => {
    const { servico } = criarServico({
      pacientes,
      profissionais: [{ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }],
      arquivos: [
        { id: 'arquivo-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'confirmado' },
        { id: 'arquivo-pendente', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'pendente' },
        { id: 'arquivo-2', tenantId: 'tenant-1', pacienteId: 'paciente-2', status: 'confirmado' }
      ]
    });

    const arquivos = await servico.listarArquivosMidia('tenant-1', usuarioProfissional);

    expect(arquivos).toEqual([expect.objectContaining({ id: 'arquivo-1', pacienteId: 'paciente-1' })]);
  });

  it('cria upload assinado sem confiar metadados do cliente', async () => {
    const { servico, repositorios, armazenamento, criptografia } = criarServico({ pacientes });

    const resultado = await servico.solicitarUploadMidia(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        tipo: 'documento',
        categoria: 'exame',
        nomeArquivo: 'hemograma.pdf',
        mimeType: 'application/pdf',
        tamanhoBytes: 999_999,
        hashConteudo: 'hash-forjado'
      },
      usuarioPaciente
    );

    expect(resultado.uploadUrl).toBe('https://upload.example/assinado');
    expect(resultado.uploadHeaders).toEqual(expect.objectContaining({
      'Content-Type': 'application/pdf',
      'If-None-Match': '*',
      'x-amz-meta-tenantid': 'tenant-1',
      'x-amz-meta-pacienteid': 'paciente-1'
    }));
    expect(repositorios.arquivo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'pendente',
        tamanhoBytes: '0',
        hashConteudo: undefined,
        mimeType: 'application/pdf',
        categoria: 'exame'
      })
    );
    expect(criptografia.criptografar).toHaveBeenCalledWith('hemograma.pdf');
    expect(armazenamento.criarUploadAssinado).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: 'application/pdf', tamanhoMaximoBytes: 999_999 })
    );
  });

  it('vincula anexo a consulta existente do mesmo paciente', async () => {
    const { servico, repositorios, armazenamento } = criarServico({
      pacientes,
      profissionais: [{ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }],
      consultas: [{ id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1' }]
    });

    await servico.solicitarUploadMidia(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        tipo: 'documento',
        mimeType: 'application/pdf',
        tamanhoBytes: 1024,
        vinculoClinico: { tipo: 'consulta', recursoId: 'consulta-1' }
      } as never,
      usuarioProfissional
    );

    expect(repositorios.arquivo.save).toHaveBeenCalledWith(expect.objectContaining({
      metadados: expect.objectContaining({
        vinculoClinico: { tipo: 'consulta', recursoId: 'consulta-1' }
      })
    }));
    expect(armazenamento.criarUploadAssinado).toHaveBeenCalledWith(expect.objectContaining({
      metadados: expect.objectContaining({ vinculoclinicotipo: 'consulta', vinculoclinicoid: 'consulta-1' })
    }));
  });

  it('recusa vinculo clinico que pertence a outro paciente', async () => {
    const { servico, repositorios, armazenamento } = criarServico({
      pacientes,
      profissionais: [{ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }],
      consultas: [{ id: 'consulta-2', tenantId: 'tenant-1', pacienteId: 'paciente-2' }]
    });

    await expect(
      servico.solicitarUploadMidia(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          tipo: 'documento',
          mimeType: 'application/pdf',
          tamanhoBytes: 1024,
          vinculoClinico: { tipo: 'consulta', recursoId: 'consulta-2' }
        } as never,
        usuarioProfissional
      )
    ).rejects.toThrow('Vinculo clinico nao encontrado.');
    expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    expect(armazenamento.criarUploadAssinado).not.toHaveBeenCalled();
  });

  it('impede Patient de criar vinculo clinico no proprio upload', async () => {
    const { servico, repositorios, armazenamento } = criarServico({ pacientes });

    await expect(
      servico.solicitarUploadMidia(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          tipo: 'documento',
          mimeType: 'application/pdf',
          tamanhoBytes: 1024,
          vinculoClinico: { tipo: 'consulta', recursoId: 'consulta-1' }
        } as never,
        usuarioPaciente
      )
    ).rejects.toThrow('Paciente nao pode vincular anexo a registro clinico.');
    expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    expect(armazenamento.criarUploadAssinado).not.toHaveBeenCalled();
  });

  it('devolve todos os metadados assinados ao formulario publico', async () => {
    const { servico } = criarServico({ pacientes });

    const resultado = await servico.solicitarUploadMidiaFormularioPublico(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        tipo: 'documento',
        mimeType: 'application/pdf',
        tamanhoBytes: 1024
      },
      { envioid: 'envio-1', perguntaid: 'pergunta-1' }
    );

    expect(resultado.uploadHeaders).toEqual({
      'Content-Type': 'application/pdf',
      'If-None-Match': '*',
      'x-amz-meta-tenantid': 'tenant-1',
      'x-amz-meta-pacienteid': 'paciente-1',
      'x-amz-meta-arquivoid': expect.any(String),
      'x-amz-meta-envioid': 'envio-1',
      'x-amz-meta-perguntaid': 'pergunta-1'
    });
  });

  it('omite escrita condicional do contrato quando o provedor nao a suporta', async () => {
    const { servico } = criarServico({ pacientes }, false);

    const resultado = await servico.solicitarUploadMidia(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        tipo: 'documento',
        mimeType: 'application/pdf',
        tamanhoBytes: 1024
      },
      usuarioPaciente
    );

    expect(resultado.uploadHeaders).not.toHaveProperty('If-None-Match');
  });

  it('confirma pelo objeto real e ignora tamanho e hash declarados anteriormente', async () => {
    const arquivo = {
      id: 'arquivo-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      tipo: 'documento',
      bucket: 'bucket',
      chaveObjeto: 'tenant-1/paciente-1/documento/arquivo-1',
      mimeType: 'application/pdf',
      tamanhoBytes: '0',
      hashConteudo: undefined,
      status: 'pendente'
    };
    const { servico, repositorios, armazenamento } = criarServico({ pacientes, arquivos: [arquivo] });
    const chavePendente = arquivo.chaveObjeto;
    const chaveConfirmada = chaveDaTentativa('confirmados/tenant-1/paciente-1/documento/arquivo-1');

    const confirmado = await servico.confirmarUploadMidia('tenant-1', 'arquivo-1', usuarioPaciente);

    // A inspecao le a copia ja promovida, nao o objeto pendente: assim o
    // conteudo validado e sempre o mesmo que fica servido, sem janela para o
    // cliente trocar o objeto pendente entre a promocao e a validacao.
    expect(armazenamento.inspecionarObjeto).toHaveBeenCalledWith(
      'bucket',
      chaveConfirmada,
      'documento',
      { arquivoid: 'arquivo-1', pacienteid: 'paciente-1', tenantid: 'tenant-1' }
    );
    expect(armazenamento.promoverObjeto).toHaveBeenCalledWith('bucket', chavePendente, chaveConfirmada);
    expect(armazenamento.promoverObjeto.mock.invocationCallOrder[0]).toBeLessThan(
      armazenamento.inspecionarObjeto.mock.invocationCallOrder[0]
    );
    expect(armazenamento.excluirObjeto).toHaveBeenCalledWith('bucket', chavePendente);
    expect(repositorios.arquivo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        chaveObjeto: chaveConfirmada,
        status: 'confirmado',
        tamanhoBytes: '321',
        mimeType: 'application/pdf',
        hashConteudo: 'sha256-real'
      })
    );
    expect(confirmado).toEqual(expect.objectContaining({ status: 'confirmado', tamanhoBytes: '321' }));
  });

  it('vincula a imagem a serie apenas com consentimento fotografico ainda ativo', async () => {
    const arquivo = {
      id: 'arquivo-foto-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'imagem', categoria: 'foto',
      bucket: 'bucket', chaveObjeto: 'pendentes/foto', mimeType: 'image/jpeg', tamanhoBytes: '0', status: 'pendente',
      metadados: { vinculoClinico: { tipo: 'evolucao_fotografica', recursoId: 'evolucao-1' } }
    };
    const { servico, repositorios, armazenamento } = criarServico({
      pacientes,
      arquivos: [arquivo],
      evolucoesFotograficas: [{ id: 'evolucao-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', consentimentoId: 'consentimento-1' }],
      consentimentosFotograficos: [{ id: 'consentimento-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', retencaoAte: '2030-01-01' }]
    });
    armazenamento.inspecionarObjeto.mockResolvedValueOnce({ tamanhoBytes: JPEG_SINTETICO_VALIDO.length, mimeType: 'image/jpeg', hashConteudo: 'sha256-foto', conteudo: JPEG_SINTETICO_VALIDO });

    await servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin);

    expect(repositorios.vinculoFotografico.save).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 'tenant-1', evolucaoFotograficaId: 'evolucao-1', arquivoMidiaId: 'arquivo-foto-1'
    }));
  });

  it('impede Patient de confirmar uma imagem clinica mesmo conhecendo o identificador do arquivo', async () => {
    const arquivo = {
      id: 'arquivo-foto-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'imagem', categoria: 'foto',
      bucket: 'bucket', chaveObjeto: 'pendentes/foto', mimeType: 'image/jpeg', tamanhoBytes: '0', status: 'pendente',
      metadados: { vinculoClinico: { tipo: 'evolucao_fotografica', recursoId: 'evolucao-1' } }
    };
    const { servico, repositorios, armazenamento } = criarServico({
      pacientes,
      arquivos: [arquivo],
      evolucoesFotograficas: [{ id: 'evolucao-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', consentimentoId: 'consentimento-1' }],
      consentimentosFotograficos: [{ id: 'consentimento-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', retencaoAte: '2030-01-01' }]
    });
    armazenamento.inspecionarObjeto.mockResolvedValueOnce({ tamanhoBytes: JPEG_SINTETICO_VALIDO.length, mimeType: 'image/jpeg', hashConteudo: 'sha256-foto', conteudo: JPEG_SINTETICO_VALIDO });

    await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioPaciente)).rejects.toThrow('Paciente nao pode confirmar imagem');
    expect(repositorios.vinculoFotografico.save).not.toHaveBeenCalled();
  });

  it('impede formulario publico de confirmar anexo de outro paciente', async () => {
    const arquivo = {
      id: 'arquivo-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      tipo: 'documento',
      bucket: 'bucket',
      chaveObjeto: 'tenant-1/paciente-1/documento/arquivo-1',
      status: 'pendente'
    };
    const { servico, armazenamento } = criarServico({ pacientes, arquivos: [arquivo] });

    await expect(
      servico.confirmarUploadMidiaFormularioPublico('tenant-1', 'arquivo-1', 'paciente-2', {
        envioid: 'envio-2',
        perguntaid: 'pergunta-2'
      })
    ).rejects.toThrow('Anexo nao encontrado.');
    expect(armazenamento.inspecionarObjeto).not.toHaveBeenCalled();
  });

  it('exclui o objeto antes de retirar o anexo do prontuario', async () => {
    const arquivo = {
      id: 'arquivo-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      tipo: 'documento',
      bucket: 'bucket',
      chaveObjeto: 'tenant-1/paciente-1/documento/arquivo-1',
      status: 'confirmado'
    };
    const { servico, repositorios, armazenamento } = criarServico({ pacientes, arquivos: [arquivo] });

    await servico.excluirArquivoMidia('tenant-1', 'arquivo-1', usuarioSuperAdmin);

    // A exclusao usa a variante que verifica com HEAD que o objeto deixou de
    // existir: nao basta o storage aceitar o DELETE, e preciso comprovar.
    expect(armazenamento.excluirObjetoVerificado).toHaveBeenCalledWith('bucket', arquivo.chaveObjeto);
    expect(repositorios.arquivo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'excluido' }));
  });

  it('nao marca o anexo como excluido quando a exclusao fisica nao pode ser confirmada', async () => {
    const arquivo = {
      id: 'arquivo-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      tipo: 'documento',
      bucket: 'bucket',
      chaveObjeto: 'tenant-1/paciente-1/documento/arquivo-1',
      status: 'confirmado'
    };
    const { servico, repositorios, armazenamento } = criarServico({ pacientes, arquivos: [arquivo] });
    armazenamento.excluirObjetoVerificado.mockRejectedValueOnce(new Error('Exclusao fisica do objeto nao pode ser confirmada.'));

    await expect(servico.excluirArquivoMidia('tenant-1', 'arquivo-1', usuarioSuperAdmin)).rejects.toThrow(
      'Exclusao fisica do objeto nao pode ser confirmada.'
    );
    expect(repositorios.arquivo.save).not.toHaveBeenCalled();
  });

  it('impede Patient de excluir anexos incorporados ao prontuario', async () => {
    const { servico, armazenamento } = criarServico({
      pacientes,
      arquivos: [{ id: 'arquivo-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'confirmado' }]
    });

    await expect(servico.excluirArquivoMidia('tenant-1', 'arquivo-1', usuarioPaciente)).rejects.toThrow(
      'Paciente nao pode excluir anexo do prontuario.'
    );
    expect(armazenamento.excluirObjeto).not.toHaveBeenCalled();
  });

  it('reserva a cota do plano antes de emitir uma URL assinada', async () => {
    const { servico, portalCliente, armazenamento } = criarServico({ pacientes });
    portalCliente.checarLimite.mockResolvedValueOnce({ permitido: true, restante: 1 } as never);

    await expect(
      servico.solicitarUploadMidia(
        'tenant-1',
        { pacienteId: 'paciente-1', tipo: 'documento', mimeType: 'application/pdf', tamanhoBytes: 2 * 1024 * 1024 },
        usuarioPaciente
      )
    ).rejects.toThrow('Limite de armazenamento do plano atingido.');
    expect(armazenamento.criarUploadAssinado).not.toHaveBeenCalled();
  });

  it('remove objeto rejeitado pela inspecao e nao o confirma', async () => {
    const arquivo = {
      id: 'arquivo-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      tipo: 'documento',
      bucket: 'bucket',
      chaveObjeto: 'tenant-1/paciente-1/documento/arquivo-1',
      status: 'pendente'
    };
    const { servico, repositorios, armazenamento } = criarServico({ pacientes, arquivos: [arquivo] });
    armazenamento.inspecionarObjeto.mockRejectedValueOnce(new Error('conteudo invalido'));
    const chaveConfirmada = chaveDaTentativa('confirmados/tenant-1/paciente-1/documento/arquivo-1');

    await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-1', usuarioPaciente)).rejects.toThrow('conteudo invalido');

    // A rejeicao limpa os dois lados: o objeto pendente e a copia que ja
    // tinha sido promovida antes da inspecao reprovar.
    expect(armazenamento.excluirObjeto).toHaveBeenCalledWith('bucket', arquivo.chaveObjeto);
    expect(armazenamento.excluirTodasAsVersoes).toHaveBeenCalledWith('bucket', chaveConfirmada);
    expect(repositorios.arquivo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'excluido', metadados: expect.objectContaining({ motivoRejeicao: 'validacao_conteudo' }) })
    );
  });

  it('rejeita e limpa quando a imagem excede as dimensoes maximas permitidas', async () => {
    const bombaDimensao = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x08, 0x08, 0xff, 0xff, 0xff, 0xff, 0x01, 0xff, 0xd9]);
    const arquivo = {
      id: 'arquivo-foto-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'imagem', categoria: 'foto',
      bucket: 'bucket', chaveObjeto: 'pendentes/foto', status: 'pendente', metadados: {}
    };
    const { servico, repositorios, armazenamento } = criarServico({ pacientes, arquivos: [arquivo] });
    armazenamento.inspecionarObjeto.mockResolvedValueOnce({
      tamanhoBytes: bombaDimensao.length,
      mimeType: 'image/jpeg',
      hashConteudo: 'sha256-bomba',
      conteudo: bombaDimensao
    });

    await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)).rejects.toThrow();

    expect(armazenamento.substituirObjeto).not.toHaveBeenCalled();
    expect(repositorios.arquivo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'excluido', metadados: expect.objectContaining({ motivoRejeicao: 'imagem_invalida' }) })
    );
  });

  it('rejeita e limpa quando o conteudo reprova na inspecao antimalware', async () => {
    const arquivo = {
      id: 'arquivo-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'documento',
      bucket: 'bucket', chaveObjeto: 'tenant-1/paciente-1/documento/arquivo-1', status: 'pendente', metadados: {}
    };
    const { servico, repositorios, armazenamento, antimalware } = criarServico({ pacientes, arquivos: [arquivo] });
    antimalware.garantirConteudoLimpo.mockRejectedValueOnce(new Error('Conteudo rejeitado pela inspecao antimalware.'));

    await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-1', usuarioPaciente)).rejects.toThrow(
      'Conteudo rejeitado pela inspecao antimalware.'
    );

    expect(armazenamento.excluirTodasAsVersoes).toHaveBeenCalledWith('bucket', chaveDaTentativa('confirmados/tenant-1/paciente-1/documento/arquivo-1'));
    expect(armazenamento.excluirObjeto).toHaveBeenCalledWith('bucket', arquivo.chaveObjeto);
    expect(repositorios.arquivo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'excluido', metadados: expect.objectContaining({ motivoRejeicao: 'antimalware' }) })
    );
  });

  it('sanitiza metadado de imagem antes de confirmar e persiste o hash do conteudo ja sanitizado', async () => {
    const comExif = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      Buffer.from([0xff, 0xe1, 0x00, 0x10]),
      Buffer.from('Exif\0\0GPS FALSO', 'ascii').subarray(0, 14),
      JPEG_SINTETICO_VALIDO.subarray(2)
    ]);
    const arquivo = {
      id: 'arquivo-foto-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'imagem', categoria: 'foto',
      bucket: 'bucket', chaveObjeto: 'pendentes/foto', status: 'pendente', metadados: {}
    };
    const { servico, repositorios, armazenamento } = criarServico({ pacientes, arquivos: [arquivo] });
    armazenamento.inspecionarObjeto.mockResolvedValueOnce({
      tamanhoBytes: comExif.length,
      mimeType: 'image/jpeg',
      hashConteudo: 'sha256-com-exif',
      conteudo: comExif
    });

    await servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin);

    expect(armazenamento.substituirObjeto).toHaveBeenCalledWith(
      'bucket',
      chaveDaTentativa('confirmados/tenant-1/paciente-1/imagem/arquivo-foto-1'),
      expect.any(Buffer),
      'image/jpeg',
      expect.any(Object)
    );
    const bytesSanitizados = armazenamento.substituirObjeto.mock.calls[0][2] as unknown as Buffer;
    expect(bytesSanitizados.length).toBeLessThan(comExif.length);
    expect(repositorios.arquivo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'confirmado', hashConteudo: expect.not.stringMatching(/^sha256-com-exif$/) })
    );
  });

  it('deve impedir Professional de gravar para paciente de outro responsavel', async () => {
    const { servico, repositorios } = criarServico({
      pacientes,
      profissionais: [{ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }]
    });

    await expect(
      servico.criarAcompanhante(
        'tenant-1',
        { pacienteId: 'paciente-2', nome: 'Contato', pin: '1234' },
        usuarioProfissional
      )
    ).rejects.toThrow('Paciente nao encontrado.');
    expect(repositorios.acompanhante.save).not.toHaveBeenCalled();
  });

  it('deve permitir SuperAdmin acessar qualquer paciente do tenant', async () => {
    const { servico, criptografia, senhas } = criarServico({ pacientes });

    const acompanhante = await servico.criarAcompanhante(
      'tenant-1',
      { pacienteId: 'paciente-2', nome: 'Contato sensivel', contato: '+5511999999999', pin: '1234' },
      usuarioSuperAdmin
    );

    expect(criptografia.criptografar).toHaveBeenCalledWith('Contato sensivel');
    expect(senhas.gerarHash).toHaveBeenCalledWith('1234');
    expect(acompanhante).toEqual(expect.objectContaining({ tenantId: 'tenant-1', pacienteId: 'paciente-2', ativo: true }));
    expect(acompanhante).not.toHaveProperty('pinHash');
    expect(acompanhante).not.toHaveProperty('nomeCriptografado');
    expect(acompanhante).not.toHaveProperty('contatoCriptografado');
  });

  it('deve bloquear Collaborator no servico', async () => {
    const { servico } = criarServico({ pacientes });

    await expect(servico.listarAcompanhantes('tenant-1', usuarioColaborador)).rejects.toThrow(
      'Usuario sem permissao para operar mobile.'
    );
  });

  it('deve validar escopo antes de reutilizar sincronizacao idempotente', async () => {
    const { servico, repositorios } = criarServico({
      pacientes,
      sincronizacoes: [{ tenantId: 'tenant-1', idLocal: 'local-1', recursoId: 'recurso-outro-paciente' }]
    });

    const resultado = await servico.sincronizarLote(
      'tenant-1',
      {
        itens: [{ idLocal: 'local-1', tipo: 'diario_rapido', payload: { pacienteId: 'paciente-2', tipo: 'humor', valor: {} } }]
      },
      usuarioPaciente
    );

    expect(resultado.resultados).toEqual([{ idLocal: 'local-1', status: 'erro', erro: 'Paciente nao encontrado.' }]);
    expect(repositorios.diario.save).not.toHaveBeenCalled();
  });

  it('deve preservar sincronizacao idempotente do proprio paciente no app', async () => {
    const { servico, repositorios } = criarServico({
      pacientes,
      sincronizacoes: [{ tenantId: 'tenant-1', pacienteId: 'paciente-1', idLocal: 'local-proprio', recursoId: 'recurso-existente' }]
    });

    const resultado = await servico.sincronizarLote(
      'tenant-1',
      {
        itens: [
          {
            idLocal: 'local-proprio',
            tipo: 'diario_rapido',
            payload: { pacienteId: 'paciente-1', tipo: 'humor', valor: {} }
          }
        ]
      },
      usuarioPaciente
    );

    expect(resultado.resultados).toEqual([
      { idLocal: 'local-proprio', status: 'sincronizado', recursoId: 'recurso-existente' }
    ]);
    expect(repositorios.diario.save).not.toHaveBeenCalled();
  });

  it('nao reutiliza recurso de outro paciente com o mesmo id local', async () => {
    const { servico, repositorios } = criarServico({
      pacientes,
      sincronizacoes: [{ tenantId: 'tenant-1', pacienteId: 'paciente-1', idLocal: 'local-repetido', recursoId: 'recurso-paciente-1' }]
    });

    const resultado = await servico.sincronizarLote(
      'tenant-1',
      {
        itens: [
          {
            idLocal: 'local-repetido',
            tipo: 'diario_rapido',
            payload: { pacienteId: 'paciente-2', tipo: 'humor', valor: {} }
          }
        ]
      },
      usuarioSuperAdmin
    );

    expect(resultado.resultados[0]).toEqual(
      expect.objectContaining({ idLocal: 'local-repetido', status: 'sincronizado' })
    );
    expect(resultado.resultados[0]?.recursoId).not.toBe('recurso-paciente-1');
    expect(repositorios.diario.save).toHaveBeenCalled();
    expect(repositorios.sincronizacao.save).toHaveBeenCalledWith(
      expect.objectContaining({ pacienteId: 'paciente-2', idLocal: 'local-repetido' })
    );
  });
  describe('CV-02b (R4-688-01): anexo clinico respeita o ciclo de vida da ficha', () => {
    const MENSAGEM_BLOQUEIO = 'Ficha em processo de eliminação: novas alterações estão bloqueadas.';
    const fichaEm = (status: string) => pacientes.map((p) => (p.id === 'paciente-1' ? { ...p, statusCicloVida: status } : { ...p }));
    const dadosUploadClinico = {
      pacienteId: 'paciente-1',
      tipo: 'documento',
      mimeType: 'application/pdf',
      tamanhoBytes: 1024,
      vinculoClinico: { tipo: 'consulta', recursoId: 'consulta-1' }
    };
    const contexto = (status: string) => ({
      pacientes: fichaEm(status),
      profissionais: [{ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }],
      consultas: [{ id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1' }]
    });
    const arquivoFotoPendente = () => ({
      id: 'arquivo-foto-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'imagem', categoria: 'foto',
      bucket: 'bucket', chaveObjeto: 'pendentes/foto', mimeType: 'image/jpeg', tamanhoBytes: '0', status: 'pendente',
      metadados: { vinculoClinico: { tipo: 'evolucao_fotografica', recursoId: 'evolucao-1' } }
    });

    it('recusa reservar anexo clinico com a ficha em eliminacao, sem gravar nem emitir URL', async () => {
      const { servico, repositorios, armazenamento } = criarServico(contexto('DELETION_PENDING'));

      await expect(servico.solicitarUploadMidia('tenant-1', dadosUploadClinico as never, usuarioProfissional))
        .rejects.toThrow(MENSAGEM_BLOQUEIO);
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
      expect(armazenamento.criarUploadAssinado).not.toHaveBeenCalled();
    });

    it('trava a ficha FOR SHARE ao reservar anexo clinico', async () => {
      const { servico, repositorios } = criarServico(contexto('ACTIVE'));

      await servico.solicitarUploadMidia('tenant-1', dadosUploadClinico as never, usuarioProfissional);

      expect(repositorios.paciente.findOne).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: expect.objectContaining({ _type: 'not', _value: 'DELETED' }) }),
        lock: { mode: 'pessimistic_read' }
      }));
    });

    it('responde como inexistente para anexo clinico de ficha eliminada', async () => {
      const { servico, repositorios, armazenamento } = criarServico(contexto('DELETED'));

      await expect(servico.solicitarUploadMidia('tenant-1', dadosUploadClinico as never, usuarioProfissional))
        .rejects.toThrow('Paciente nao encontrado.');
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
      expect(armazenamento.criarUploadAssinado).not.toHaveBeenCalled();
    });

    it('descarta a reserva e nao emite URL quando a ficha entra em eliminacao depois da reserva', async () => {
      const dados = contexto('ACTIVE');
      const { servico, repositorios, armazenamento } = criarServico({ ...dados, arquivos: [] });
      repositorios.arquivo.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
        dados.pacientes[0].statusCicloVida = 'DELETION_PENDING';
        return entrada;
      });

      await expect(servico.solicitarUploadMidia('tenant-1', dadosUploadClinico as never, usuarioProfissional))
        .rejects.toThrow(MENSAGEM_BLOQUEIO);
      expect(repositorios.arquivo.update).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-1', status: 'pendente' }),
        expect.objectContaining({ status: 'excluido' })
      );
      expect(armazenamento.criarUploadAssinado).not.toHaveBeenCalled();
    });

    it('nao confirma anexo clinico quando a ficha entrou em eliminacao (recusa antes do storage, R4-688-06)', async () => {
      const { servico, repositorios, armazenamento } = criarServico({
        pacientes: fichaEm('DELETION_PENDING'),
        arquivos: [arquivoFotoPendente()],
        evolucoesFotograficas: [{ id: 'evolucao-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', consentimentoId: 'consentimento-1' }],
        consentimentosFotograficos: [{ id: 'consentimento-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', retencaoAte: '2030-01-01' }]
      });
      armazenamento.inspecionarObjeto.mockResolvedValueOnce({ tamanhoBytes: JPEG_SINTETICO_VALIDO.length, mimeType: 'image/jpeg', hashConteudo: 'sha256-foto', conteudo: JPEG_SINTETICO_VALIDO });

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)).rejects.toThrow(MENSAGEM_BLOQUEIO);
      expect(repositorios.arquivo.save).not.toHaveBeenCalledWith(expect.objectContaining({ status: 'confirmado' }));
      expect(repositorios.vinculoFotografico.save).not.toHaveBeenCalled();
      expect(armazenamento.promoverObjeto).not.toHaveBeenCalled();
    });

    // ---- Re-revisão R4 (f2f1008a): R4-688-06 a 11 ----
    const fotoConfirmada = () => ({
      id: 'arquivo-foto-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'imagem', categoria: 'foto',
      bucket: 'bucket', chaveObjeto: 'confirmados/tenant-1/paciente-1/imagem/arquivo-foto-1/anterior', mimeType: 'image/jpeg',
      tamanhoBytes: '10', status: 'confirmado',
      metadados: { vinculoClinico: { tipo: 'evolucao_fotografica', recursoId: 'evolucao-1' } }
    });
    const serieFotografica = {
      evolucoesFotograficas: [{ id: 'evolucao-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', consentimentoId: 'consentimento-1' }],
      consentimentosFotograficos: [{ id: 'consentimento-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', retencaoAte: '2099-01-01' }],
      vinculosFotograficos: [{ tenantId: 'tenant-1', evolucaoFotograficaId: 'evolucao-1', arquivoMidiaId: 'arquivo-foto-1' }]
    };

    it.each([
      ['DELETION_PENDING', MENSAGEM_BLOQUEIO],
      ['DELETED', 'Anexo nao encontrado.']
    ])('R4-688-06: ficha ja em %s nao promove nem regrava o objeto clinico', async (status, mensagem) => {
      const { servico, repositorios, armazenamento } = criarServico({
        pacientes: fichaEm(status), arquivos: [arquivoFotoPendente()], ...serieFotografica, vinculosFotograficos: []
      });

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)).rejects.toThrow(mensagem);
      expect(armazenamento.promoverObjeto).not.toHaveBeenCalled();
      expect(armazenamento.substituirObjeto).not.toHaveBeenCalled();
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    });

    it('R4-688-06: ficha entra em eliminacao depois da promocao: nao regrava a imagem e apaga so a copia da tentativa', async () => {
      const comExif = Buffer.concat([
        Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe1, 0x00, 0x10]),
        Buffer.from('Exif\0\0GPS FALSO', 'ascii').subarray(0, 14), JPEG_SINTETICO_VALIDO.subarray(2)
      ]);
      const dados = { pacientes: fichaEm('ACTIVE'), arquivos: [arquivoFotoPendente()], ...serieFotografica, vinculosFotograficos: [] };
      const { servico, repositorios, armazenamento } = criarServico(dados);
      armazenamento.inspecionarObjeto.mockImplementationOnce(async () => {
        dados.pacientes[0].statusCicloVida = 'DELETION_PENDING';
        return { tamanhoBytes: comExif.length, mimeType: 'image/jpeg', hashConteudo: 'sha256-exif', conteudo: comExif };
      });

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)).rejects.toThrow(MENSAGEM_BLOQUEIO);
      expect(armazenamento.substituirObjeto).not.toHaveBeenCalled();
      const destino = (armazenamento.promoverObjeto.mock.calls[0] as unknown[])[2];
      expect(armazenamento.excluirTodasAsVersoes).toHaveBeenCalledWith('bucket', destino);
      expect(armazenamento.excluirObjeto).not.toHaveBeenCalledWith('bucket', 'pendentes/foto');
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    });

    it('R4-688-08: ficha eliminada (DELETED) depois da reserva: 404 uniforme, sem alterar a midia nem emitir URL', async () => {
      const dados = contexto('ACTIVE');
      const { servico, repositorios, armazenamento } = criarServico({ ...dados, arquivos: [] });
      repositorios.arquivo.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
        dados.pacientes[0].statusCicloVida = 'DELETED';
        return entrada;
      });

      await expect(servico.solicitarUploadMidia('tenant-1', dadosUploadClinico as never, usuarioProfissional))
        .rejects.toThrow('Paciente nao encontrado.');
      expect(repositorios.arquivo.update).not.toHaveBeenCalled();
      expect(armazenamento.criarUploadAssinado).not.toHaveBeenCalled();
    });

    it('R4-688-08: o descarte da reserva relê a ficha sob FOR SHARE na mesma transação', async () => {
      const dados = contexto('ACTIVE');
      const { servico, repositorios } = criarServico({ ...dados, arquivos: [] });
      repositorios.arquivo.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
        dados.pacientes[0].statusCicloVida = 'DELETION_PENDING';
        return entrada;
      });

      await expect(servico.solicitarUploadMidia('tenant-1', dadosUploadClinico as never, usuarioProfissional)).rejects.toThrow(MENSAGEM_BLOQUEIO);
      const ultimaLeitura = repositorios.paciente.findOne.mock.calls.at(-1)?.[0] as { lock?: unknown };
      expect(ultimaLeitura.lock).toEqual({ mode: 'pessimistic_read' });
      expect(repositorios.paciente.findOne.mock.invocationCallOrder.at(-1)).toBeLessThan(repositorios.arquivo.update.mock.invocationCallOrder[0]);
    });

    it.each(['confirmar', 'baixar'])('R4-688-09: %s anexo clinico ja confirmado de ficha DELETED responde 404', async (acao) => {
      const { servico, armazenamento } = criarServico({ pacientes: fichaEm('DELETED'), arquivos: [fotoConfirmada()], ...serieFotografica });
      const executar = acao === 'confirmar'
        ? servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)
        : servico.gerarAcessoArquivoMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin);
      await expect(executar).rejects.toThrow('Anexo nao encontrado.');
      expect(armazenamento.criarDownloadAssinado).not.toHaveBeenCalled();
    });

    it.each(['confirmar', 'baixar'])('R4-688-09: %s anexo clinico confirmado continua em DELETION_PENDING (leitura)', async (acao) => {
      const { servico, armazenamento } = criarServico({ pacientes: fichaEm('DELETION_PENDING'), arquivos: [fotoConfirmada()], ...serieFotografica });
      const executar = acao === 'confirmar'
        ? servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)
        : servico.gerarAcessoArquivoMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin);
      await expect(executar).resolves.toBeDefined();
      if (acao === 'baixar') expect(armazenamento.criarDownloadAssinado).toHaveBeenCalled();
    });

    it('R4-688-09: listagem omite foto clinica de ficha DELETED', async () => {
      const { servico } = criarServico({ pacientes: fichaEm('DELETED'), arquivos: [fotoConfirmada()], ...serieFotografica });
      await expect(servico.listarArquivosMidia('tenant-1', usuarioSuperAdmin)).resolves.toEqual([]);
    });

    it('R4-688-10: carteira reatribuida antes da trava da ficha: 404 sem reservar', async () => {
      const dados = contexto('ACTIVE');
      const { servico, repositorios, armazenamento } = criarServico({ ...dados, arquivos: [] });
      const original = repositorios.paciente.findOne.getMockImplementation()!;
      repositorios.paciente.findOne.mockImplementationOnce(async (opcoes) => {
        // Prova única: a mudança confirmada antes da trava aparece na própria consulta travada (lote 4).
        expect(opcoes).toMatchObject({ lock: { mode: 'pessimistic_read' } });
        dados.pacientes[0].profissionalResponsavelId = 'profissional-2';
        return original(opcoes);
      });

      await expect(servico.solicitarUploadMidia('tenant-1', dadosUploadClinico as never, usuarioProfissional))
        .rejects.toThrow('Paciente nao encontrado.');
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
      expect(armazenamento.criarUploadAssinado).not.toHaveBeenCalled();
    });

    it('R4-688-10: ficha arquivada antes da trava: 404 sem reservar', async () => {
      const dados = contexto('ACTIVE');
      const { servico, repositorios } = criarServico({ ...dados, arquivos: [] });
      const original = repositorios.paciente.findOne.getMockImplementation()!;
      repositorios.paciente.findOne.mockImplementationOnce(async (opcoes) => {
        // Prova única: a mudança confirmada antes da trava aparece na própria consulta travada (lote 4).
        expect(opcoes).toMatchObject({ lock: { mode: 'pessimistic_read' } });
        (dados.pacientes[0] as Record<string, unknown>).arquivadoEm = new Date();
        return original(opcoes);
      });

      await expect(servico.solicitarUploadMidia('tenant-1', dadosUploadClinico as never, usuarioProfissional))
        .rejects.toThrow('Paciente nao encontrado.');
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    });

    it('R4-688-11: outra chamada confirmou antes: a tentativa apaga so a propria copia, nunca a publicada', async () => {
      const arquivo = {
        id: 'arquivo-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'documento', bucket: 'bucket',
        chaveObjeto: 'pendentes/doc', mimeType: 'application/pdf', tamanhoBytes: '0', status: 'pendente', metadados: {}
      };
      const { servico, armazenamento } = criarServico({ pacientes, arquivos: [arquivo] });
      const chaveVencedora = 'confirmados/tenant-1/paciente-1/documento/arquivo-1/vencedora';
      armazenamento.inspecionarObjeto.mockImplementationOnce(async () => {
        Object.assign(arquivo, { status: 'confirmado', chaveObjeto: chaveVencedora });
        return { tamanhoBytes: 3, mimeType: 'application/pdf', hashConteudo: 'h', conteudo: Buffer.from('%PDF') };
      });

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-1', usuarioPaciente)).resolves.toMatchObject({ status: 'confirmado' });
      const destino = (armazenamento.promoverObjeto.mock.calls[0] as unknown[])[2];
      expect(destino).not.toBe(chaveVencedora);
      expect(armazenamento.excluirTodasAsVersoes).toHaveBeenCalledWith('bucket', destino);
      for (const excluir of [armazenamento.excluirObjeto, armazenamento.excluirObjetoVerificado, armazenamento.excluirTodasAsVersoes]) expect(excluir).not.toHaveBeenCalledWith('bucket', chaveVencedora);
    });

    it('R4-688-11: recusa tardia de ciclo de vida apaga so a copia da propria tentativa', async () => {
      const dados = { pacientes: fichaEm('ACTIVE'), arquivos: [arquivoFotoPendente()], ...serieFotografica, vinculosFotograficos: [] };
      const { servico, armazenamento, antimalware } = criarServico(dados);
      antimalware.garantirConteudoLimpo.mockImplementationOnce(async () => { dados.pacientes[0].statusCicloVida = 'DELETION_PENDING'; });
      armazenamento.inspecionarObjeto.mockResolvedValueOnce({ tamanhoBytes: JPEG_SINTETICO_VALIDO.length, mimeType: 'image/jpeg', hashConteudo: 'h', conteudo: JPEG_SINTETICO_VALIDO });

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)).rejects.toThrow(MENSAGEM_BLOQUEIO);
      const destino = (armazenamento.promoverObjeto.mock.calls[0] as unknown[])[2];
      expect(destino).toMatch(/^confirmados\/tenant-1\/paciente-1\/imagem\/arquivo-foto-1\/[0-9a-f-]{36}$/);
      expect(armazenamento.excluirTodasAsVersoes).toHaveBeenCalledWith('bucket', destino);
    });

    // ---- Segunda re-revisão R4 (467e4516): R4-688-12 a 15 ----
    const docClinico = (status: 'pendente' | 'confirmado') => ({
      id: 'arquivo-doc-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'documento', categoria: 'documento',
      bucket: 'bucket', chaveObjeto: status === 'pendente' ? 'pendentes/doc' : 'confirmados/tenant-1/paciente-1/documento/arquivo-doc-1/anterior',
      mimeType: 'application/pdf', tamanhoBytes: '3', status,
      metadados: { vinculoClinico: { tipo: 'documento_emitido', recursoId: 'documento-1' } }
    });
    const pdfInspecionado = { tamanhoBytes: 4, mimeType: 'application/pdf', hashConteudo: 'h', conteudo: Buffer.from('%PDF') };
    const leuComTrava = (repositorio: { findOne: jest.Mock }, modo: string) =>
      repositorio.findOne.mock.calls.some(([opcoes]) => (opcoes as { lock?: { mode?: string } } | undefined)?.lock?.mode === modo);

    it('R4-688-12: duas confirmacoes leem pendente antes do primeiro commit: a linha travada elege a vencedora', async () => {
      const arquivo = docClinico('pendente');
      const { servico, repositorios, armazenamento } = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [arquivo] });
      armazenamento.inspecionarObjeto.mockResolvedValue(pdfInspecionado);
      const original = repositorios.arquivo.findOne.getMockImplementation()!;
      // A primeira confirmação grava na linha compartilhada (o fake de save devolve a entrada; aqui ela persiste).
      repositorios.arquivo.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => Object.assign(arquivo, entrada));
      await servico.confirmarUploadMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin);
      const chaveVencedora = arquivo.chaveObjeto;
      expect(arquivo.status).toBe('confirmado');

      // A segunda leu a linha antes do commit da primeira: toda leitura sem trava devolve o snapshot pendente;
      // só a leitura travada (FOR UPDATE) enxerga o estado confirmado.
      const snapshot = docClinico('pendente');
      repositorios.arquivo.findOne.mockImplementation(async (opcoes?: { where?: Record<string, unknown> }) =>
        (opcoes as { lock?: unknown } | undefined)?.lock ? original(opcoes) : { ...snapshot });
      repositorios.arquivo.save.mockClear();
      armazenamento.excluirObjeto.mockClear();
      armazenamento.promoverObjeto.mockClear();

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin)).resolves.toMatchObject({ status: 'confirmado' });
      const destino = (armazenamento.promoverObjeto.mock.calls[0] as unknown[])[2];
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
      expect(arquivo.chaveObjeto).toBe(chaveVencedora);
      expect(armazenamento.excluirTodasAsVersoes).toHaveBeenCalledWith('bucket', destino);
      for (const excluir of [armazenamento.excluirObjeto, armazenamento.excluirObjetoVerificado, armazenamento.excluirTodasAsVersoes]) expect(excluir).not.toHaveBeenCalledWith('bucket', chaveVencedora);
      expect(leuComTrava(repositorios.arquivo, 'pessimistic_write')).toBe(true);
    });

    it.each([
      ['DELETION_PENDING', MENSAGEM_BLOQUEIO],
      ['DELETED', 'Anexo nao encontrado.']
    ])('R4-688-13: rota generica nao exclui anexo clinico declarado com a ficha em %s', async (status, mensagem) => {
      const { servico, repositorios, armazenamento } = criarServico({ pacientes: fichaEm(status), arquivos: [docClinico('confirmado')] });

      await expect(servico.excluirArquivoMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin)).rejects.toThrow(mensagem);
      expect(armazenamento.excluirObjetoVerificado).not.toHaveBeenCalled();
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    });

    it('R4-688-13: rota generica nao exclui foto com vinculo persistido (sem metadado) com a ficha em eliminacao', async () => {
      const foto = { ...fotoConfirmada(), metadados: {} };
      const { servico, repositorios, armazenamento } = criarServico({ pacientes: fichaEm('DELETION_PENDING'), arquivos: [foto], ...serieFotografica });

      await expect(servico.excluirArquivoMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)).rejects.toThrow(MENSAGEM_BLOQUEIO);
      expect(armazenamento.excluirObjetoVerificado).not.toHaveBeenCalled();
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    });

    it('R4-688-13: rota generica aplica a restricao de foto clinica (serie excluida: 404 sem storage)', async () => {
      const serie = { ...serieFotografica, evolucoesFotograficas: [] };
      const { servico, armazenamento } = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [fotoConfirmada()], ...serie });

      await expect(servico.excluirArquivoMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)).rejects.toThrow('Serie fotografica nao encontrada.');
      expect(armazenamento.excluirObjetoVerificado).not.toHaveBeenCalled();
    });

    it('R4-688-13: anexo clinico com ficha ativa: relê a ficha FOR SHARE antes do storage e marca excluido', async () => {
      const { servico, repositorios, armazenamento } = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [docClinico('confirmado')] });

      await servico.excluirArquivoMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin);
      expect(leuComTrava(repositorios.paciente, 'pessimistic_read')).toBe(true);
      const primeiraTrava = repositorios.paciente.findOne.mock.calls.findIndex(([o]) => (o as { lock?: unknown } | undefined)?.lock);
      expect(repositorios.paciente.findOne.mock.invocationCallOrder[primeiraTrava])
        .toBeLessThan(armazenamento.excluirObjetoVerificado.mock.invocationCallOrder[0]);
      expect(repositorios.arquivo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'excluido' }));
    });

    it('R4-688-13: ficha eliminada depois da remocao do objeto: 404 sem gravar na ficha eliminada', async () => {
      const dados = { pacientes: fichaEm('ACTIVE'), arquivos: [docClinico('confirmado')] };
      const { servico, repositorios, armazenamento } = criarServico(dados);
      armazenamento.excluirObjetoVerificado.mockImplementationOnce(async () => { dados.pacientes[0].statusCicloVida = 'DELETED'; });

      await expect(servico.excluirArquivoMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin)).rejects.toThrow('Anexo nao encontrado.');
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    });

    it('R4-688-13: ficha em eliminacao depois da remocao do objeto: registra a exclusao ja decidida', async () => {
      const dados = { pacientes: fichaEm('ACTIVE'), arquivos: [docClinico('confirmado')] };
      const { servico, repositorios, armazenamento } = criarServico(dados);
      armazenamento.excluirObjetoVerificado.mockImplementationOnce(async () => { dados.pacientes[0].statusCicloVida = 'DELETION_PENDING'; });

      await servico.excluirArquivoMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin);
      expect(repositorios.arquivo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'excluido' }));
      expect(leuComTrava(repositorios.arquivo, 'pessimistic_write')).toBe(true);
    });

    it.each([
      ['DELETED', usuarioSuperAdmin, 0],
      ['DELETION_PENDING', usuarioSuperAdmin, 1],
      ['ACTIVE', usuarioPaciente, 1]
    ])('R4-688-14: listagem de anexo clinico declarado (documento) com a ficha em %s', async (status, usuario, quantidade) => {
      const { servico } = criarServico({ pacientes: fichaEm(status), arquivos: [docClinico('confirmado')] });
      await expect(servico.listarArquivosMidia('tenant-1', usuario)).resolves.toHaveLength(quantidade);
    });

    it('R4-688-14: paciente de ficha DELETED recebe a negação de usuário sem ficha na listagem', async () => {
      const { servico } = criarServico({ pacientes: fichaEm('DELETED'), arquivos: [docClinico('confirmado')] });
      await expect(servico.listarArquivosMidia('tenant-1', usuarioPaciente)).rejects.toThrow('Usuario nao possui paciente vinculado.');
    });

    it('R4-688-15: falha comum depois da ficha virar DELETED: apaga so a copia da tentativa e preserva a reserva', async () => {
      const dados = { pacientes: fichaEm('ACTIVE'), arquivos: [docClinico('pendente')] };
      const { servico, repositorios, armazenamento, antimalware } = criarServico(dados);
      armazenamento.inspecionarObjeto.mockResolvedValueOnce(pdfInspecionado);
      antimalware.garantirConteudoLimpo.mockImplementationOnce(async () => {
        dados.pacientes[0].statusCicloVida = 'DELETED';
        throw new Error('Conteudo rejeitado pela inspecao antimalware.');
      });

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin)).rejects.toThrow('Conteudo rejeitado');
      const destino = (armazenamento.promoverObjeto.mock.calls[0] as unknown[])[2];
      expect(armazenamento.excluirTodasAsVersoes).toHaveBeenCalledWith('bucket', destino);
      expect(armazenamento.excluirObjeto).not.toHaveBeenCalledWith('bucket', 'pendentes/doc');
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
      expect(dados.arquivos[0].status).toBe('pendente');
    });

    it('R4-688-15: falha comum enquanto outra confirmacao venceu: nao apaga o pendente nem rebaixa a vencedora', async () => {
      const arquivo = docClinico('pendente');
      const { servico, repositorios, armazenamento, antimalware } = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [arquivo] });
      const chaveVencedora = 'confirmados/tenant-1/paciente-1/documento/arquivo-doc-1/vencedora';
      armazenamento.inspecionarObjeto.mockResolvedValueOnce(pdfInspecionado);
      antimalware.garantirConteudoLimpo.mockImplementationOnce(async () => {
        Object.assign(arquivo, { status: 'confirmado', chaveObjeto: chaveVencedora });
        throw new Error('Conteudo rejeitado pela inspecao antimalware.');
      });

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin)).rejects.toThrow('Conteudo rejeitado');
      expect(armazenamento.excluirObjeto).not.toHaveBeenCalledWith('bucket', 'pendentes/doc');
      for (const excluir of [armazenamento.excluirObjeto, armazenamento.excluirObjetoVerificado, armazenamento.excluirTodasAsVersoes]) expect(excluir).not.toHaveBeenCalledWith('bucket', chaveVencedora);
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
      expect(arquivo.status).toBe('confirmado');
    });

    it('R4-688-15: falha comum com a ficha em eliminacao: descarte protetivo relê a ficha sob trava e transiciona a reserva', async () => {
      const dados = { pacientes: fichaEm('ACTIVE'), arquivos: [docClinico('pendente')] };
      const { servico, repositorios, armazenamento, antimalware } = criarServico(dados);
      armazenamento.inspecionarObjeto.mockResolvedValueOnce(pdfInspecionado);
      antimalware.garantirConteudoLimpo.mockImplementationOnce(async () => {
        dados.pacientes[0].statusCicloVida = 'DELETION_PENDING';
        repositorios.paciente.findOne.mockClear();
        throw new Error('Conteudo rejeitado pela inspecao antimalware.');
      });

      await expect(servico.confirmarUploadMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin)).rejects.toThrow('Conteudo rejeitado');
      expect(leuComTrava(repositorios.paciente, 'pessimistic_read')).toBe(true);
      expect(leuComTrava(repositorios.arquivo, 'pessimistic_write')).toBe(true);
      expect(repositorios.arquivo.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'excluido', metadados: expect.objectContaining({ motivoRejeicao: 'antimalware' }) })
      );
      expect(armazenamento.excluirObjeto).toHaveBeenCalledWith('bucket', 'pendentes/doc');
      expect(armazenamento.excluirTodasAsVersoes.mock.invocationCallOrder[0]).toBeLessThan(armazenamento.excluirObjeto.mock.invocationCallOrder[0]);
    });

    // ---- Terceira re-revisão R4 (e93a12f4): R4-688-16 e 17 ----
    it('R4-688-16: confirmacao troca a chave antes do storage da exclusao: 409 sem rebaixar a vencedora', async () => {
      const arquivo = docClinico('pendente');
      const { servico, repositorios, armazenamento } = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [arquivo] });
      const chaveVencedora = 'confirmados/tenant-1/paciente-1/documento/arquivo-doc-1/vencedora';
      armazenamento.excluirObjetoVerificado.mockImplementationOnce(async () => {
        Object.assign(arquivo, { status: 'confirmado', chaveObjeto: chaveVencedora });
      });

      await expect(servico.excluirArquivoMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin)).rejects.toThrow(ConflictException);
      expect(armazenamento.excluirObjetoVerificado).toHaveBeenCalledWith('bucket', 'pendentes/doc');
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
      expect(arquivo).toMatchObject({ status: 'confirmado', chaveObjeto: chaveVencedora });
    });

    it('R4-688-16: a decisao usa a chave lida sob FOR UPDATE, com o lock liberado antes do storage', async () => {
      const { servico, repositorios, armazenamento } = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [docClinico('confirmado')] });

      await servico.excluirArquivoMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin);
      const travas = repositorios.arquivo.findOne.mock.calls
        .map((chamada, indice) => ({ chamada: chamada[0] as { lock?: { mode?: string } } | undefined, ordem: repositorios.arquivo.findOne.mock.invocationCallOrder[indice] }))
        .filter(({ chamada }) => chamada?.lock?.mode === 'pessimistic_write');
      expect(travas.length).toBeGreaterThanOrEqual(2);
      expect(travas[0].ordem).toBeLessThan(armazenamento.excluirObjetoVerificado.mock.invocationCallOrder[0]);
      expect(repositorios.arquivo.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'excluido' }));
    });

    it('R4-688-16: reserva ja descartada pela compensacao da confirmacao (mesma chave): sucesso sem regravar', async () => {
      const arquivo = docClinico('pendente');
      const { servico, repositorios, armazenamento } = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [arquivo] });
      armazenamento.excluirObjetoVerificado.mockImplementationOnce(async () => { Object.assign(arquivo, { status: 'excluido' }); });

      await expect(servico.excluirArquivoMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin)).resolves.toBeUndefined();
      expect(repositorios.arquivo.save).not.toHaveBeenCalled();
    });

    it.each([
      ['DELETED', 'Anexo nao encontrado.'],
      ['DELETION_PENDING', null]
    ])('R4-688-17: exclusao repetida de anexo clinico ja excluido com a ficha em %s', async (status, mensagem) => {
      const { servico, armazenamento } = criarServico({ pacientes: fichaEm(status), arquivos: [{ ...docClinico('confirmado'), status: 'excluido' }] });
      const execucao = servico.excluirArquivoMidia('tenant-1', 'arquivo-doc-1', usuarioSuperAdmin);
      if (mensagem) await expect(execucao).rejects.toThrow(mensagem);
      else await expect(execucao).resolves.toBeUndefined();
      expect(armazenamento.excluirObjetoVerificado).not.toHaveBeenCalled();
    });

    it.each(['excluir', 'baixar', 'confirmar'])('R4-688-17: %s foto de serie excluida em ficha DELETED responde o 404 uniforme', async (acao) => {
      const serie = { ...serieFotografica, evolucoesFotograficas: [] };
      const { servico, armazenamento } = criarServico({ pacientes: fichaEm('DELETED'), arquivos: [fotoConfirmada()], ...serie });
      const execucao = acao === 'excluir'
        ? servico.excluirArquivoMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)
        : acao === 'baixar'
          ? servico.gerarAcessoArquivoMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin)
          : servico.confirmarUploadMidia('tenant-1', 'arquivo-foto-1', usuarioSuperAdmin);
      await expect(execucao).rejects.toThrow('Anexo nao encontrado.');
      expect(armazenamento.excluirObjetoVerificado).not.toHaveBeenCalled();
      expect(armazenamento.criarDownloadAssinado).not.toHaveBeenCalled();
    });

    describe('lote 4: todo anexo e registro do app segue a ficha, com ou sem vinculo clinico', () => {
      const uploadSimples = { pacienteId: 'paciente-1', tipo: 'documento', mimeType: 'application/pdf', tamanhoBytes: 1024 } as never;
      const anexo = (status: string) => ({
        id: 'anexo-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'documento', categoria: 'documento', bucket: 'bucket',
        chaveObjeto: `${status}/anexo`, mimeType: 'application/pdf', tamanhoBytes: '0', status, metadados: {}
      });
      const montar = (ficha: string, status = 'pendente') => criarServico({
        pacientes: fichaEm(ficha), profissionais: contexto(ficha).profissionais, arquivos: [anexo(status)],
        diarios: [{ id: 'diario-1', tenantId: 'tenant-1', pacienteId: 'paciente-1' }],
        acompanhantes: [{ id: 'acompanhante-1', tenantId: 'tenant-1', pacienteId: 'paciente-1' }],
        sincronizacoes: [{ id: 's-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', idLocal: 'ja-enviado', recursoId: 'diario-1' }]
      });
      type Fixture = ReturnType<typeof montar>;
      const diario = { pacienteId: 'paciente-1', tipo: 'humor', valor: { escala: 4 } } as never;
      const ESCRITAS: Array<[string, (f: Fixture) => Promise<unknown>]> = [
        ['reservar anexo', (f) => f.servico.solicitarUploadMidia('tenant-1', uploadSimples, usuarioPaciente)],
        ['reservar anexo do formulario publico', (f) => f.servico.solicitarUploadMidiaFormularioPublico('tenant-1', uploadSimples, {})],
        ['confirmar anexo', (f) => f.servico.confirmarUploadMidia('tenant-1', 'anexo-1', usuarioPaciente)],
        ['confirmar anexo do formulario publico', (f) => f.servico.confirmarUploadMidiaFormularioPublico('tenant-1', 'anexo-1', 'paciente-1', {})],
        ['excluir anexo', (f) => f.servico.excluirArquivoMidia('tenant-1', 'anexo-1', usuarioProfissional)],
        ['diario rapido', (f) => f.servico.registrarDiarioRapido('tenant-1', diario, usuarioPaciente)],
        ['acompanhante', (f) => f.servico.criarAcompanhante('tenant-1', { pacienteId: 'paciente-1', nome: 'Pessoa sintetica', pin: '0000' } as never, usuarioPaciente)]
      ];
      it.each(ESCRITAS.flatMap(([nome, chamar]) => [
        [nome, 'DELETION_PENDING', MENSAGEM_BLOQUEIO, chamar] as const, [nome, 'DELETED', /^(confirmar|excluir) anexo/.test(nome) ? 'Anexo nao encontrado.' : 'Paciente nao encontrado.', chamar] as const
      ]))('%s em %s: recusa sem gravar e sem efeito no storage', async (_nome, estado, mensagem, chamar) => {
        const f = montar(estado);
        await expect(chamar(f)).rejects.toThrow(mensagem);
        for (const repo of [f.repositorios.arquivo, f.repositorios.diario, f.repositorios.acompanhante]) expect(repo.save).not.toHaveBeenCalled();
        for (const efeito of ['criarUploadAssinado', 'promoverObjeto', 'excluirObjeto', 'excluirObjetoVerificado'] as const) expect(f.armazenamento[efeito]).not.toHaveBeenCalled();
      });
      it.each(ESCRITAS)('%s: ficha ativa segue gravando, com a ficha travada FOR SHARE', async (_nome, chamar) => {
        const f = montar('ACTIVE');
        await chamar(f);
        expect(f.repositorios.paciente.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'pessimistic_read' } }));
        expect([f.repositorios.arquivo, f.repositorios.diario, f.repositorios.acompanhante].some((repo) => repo.save.mock.calls.length > 0)).toBe(true);
      });
      it('DELETION_PENDING: ler, baixar e repetir confirmação continuam', async () => {
        const f = montar('DELETION_PENDING', 'confirmado');
        await expect(f.servico.listarDiarioRapido('tenant-1', usuarioPaciente)).resolves.toHaveLength(1);
        await expect(f.servico.listarArquivosMidia('tenant-1', usuarioPaciente)).resolves.toHaveLength(1);
        await expect(f.servico.gerarAcessoArquivoMidia('tenant-1', 'anexo-1', usuarioPaciente)).resolves.toMatchObject({ expiraEmSegundos: 300 });
        await expect(f.servico.confirmarUploadMidia('tenant-1', 'anexo-1', usuarioPaciente)).resolves.toMatchObject({ status: 'confirmado' });
      });
      it('DELETED: SuperAdmin também não lista nem baixa; o formulário público não repete a confirmação', async () => {
        const f = montar('DELETED', 'confirmado');
        await expect(f.servico.listarDiarioRapido('tenant-1', usuarioSuperAdmin)).resolves.toEqual([]);
        await expect(f.servico.listarAcompanhantes('tenant-1', usuarioSuperAdmin)).resolves.toEqual([]);
        await expect(f.servico.listarArquivosMidia('tenant-1', usuarioSuperAdmin)).resolves.toEqual([]);
        await expect(f.servico.gerarAcessoArquivoMidia('tenant-1', 'anexo-1', usuarioSuperAdmin)).rejects.toThrow('Anexo nao encontrado.');
        await expect(f.servico.confirmarUploadMidiaFormularioPublico('tenant-1', 'anexo-1', 'paciente-1', {})).rejects.toThrow('Anexo nao encontrado.');
        await expect(f.servico.listarDiarioRapido('tenant-1', usuarioPaciente)).rejects.toThrow('Usuario nao possui paciente vinculado.');
      });
      it('sincronização em DELETION_PENDING: item novo volta com erro; item já enviado devolve o registro anterior', async () => {
        const f = montar('DELETION_PENDING');
        const item = (idLocal: string) => ({ idLocal, tipo: 'diario_rapido', payload: diario });
        await expect(f.servico.sincronizarLote('tenant-1', { itens: [item('novo'), item('ja-enviado')] } as never, usuarioPaciente)).resolves.toEqual({
          resultados: [{ idLocal: 'novo', status: 'erro', erro: MENSAGEM_BLOQUEIO }, { idLocal: 'ja-enviado', status: 'sincronizado', recursoId: 'diario-1' }]
        });
        expect(f.repositorios.diario.save).not.toHaveBeenCalled();
      });
    });
    describe('revisão independente de 2026-12-23 (R4-742)', () => {
      const pendente = (extra: Record<string, unknown> = {}) => ({
        id: 'anexo-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', tipo: 'documento', categoria: 'documento', bucket: 'bucket',
        chaveObjeto: 'pendentes/anexo', mimeType: 'application/pdf', tamanhoBytes: '0', status: 'pendente', metadados: {}, ...extra
      });
      const confirmar = (f: ReturnType<typeof criarServico>) => f.servico.confirmarUploadMidia('tenant-1', 'anexo-1', usuarioSuperAdmin);
      const destinoDe = (f: ReturnType<typeof criarServico>) => (f.armazenamento.promoverObjeto.mock.calls[0] as unknown[])[2];

      it('R4-742-01: expirar reserva não regrava anexo que outra chamada confirmou depois da busca', async () => {
        const publicado = pendente({ id: 'anexo-vencido', status: 'confirmado', chaveObjeto: 'confirmados/vencedora' });
        const vencido = pendente({ id: 'anexo-antigo', chaveObjeto: 'pendentes/antigo', criadoEm: new Date(0) });
        const f = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [publicado, vencido] });
        // A busca devolve a cópia lida antes de a confirmação concorrente ser gravada.
        f.repositorios.arquivo.find.mockResolvedValueOnce([
          pendente({ id: 'anexo-vencido', chaveObjeto: 'pendentes/vencido', criadoEm: new Date(0) }), { ...vencido }
        ]);
        await f.servico.solicitarUploadMidia('tenant-1', { pacienteId: 'paciente-1', tipo: 'documento', mimeType: 'application/pdf', tamanhoBytes: 10 } as never, usuarioPaciente);
        expect(publicado).toMatchObject({ status: 'confirmado', chaveObjeto: 'confirmados/vencedora' });
        expect(vencido).toMatchObject({ status: 'excluido', excluidoEm: expect.any(Date) });
        expect(f.armazenamento.excluirObjeto.mock.calls).toEqual([['bucket', 'pendentes/antigo']]);
      });

      it('R4-742-02: a chave da tentativa é gravada antes da cópia e encerrada junto com a confirmação', async () => {
        const f = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [pendente()] });
        f.armazenamento.promoverObjeto.mockImplementationOnce(async (...args: unknown[]) => {
          expect(f.eventos).toMatchObject([{ tenantId: 'tenant-1', tipo: 'midia.copia.conferir', status: 'pendente',
            payload: { arquivoId: 'anexo-1', bucket: 'bucket', chaveObjeto: args[2] } }]);
          return undefined;
        });
        await expect(confirmar(f)).resolves.toMatchObject({ status: 'confirmado' });
        expect(f.eventos).toMatchObject([{ status: 'processado', processadoEm: expect.any(Date) }]);
        expect(f.armazenamento.excluirTodasAsVersoes).not.toHaveBeenCalled();
      });

      it.each(['recusa', 'replay'])('R4-742-02: cópia não adotada (%s): R4-742-07: apaga a cópia, mas o registro segue com a conferência', async (caso) => {
        for (const falhaStorage of [false, true]) {
          const arquivo = pendente();
          const f = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [arquivo] });
          f.antimalware.garantirConteudoLimpo.mockImplementationOnce(async () => {
            if (caso === 'recusa') throw new Error('Conteudo rejeitado');
            Object.assign(arquivo, { status: 'confirmado', chaveObjeto: 'confirmados/vencedora' });
          });
          if (falhaStorage) f.armazenamento.excluirTodasAsVersoes.mockRejectedValue(new Error('storage indisponivel'));
          if (caso === 'recusa') await expect(confirmar(f)).rejects.toThrow('Conteudo rejeitado');
          else await expect(confirmar(f)).resolves.toMatchObject({ status: 'confirmado' });
          expect(f.armazenamento.excluirTodasAsVersoes).toHaveBeenCalledWith('bucket', destinoDe(f));
          expect(f.eventos).toMatchObject([{ status: 'pendente' }]);
        }
      });

      it('R4-742-02: escrita no storage de resultado incerto fica para a conferência', async () => {
        const f = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [pendente()] });
        f.armazenamento.promoverObjeto.mockRejectedValueOnce(new Error('tempo esgotado'));
        await expect(confirmar(f)).rejects.toThrow('tempo esgotado');
        expect(f.eventos).toMatchObject([{ status: 'pendente' }]);
      });

      it('R4-742-02: falha de banco na gravação final não apaga a cópia, que pode ter sido publicada', async () => {
        const f = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [pendente()] });
        f.repositorios.arquivo.save.mockRejectedValueOnce(new Error('conexao perdida'));
        await expect(confirmar(f)).rejects.toThrow('conexao perdida');
        expect(f.armazenamento.excluirTodasAsVersoes).not.toHaveBeenCalled();
      });

      it('R4-742-02: tentativa já recolhida pela conferência não é publicada', async () => {
        const f = criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [pendente()] });
        f.antimalware.garantirConteudoLimpo.mockImplementationOnce(async () => { f.eventos[0].status = 'processando'; });
        await expect(confirmar(f)).rejects.toMatchObject({ status: 409 });
        expect(f.repositorios.arquivo.save).not.toHaveBeenCalled();
      });

      it.each(['baixar', 'confirmar', 'confirmar no formulário', 'excluir'])('R4-742-05: %s responde o mesmo para ficha eliminada e anexo inexistente', async (rota) => {
        const chamar = (f: ReturnType<typeof criarServico>) => ({
          baixar: () => f.servico.gerarAcessoArquivoMidia('tenant-1', 'anexo-1', usuarioSuperAdmin),
          confirmar: () => confirmar(f),
          'confirmar no formulário': () => f.servico.confirmarUploadMidiaFormularioPublico('tenant-1', 'anexo-1', 'paciente-1', {}),
          excluir: () => f.servico.excluirArquivoMidia('tenant-1', 'anexo-1', usuarioSuperAdmin)
        })[rota]!().then(() => 'sem erro', (erro: HttpException) => ({ status: erro.getStatus(), corpo: erro.getResponse() }));
        const inexistente = await chamar(criarServico({ pacientes: fichaEm('ACTIVE'), arquivos: [] }));
        expect(inexistente).toMatchObject({ status: 404, corpo: { message: 'Anexo nao encontrado.' } });
        for (const status of ['pendente', 'confirmado', 'excluido']) {
          await expect(chamar(criarServico({ pacientes: fichaEm('DELETED'), arquivos: [pendente({ status })] }))).resolves.toEqual(inexistente);
        }
        if (rota === 'confirmar') {
          const pacientesDoCaso = fichaEm('ACTIVE');
          const f = criarServico({ pacientes: pacientesDoCaso, arquivos: [pendente()] });
          f.antimalware.garantirConteudoLimpo.mockImplementationOnce(async () => { pacientesDoCaso[0].statusCicloVida = 'DELETED'; });
          await expect(chamar(f)).resolves.toEqual(inexistente);
        }
      });
    });
  });
});
