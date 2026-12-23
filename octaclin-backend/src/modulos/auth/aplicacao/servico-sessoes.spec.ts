import { NotFoundException } from '@nestjs/common';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { SessaoUsuarioOrm } from '../infraestrutura/sessao-usuario.orm';
import { RefreshTokenOrm } from '../infraestrutura/refresh-token.orm';
import { ServicoSessoes } from './servico-sessoes';

const TENANT = '22222222-2222-4222-8222-222222222222';
const USUARIO = '11111111-1111-4111-8111-111111111111';

function criarAmbiente(sessoes: Partial<SessaoUsuarioOrm>[] = []) {
  const linhas = sessoes.map((sessao) => ({ ...sessao })) as SessaoUsuarioOrm[];
  const executarExclusao = jest.fn(async () => ({ affected: 2 }));
  const construtorExclusao = {
    delete: jest.fn(),
    from: jest.fn(),
    where: jest.fn(),
    andWhere: jest.fn(),
    execute: executarExclusao
  };
  for (const metodo of ['delete', 'from', 'where', 'andWhere'] as const) {
    construtorExclusao[metodo].mockReturnValue(construtorExclusao);
  }
  const repositorioSessoes = {
    find: jest.fn(async () => linhas),
    findAndCount: jest.fn(async ({ skip = 0, take = 5 }: { skip?: number; take?: number }) => [
      linhas.slice(skip, skip + take),
      linhas.length
    ]),
    findOne: jest.fn(async ({ where }: { where: { id?: string } }) =>
      linhas.find((linha) => linha.id === where.id) ?? null
    ),
    update: jest.fn(async () => ({ affected: 1 })),
    save: jest.fn(async (entrada: unknown) => entrada),
    create: jest.fn((entrada: unknown) => entrada),
    createQueryBuilder: jest.fn(() => construtorExclusao)
  };
  const repositorioTokens = { update: jest.fn(async () => ({ affected: 2 })) };
  const repositorioUsuarios = { findOne: jest.fn(async () => ({ id: USUARIO })) };
  const gerenciador = {
    getRepository: jest.fn((entidade: unknown) => {
      if (entidade === UsuarioOrm) return repositorioUsuarios;
      if (entidade === SessaoUsuarioOrm) return repositorioSessoes;
      return repositorioTokens;
    })
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao(gerenciador))
  };
  const auditoria = { registrar: jest.fn(async (_entrada: Record<string, unknown>) => undefined) };

  return {
    servico: new ServicoSessoes(executorTenant as never, auditoria as never),
    repositorioSessoes,
    repositorioTokens,
    repositorioUsuarios,
    construtorExclusao,
    auditoria
  };
}

function sessao(id: string, extra: Partial<SessaoUsuarioOrm> = {}): Partial<SessaoUsuarioOrm> {
  return {
    id,
    tenantId: TENANT,
    usuarioId: USUARIO,
    criadoEm: new Date('2026-08-01T10:00:00.000Z'),
    ultimaAtividadeEm: new Date('2026-08-01T11:00:00.000Z'),
    expiraEm: new Date('2126-08-01T10:00:00.000Z'),
    revogadoEm: null,
    motivoRevogacao: null,
    ...extra
  };
}

describe('ServicoSessoes', () => {
  const ID_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const ID_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  describe('referencia publica', () => {
    it('nao devolve o identificador da sessao nem prefixo dele', () => {
      const { servico } = criarAmbiente();
      const referencia = servico.referenciaPublica(ID_A);

      expect(referencia).not.toContain(ID_A);
      expect(ID_A).not.toContain(referencia);
      expect(referencia).toMatch(/^[0-9a-f]{32}$/);
    });

    it('e estavel para a mesma sessao e distinta entre sessoes', () => {
      const { servico } = criarAmbiente();

      expect(servico.referenciaPublica(ID_A)).toBe(servico.referenciaPublica(ID_A));
      expect(servico.referenciaPublica(ID_A)).not.toBe(servico.referenciaPublica(ID_B));
    });
  });

  describe('listagem', () => {
    it('devolve somente metadados minimos e marca a sessao atual', async () => {
      const { servico } = criarAmbiente([sessao(ID_A), sessao(ID_B)]);

      const lista = await servico.listar(TENANT, USUARIO, ID_B, 1);

      expect(lista.itens).toHaveLength(2);
      expect(Object.keys(lista.itens[0]).sort()).toEqual(
        ['atual', 'criadaEm', 'estado', 'expiraEm', 'referencia', 'ultimaAtividadeEm'].sort()
      );
      expect(lista.itens.find((item) => item.atual)?.referencia).toBe(servico.referenciaPublica(ID_B));
      expect(lista).toMatchObject({ pagina: 1, limite: 5, total: 2, totalPaginas: 1 });
    });

    it('nao expoe token, hash, family id, usuario nem tenant', async () => {
      const { servico } = criarAmbiente([sessao(ID_A)]);

      const serializado = JSON.stringify(await servico.listar(TENANT, USUARIO, ID_A));

      expect(serializado).not.toContain(ID_A);
      expect(serializado).not.toContain(TENANT);
      expect(serializado).not.toContain(USUARIO);
      expect(serializado).not.toMatch(/hash|token|familia/i);
    });

    it('classifica revogada e expirada', async () => {
      const { servico } = criarAmbiente([
        sessao(ID_A, { revogadoEm: new Date('2026-08-02T10:00:00.000Z'), motivoRevogacao: 'logout' }),
        sessao(ID_B, { expiraEm: new Date('2020-01-01T00:00:00.000Z') })
      ]);

      const lista = await servico.listar(TENANT, USUARIO, 'outra', 1);

      expect(lista.itens.map((item) => item.estado).sort()).toEqual(['expirada', 'revogada']);
    });

    it('restringe a consulta ao tenant e ao usuario da credencial', async () => {
      const { servico, repositorioSessoes } = criarAmbiente([sessao(ID_A)]);

      await servico.listar(TENANT, USUARIO, ID_A);

      expect(repositorioSessoes.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ tenantId: TENANT, usuarioId: USUARIO }) })
      );
    });

    it('pagina no banco em blocos fixos de cinco acessos', async () => {
      const { servico, repositorioSessoes } = criarAmbiente(Array.from({ length: 8 }, (_, indice) =>
        sessao(`${String(indice).padStart(8, '0')}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`)
      ));

      const pagina = await servico.listar(TENANT, USUARIO, ID_A, 2);

      expect(repositorioSessoes.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 5, take: 5 })
      );
      expect(pagina).toMatchObject({ pagina: 2, limite: 5, total: 8, totalPaginas: 2 });
      expect(pagina.itens).toHaveLength(3);
    });
  });

  describe('encerramento', () => {
    it('trava a conta independentemente do estado antes de revogar sessão e refresh', async () => {
      const { servico, repositorioUsuarios, repositorioSessoes, repositorioTokens } = criarAmbiente([sessao(ID_A)]);
      await servico.revogar(TENANT, USUARIO, ID_A, 'logout');
      expect(repositorioUsuarios.findOne).toHaveBeenCalledWith({
        where: { tenantId: TENANT, id: USUARIO }, select: { id: true }, lock: { mode: 'pessimistic_read' }
      });
      expect(repositorioUsuarios.findOne.mock.invocationCallOrder[0]).toBeLessThan(repositorioSessoes.update.mock.invocationCallOrder[0]);
      expect(repositorioSessoes.update.mock.invocationCallOrder[0]).toBeLessThan(repositorioTokens.update.mock.invocationCallOrder[0]);
    });

    it('encerra a sessao propria localizada pela referencia', async () => {
      const { servico, repositorioSessoes, repositorioTokens } = criarAmbiente([sessao(ID_A), sessao(ID_B)]);

      await servico.encerrarPorReferencia(TENANT, USUARIO, servico.referenciaPublica(ID_B));

      expect(repositorioSessoes.update).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: TENANT, usuarioId: USUARIO, id: ID_B }),
        expect.objectContaining({ motivoRevogacao: 'encerrada_pelo_usuario' })
      );
      expect(repositorioTokens.update).toHaveBeenCalled();
    });

    it('recusa referencia que nao pertence ao usuario', async () => {
      const { servico, repositorioSessoes } = criarAmbiente([sessao(ID_A)]);

      await expect(
        servico.encerrarPorReferencia(TENANT, USUARIO, servico.referenciaPublica(ID_B))
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repositorioSessoes.update).not.toHaveBeenCalled();
    });

    it('encerra as demais sessoes preservando a atual', async () => {
      const { servico, repositorioSessoes } = criarAmbiente([sessao(ID_A), sessao(ID_B)]);

      const encerradas = await servico.encerrarOutras(TENANT, USUARIO, ID_A);

      expect(encerradas).toBe(1);
      expect(repositorioSessoes.update).toHaveBeenCalledTimes(1);
      expect(repositorioSessoes.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: ID_B }),
        expect.objectContaining({ motivoRevogacao: 'encerrada_outras' })
      );
    });
  });

  describe('limpeza do historico visivel', () => {
    it('remove somente sessoes revogadas ou expiradas do proprio tenant e registra auditoria', async () => {
      const { servico, construtorExclusao, auditoria } = criarAmbiente();

      const removidos = await servico.limparHistorico(TENANT, USUARIO);

      expect(removidos).toBe(2);
      expect(construtorExclusao.where).toHaveBeenCalledWith('tenant_id = :tenantId', { tenantId: TENANT });
      expect(construtorExclusao.andWhere).toHaveBeenCalledWith('usuario_id = :usuarioId', { usuarioId: USUARIO });
      expect(construtorExclusao.andWhere).toHaveBeenCalledWith(
        '(revogado_em is not null OR expira_em <= :agora)',
        expect.objectContaining({ agora: expect.any(Date) })
      );
      expect(auditoria.registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT,
          usuarioId: USUARIO,
          acao: 'auth.sessao.historico_limpo',
          metadados: { removidos: 2 }
        })
      );
    });
  });

  describe('auditoria de reuso', () => {
    it('registra a deteccao sem token, hash ou referencia derivada', async () => {
      const { servico, auditoria } = criarAmbiente([sessao(ID_A)]);

      await servico.revogarPorReuso(TENANT, USUARIO, ID_A);

      const registro = auditoria.registrar.mock.calls[0][0];
      expect(registro.acao).toBe('auth.sessao.reuso_detectado');
      expect(JSON.stringify(registro)).not.toMatch(/hash|refreshToken|tokenHash/i);
    });
  });
});
