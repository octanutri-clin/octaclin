import { NotFoundException } from '@nestjs/common';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { EnvioMaterialPacienteOrm } from '../infraestrutura/envio-material-paciente.orm';
import { MaterialEducativoOrm } from '../infraestrutura/material-educativo.orm';
import { ServicoMateriais } from './servico-materiais';

const usuarioColaborador: UsuarioAutenticado = {
  usuarioId: 'usuario-colaborador-1',
  tenantId: 'tenant-1',
  papel: 'Collaborator',
  emailHash: 'hash-colaborador',
  permissoes: []
};

describe('ServicoMateriais', () => {
  it.each(['material de outro tenant', 'paciente de outro tenant', 'paciente de outro profissional'])(
    'recusa lote com %s e nao grava nenhum envio', async (cenario) => {
      const usuario: UsuarioAutenticado = cenario === 'paciente de outro profissional'
        ? { ...usuarioColaborador, usuarioId: 'usuario-profissional-1', papel: 'Professional' }
        : usuarioColaborador;
      const material = { id: 'm1', tenantId: cenario === 'material de outro tenant' ? 'tenant-2' : 'tenant-1', ativo: true };
      const pacientes = [
        { id: 'p1', statusCicloVida: 'ACTIVE', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1' },
        { id: 'p2', statusCicloVida: 'ACTIVE', tenantId: cenario === 'paciente de outro tenant' ? 'tenant-2' : 'tenant-1', profissionalResponsavelId: cenario === 'paciente de outro profissional' ? 'profissional-2' : 'profissional-1' }
      ];
      const envioRepo = { create: jest.fn((dados) => dados), save: jest.fn() };
      const repositorios = new Map<unknown, unknown>([
        [MaterialEducativoOrm, { findOne: jest.fn(async ({ where }: { where: { id: string; tenantId: string; ativo: boolean } }) =>
          material.id === where.id && material.tenantId === where.tenantId && where.ativo ? material : null) }],
        [PacienteOrm, { findOne: jest.fn(async ({ where }: { where: { id: string; tenantId: string; profissionalResponsavelId?: string } }) =>
          pacientes.find((paciente) => paciente.id === where.id && paciente.tenantId === where.tenantId &&
            (!where.profissionalResponsavelId || paciente.profissionalResponsavelId === where.profissionalResponsavelId)) ?? null) }],
        [ProfissionalOrm, { findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1' })) }],
        [EnvioMaterialPacienteOrm, envioRepo]
      ]);
      const servico = new ServicoMateriais({ executar: jest.fn((_tenantId, fn) => fn({ getRepository: (entity: unknown) => repositorios.get(entity) })) } as never, {} as never);
      await expect(servico.enviarMaterialLote('tenant-1', usuario.usuarioId, { materialId: 'm1', pacienteIds: ['p1', 'p2'] }, usuario)).rejects.toBeInstanceOf(NotFoundException);
      expect(envioRepo.save).not.toHaveBeenCalled();
    }
  );
  it('envia material em lote somente depois de validar todos os pacientes do tenant', async () => {
    const salvos: Record<string, unknown>[] = [];
    const pacienteRepo = { findOne: jest.fn(async ({ where }: { where: { id: string; tenantId: string } }) =>
      where.id === 'p2' ? null : { id: where.id, tenantId: where.tenantId, statusCicloVida: 'ACTIVE' }) };
    const envioRepo = { create: jest.fn((dados) => dados), save: jest.fn(async (dados) => { salvos.push(...dados); return dados; }) };
    const repositorios = new Map<unknown, unknown>([
      [PacienteOrm, pacienteRepo],
      [MaterialEducativoOrm, { findOne: jest.fn(async () => ({ id: 'm1', tenantId: 'tenant-1', ativo: true })) }],
      [EnvioMaterialPacienteOrm, envioRepo]
    ]);
    const servico = new ServicoMateriais({ executar: jest.fn((_tenantId, fn) => fn({ getRepository: (entity: unknown) => repositorios.get(entity) })) } as never, {} as never);
    await expect(servico.enviarMaterialLote('tenant-1', usuarioColaborador.usuarioId, { materialId: 'm1', pacienteIds: ['p1', 'p2'] }, usuarioColaborador)).rejects.toBeInstanceOf(NotFoundException);
    expect(envioRepo.save).not.toHaveBeenCalled();
    pacienteRepo.findOne.mockImplementation(async ({ where }: { where: { id: string; tenantId: string } }) => ({ id: where.id, tenantId: where.tenantId, statusCicloVida: 'ACTIVE' }));
    await expect(servico.enviarMaterialLote('tenant-1', usuarioColaborador.usuarioId, { materialId: 'm1', pacienteIds: ['p1', 'p2'] }, usuarioColaborador)).resolves.toEqual({ total: 2 });
    expect(salvos.map((envio) => envio.pacienteId)).toEqual(['p1', 'p2']);
    expect(salvos.every((envio) => envio.proximoLembreteEm instanceof Date)).toBe(true);
    expect(salvos.every((envio) => (envio.proximoLembreteEm as Date).getTime() - (envio.enviadoEm as Date).getTime() === 72 * 60 * 60 * 1000)).toBe(true);
  });
  it('trava as fichas do lote em ordem de id e preserva a ordem do pedido nos envios', async () => {
    const travadas: string[] = [];
    const salvos: Array<{ pacienteId: string }> = [];
    const repositorios = new Map<unknown, unknown>([
      [PacienteOrm, { findOne: jest.fn(async ({ where }: { where: { id: string } }) => { travadas.push(where.id); return { id: where.id, statusCicloVida: 'ACTIVE' }; }) }],
      [MaterialEducativoOrm, { findOne: jest.fn(async () => ({ id: 'm1', tenantId: 'tenant-1', ativo: true })) }],
      [EnvioMaterialPacienteOrm, { create: jest.fn((dados) => dados), save: jest.fn(async (dados) => { salvos.push(...dados); return dados; }) }]
    ]);
    const servico = new ServicoMateriais({ executar: jest.fn((_tenantId, fn) => fn({ getRepository: (entity: unknown) => repositorios.get(entity) })) } as never, {} as never);
    await servico.enviarMaterialLote('tenant-1', usuarioColaborador.usuarioId, { materialId: 'm1', pacienteIds: ['c3', 'A1', 'b2'] }, usuarioColaborador);
    expect(travadas).toEqual(['A1', 'b2', 'c3']);
    expect(salvos.map((envio) => envio.pacienteId)).toEqual(['c3', 'A1', 'b2']);
  });
  it('deve criar material reutilizavel e enviar ao paciente no contexto do tenant', async () => {
    const materiaisSalvos: Record<string, unknown>[] = [];
    const enviosSalvos: Record<string, unknown>[] = [];
    const paciente = { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' };
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [
        MaterialEducativoOrm,
        {
          create: jest.fn((dados: Record<string, unknown>) => dados),
          save: jest.fn(async (dados: Record<string, unknown>) => {
            const salvo = { id: 'material-1', criadoEm: new Date('2026-07-22T18:00:00.000Z'), atualizadoEm: new Date('2026-07-22T18:00:00.000Z'), ...dados };
            materiaisSalvos.push(salvo);
            return salvo;
          }),
          find: jest.fn(async () => materiaisSalvos),
          findOne: jest.fn(async () => materiaisSalvos[0] ?? null)
        }
      ],
      [
        EnvioMaterialPacienteOrm,
        {
          create: jest.fn((dados: Record<string, unknown>) => dados),
          save: jest.fn(async (dados: Record<string, unknown>) => {
            const salvo = { id: 'envio-material-1', criadoEm: new Date('2026-07-22T19:00:00.000Z'), atualizadoEm: new Date('2026-07-22T19:00:00.000Z'), ...dados };
            enviosSalvos.push(salvo);
            return salvo;
          }),
          find: jest.fn(async () => enviosSalvos)
        }
      ]
    ]);
    const servico = new ServicoMateriais(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({ getRepository: jest.fn((entidade) => repositorios.get(entidade)) })
        )
      } as never,
      {
        criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never
    );

    const material = await servico.criarMaterial('tenant-1', 'usuario-profissional-1', {
      titulo: 'Guia de hidratacao',
      tipo: 'link',
      categoria: 'Habitos',
      url: 'https://example.com/hidratacao',
      resumo: 'Orientacao simples para rotina diaria.'
    });
    const envio = await servico.enviarMaterialParaPaciente(
      'tenant-1',
      'paciente-1',
      'usuario-profissional-1',
      {
        materialId: material.id,
        observacao: 'Ler antes do retorno.'
      },
      usuarioColaborador
    );
    const envios = await servico.listarMateriaisPaciente('tenant-1', 'paciente-1', usuarioColaborador);

    expect(material).toEqual(
      expect.objectContaining({
        tenantId: 'tenant-1',
        criadoPorUsuarioId: 'usuario-profissional-1',
        titulo: 'Guia de hidratacao',
        tipo: 'link',
        categoria: 'Habitos',
        url: 'https://example.com/hidratacao',
        ativo: true
      })
    );
    expect(envio).toEqual(
      expect.objectContaining({
        pacienteId: 'paciente-1',
        materialId: 'material-1',
        titulo: 'Guia de hidratacao',
        observacao: 'Ler antes do retorno.',
        status: 'enviado'
      })
    );
    expect(envios[0]).toEqual(expect.objectContaining({ titulo: 'Guia de hidratacao', observacao: 'Ler antes do retorno.' }));
    expect(enviosSalvos[0]).toEqual(expect.objectContaining({ observacaoCriptografada: Buffer.from('cripto:Ler antes do retorno.') }));
    expect(enviosSalvos[0].proximoLembreteEm).toBeInstanceOf(Date);
    expect((enviosSalvos[0].proximoLembreteEm as Date).getTime() - (enviosSalvos[0].enviadoEm as Date).getTime()).toBe(72 * 60 * 60 * 1000);
  });

  it('deve rejeitar envio de material inexistente', async () => {
    const servico = new ServicoMateriais(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => {
              if (entidade === PacienteOrm) return { findOne: jest.fn(async () => ({ id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' })) };
              if (entidade === MaterialEducativoOrm) return { findOne: jest.fn(async () => null) };
              return {};
            })
          })
        )
      } as never,
      { criptografar: jest.fn(), descriptografar: jest.fn() } as never
    );

    await expect(
      servico.enviarMaterialParaPaciente(
        'tenant-1',
        'paciente-1',
        'usuario-profissional-1',
        { materialId: 'material-inexistente' },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deve tratar paciente de outro profissional como nao encontrado ao enviar material como Professional', async () => {
    const usuarioProfissional: UsuarioAutenticado = {
      usuarioId: 'usuario-profissional-1',
      tenantId: 'tenant-1',
      papel: 'Professional',
      emailHash: 'hash-profissional',
      permissoes: []
    };
    const repositorioPacientes = {
      findOne: jest.fn(async (consulta: { where: Record<string, unknown> }) =>
        consulta.where.profissionalResponsavelId && consulta.where.profissionalResponsavelId !== 'profissional-outro-2'
          ? null
          : { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE', profissionalResponsavelId: 'profissional-outro-2' }
      )
    };
    const repositorioProfissionais = {
      findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }))
    };
    const servico = new ServicoMateriais(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade: { name: string }) => {
              if (entidade === PacienteOrm) return repositorioPacientes;
              if (entidade.name === 'ProfissionalOrm') return repositorioProfissionais;
              return {};
            })
          })
        )
      } as never,
      { criptografar: jest.fn(), descriptografar: jest.fn() } as never
    );

    await expect(
      servico.enviarMaterialParaPaciente(
        'tenant-1',
        'paciente-1',
        'usuario-profissional-1',
        { materialId: 'material-1' },
        usuarioProfissional
      )
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
