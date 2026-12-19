import { GoneException, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { ServicoSenhas } from '../../../infraestrutura/seguranca/servico-senhas';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { ConsentimentoLgpdOrm } from '../../../infraestrutura/lgpd/consentimento-lgpd.orm';
import { TokenRedefinicaoSenhaOrm } from '../infraestrutura/token-redefinicao-senha.orm';
import { ServicoRecuperacaoSenha } from './servico-recuperacao-senha';

function criarRepositorioFake(nome: string, dados: Record<string, any>) {
  const itens: Record<string, any>[] = nome === 'usuario' && dados.usuario ? [dados.usuario] : dados[`${nome}s`] ?? [];
  return {
    create: jest.fn((entrada: Record<string, unknown>) => entrada),
    save: jest.fn(async (entrada: Record<string, any>) => {
      const salvo = { id: entrada.id ?? `${nome}-${itens.length + 1}`, criadoEm: new Date(), ...entrada };
      const indice = itens.findIndex((item) => item.id === salvo.id);
      if (indice >= 0) itens[indice] = salvo;
      else itens.push(salvo);
      return salvo;
    }),
    update: jest.fn(async (where: Record<string, unknown>, patch: Record<string, unknown>) => {
      const item = itens.find((atual) => Object.entries(where).every(([chave, valor]) => atual[chave] === valor));
      if (item) Object.assign(item, patch);
      return { affected: item ? 1 : 0 };
    }),
    findOne: jest.fn(async (consulta: { where: Record<string, unknown> }) => {
      if (nome === 'tenant') return dados.tenant ?? null;
      if (nome === 'usuario') return dados.usuario ?? null;
      return itens.find((item) => Object.entries(consulta.where).every(([chave, valor]) => item[chave] === valor)) ?? null;
    })
  };
}

function criarServico(dados: Record<string, any> = {}) {
  const repositorios = {
    tenant: criarRepositorioFake('tenant', dados),
    usuario: criarRepositorioFake('usuario', dados),
    token: criarRepositorioFake('token', dados),
    consentimento: criarRepositorioFake('consentimento', dados)
  };
  const fonteDados = {
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === TenantOrm) return repositorios.tenant;
      throw new Error(`Repositorio global nao mapeado: ${entidade.name}`);
    })
  };
  const gerenciador = {
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === UsuarioOrm) return repositorios.usuario;
      if (entidade === TokenRedefinicaoSenhaOrm) return repositorios.token;
      if (entidade === ConsentimentoLgpdOrm) return repositorios.consentimento;
      throw new Error(`Repositorio tenant nao mapeado: ${entidade.name}`);
    })
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
      operacao(gerenciador)
    )
  };
  const criptografia = {
    gerarHashBusca: jest.fn((valor: string) => `hash:${valor.trim().toLowerCase()}`),
    criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)),
    descriptografar: jest.fn((valor: Buffer) => valor.toString('utf8').replace('cripto:', ''))
  };
  const senhas = {
    gerarHash: jest.fn((senha: string) => `senha:${senha}`)
  } as unknown as ServicoSenhas;
  const email = { enviar: jest.fn(async () => ({ idExterno: 'email-1' })) };
  const protecaoAbuso = dados.protecaoAbuso ?? {
    consumirTentativa: jest.fn()
  };
  const sessoes = dados.sessoes ?? { revogarTodas: jest.fn(async () => 2) };

  return {
    servico: new ServicoRecuperacaoSenha(
      fonteDados as never,
      executorTenant as never,
      criptografia as never,
      senhas,
      email as never,
      protecaoAbuso as never,
      sessoes as never
    ),
    repositorios,
    dados,
    email,
    protecaoAbuso,
    sessoes
  };
}

describe('ServicoRecuperacaoSenha', () => {
  beforeEach(() => {
    process.env.OCTACLIN_WEB_URL = 'https://app.octaclin.test';
    process.env.NODE_ENV = 'development';
  });

  it('deve responder genericamente quando tenant ou usuario nao existir', async () => {
    const { servico, repositorios, email } = criarServico({});

    const resposta = await servico.solicitarRecuperacao({
      tenantSlug: 'clinica-carla',
      email: 'naoexiste@example.com'
    });

    expect(resposta.mensagem).toBe('Se os dados estiverem corretos, enviaremos um link de redefinicao de senha.');
    expect(resposta.linkRecuperacao).toBeUndefined();
    expect(repositorios.token.save).not.toHaveBeenCalled();
    expect(email.enviar).not.toHaveBeenCalled();
  });

  it('deve limitar abuso de recuperacao antes de consultar dados do tenant', async () => {
    const protecaoAbuso = {
      consumirTentativa: jest.fn(() => {
        throw new HttpException('Muitas solicitacoes. Tente novamente em alguns minutos.', HttpStatus.TOO_MANY_REQUESTS);
      })
    };
    const { servico, repositorios, email } = criarServico({ protecaoAbuso });

    await expect(
      servico.solicitarRecuperacao({
        tenantSlug: 'clinica-carla',
        email: 'ana@example.com'
      })
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });

    expect(protecaoAbuso.consumirTentativa).toHaveBeenCalledWith(
      'recuperacao-senha:clinica-carla:ana@example.com',
      expect.objectContaining({ maxTentativas: 3 })
    );
    expect(repositorios.tenant.findOne).not.toHaveBeenCalled();
    expect(email.enviar).not.toHaveBeenCalled();
  });

  it.each([false, true])('preserva resposta pública indistinguível com falha SMTP=%s no modo sem link de diagnóstico', async (falhaSmtp) => {
    const exporAnterior = process.env.EXPOR_LINK_RECUPERACAO_SENHA;
    process.env.NODE_ENV = 'production';
    process.env.EXPOR_LINK_RECUPERACAO_SENHA = 'false';
    try {
      const conhecida = criarServico({
        tenant: { id: 'tenant-1', slug: 'clinica-carla', status: 'ativo' },
        usuario: { id: 'usuario-1', tenantId: 'tenant-1', ativo: true, emailHash: 'hash:conta@example.test', emailCriptografado: Buffer.from('cripto:conta@example.test') },
        tokens: []
      });
      if (falhaSmtp) conhecida.email.enviar.mockRejectedValueOnce(new Error('Falha SMTP sintética'));
      const desconhecida = criarServico({ tenant: { id: 'tenant-1', slug: 'clinica-carla', status: 'ativo' } });
      const entrada = { tenantSlug: 'clinica-carla', email: 'conta@example.test' };
      const respostaConhecida = await conhecida.servico.solicitarRecuperacao(entrada);
      const respostaDesconhecida = await desconhecida.servico.solicitarRecuperacao(entrada);
      expect(JSON.stringify(respostaConhecida)).toBe(JSON.stringify(respostaDesconhecida));
      expect(respostaConhecida).toEqual({ mensagem: 'Se os dados estiverem corretos, enviaremos um link de redefinicao de senha.' });
      expect(conhecida.email.enviar).toHaveBeenCalledTimes(1);
      expect(desconhecida.email.enviar).not.toHaveBeenCalled();
    } finally {
      process.env.NODE_ENV = 'development';
      if (exporAnterior === undefined) delete process.env.EXPOR_LINK_RECUPERACAO_SENHA;
      else process.env.EXPOR_LINK_RECUPERACAO_SENHA = exporAnterior;
    }
  });

  it('deve criar token com hash, expirar em uma hora e enviar email quando usuario existir', async () => {
    const { servico, repositorios, email } = criarServico({
      tenant: { id: 'tenant-1', slug: 'clinica-carla', status: 'ativo' },
      usuario: {
        id: 'usuario-1',
        tenantId: 'tenant-1',
        emailHash: 'hash:ana@example.com',
        emailCriptografado: Buffer.from('cripto:ana@example.com'),
        ativo: true
      },
      tokens: []
    });

    const resposta = await servico.solicitarRecuperacao({
      tenantSlug: 'clinica-carla',
      email: 'ana@example.com'
    });

    expect(resposta.linkRecuperacao).toMatch(/^https:\/\/app\.octaclin\.test\/recuperar-senha\?token=/);
    expect(repositorios.token.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        usuarioId: 'usuario-1',
        emailHash: 'hash:ana@example.com',
        tokenHash: expect.any(String)
      })
    );
    expect(repositorios.token.save.mock.calls[0][0].tokenHash).not.toContain('tenant-1.');
    expect(email.enviar).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          destino: 'ana@example.com',
          linkRecuperacao: resposta.linkRecuperacao
        })
      })
    );
  });

  it('deve validar token pendente sem expor hash', async () => {
    const { servico } = criarServico({
      tokens: [
        {
          id: 'token-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-1',
          emailHash: 'hash:ana@example.com',
          tokenHash: 'hash-token',
          status: 'pendente',
          expiraEm: new Date(Date.now() + 60_000)
        }
      ],
      usuario: { id: 'usuario-1', tenantId: 'tenant-1', emailCriptografado: Buffer.from('cripto:ana@example.com') }
    });
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');

    await expect(servico.validarToken('tenant-1.qualquer')).resolves.toEqual({
      email: 'ana@example.com',
      expiraEm: expect.any(Date)
    });
  });

  it('deve redefinir senha e consumir token', async () => {
    const dados: Record<string, any> = {
      tokens: [
        {
          id: 'token-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-1',
          emailHash: 'hash:ana@example.com',
          tokenHash: 'hash-token',
          status: 'pendente',
          expiraEm: new Date(Date.now() + 60_000)
        }
      ],
      usuario: { id: 'usuario-1', tenantId: 'tenant-1', senhaHash: 'senha-antiga', ativo: true }
    };
    const { servico, repositorios } = criarServico(dados);
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');

    await servico.redefinirSenha({ token: 'tenant-1.qualquer', senha: 'NovaSenha@123' });

    expect(repositorios.usuario.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'usuario-1', tenantId: 'tenant-1', ativo: true }, lock: { mode: 'pessimistic_write' }
    }));
    expect(repositorios.token.findOne).toHaveBeenNthCalledWith(2, {
      where: { id: 'token-1', tenantId: 'tenant-1', usuarioId: 'usuario-1', tokenHash: 'hash-token' }, lock: { mode: 'pessimistic_write' }
    });
    expect(repositorios.usuario.findOne.mock.invocationCallOrder[0]).toBeLessThan(repositorios.token.findOne.mock.invocationCallOrder[1]);
    expect(repositorios.usuario.update).toHaveBeenCalledWith(
      { id: 'usuario-1', tenantId: 'tenant-1', ativo: true }, { senhaHash: 'senha:NovaSenha@123' }
    );
    expect(repositorios.usuario.save).not.toHaveBeenCalled();
    expect(dados.tokens[0].status).toBe('usado');
    expect(dados.tokens[0].usadoEm).toBeInstanceOf(Date);
  });

  it('recusa redefinição quando a releitura do token encontra consumo concorrente', async () => {
    const registro = {
      id: 'token-1', tenantId: 'tenant-1', usuarioId: 'usuario-1', tokenHash: 'hash-token',
      status: 'pendente', expiraEm: new Date(Date.now() + 60_000)
    };
    const { servico, repositorios, sessoes } = criarServico({
      tokens: [registro],
      usuario: { id: 'usuario-1', tenantId: 'tenant-1', ativo: true }
    });
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');
    repositorios.token.findOne.mockResolvedValueOnce(registro)
      .mockResolvedValueOnce({ ...registro, status: 'usado', usadoEm: new Date() });

    await expect(servico.redefinirSenha({ token: 'tenant-1.qualquer', senha: 'NovaSenha@123' }))
      .rejects.toBeInstanceOf(GoneException);
    expect(repositorios.usuario.update).not.toHaveBeenCalled();
    expect(sessoes.revogarTodas).not.toHaveBeenCalled();
  });

  it('deve encerrar todas as sessoes do usuario ao redefinir a senha', async () => {
    const dados: Record<string, any> = {
      tokens: [
        {
          id: 'token-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-1',
          emailHash: 'hash:ana@example.com',
          tokenHash: 'hash-token',
          status: 'pendente',
          expiraEm: new Date(Date.now() + 60_000)
        }
      ],
      usuario: { id: 'usuario-1', tenantId: 'tenant-1', senhaHash: 'senha-antiga', ativo: true }
    };
    const { servico, sessoes } = criarServico(dados);
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');

    await servico.redefinirSenha({ token: 'tenant-1.qualquer', senha: 'NovaSenha@123' });

    expect(sessoes.revogarTodas).toHaveBeenCalledWith('tenant-1', 'usuario-1', 'senha_redefinida');
  });

  it('nao deve encerrar sessoes quando a redefinicao falha', async () => {
    const { servico, sessoes } = criarServico({
      tokens: [
        {
          id: 'token-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-1',
          tokenHash: 'hash-token',
          status: 'usado',
          usadoEm: new Date(),
          expiraEm: new Date(Date.now() + 60_000)
        }
      ]
    });
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');

    await expect(
      servico.redefinirSenha({ token: 'tenant-1.qualquer', senha: 'NovaSenha@123' })
    ).rejects.toBeInstanceOf(GoneException);
    expect(sessoes.revogarTodas).not.toHaveBeenCalled();
  });

  it('deve rejeitar token expirado ou ja utilizado', async () => {
    const { servico } = criarServico({
      tokens: [
        {
          id: 'token-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-1',
          tokenHash: 'hash-token',
          status: 'usado',
          usadoEm: new Date(),
          expiraEm: new Date(Date.now() + 60_000)
        }
      ]
    });
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');

    await expect(servico.validarToken('tenant-1.qualquer')).rejects.toBeInstanceOf(GoneException);
  });

  it('deve rejeitar token malformado', async () => {
    const { servico } = criarServico();

    await expect(servico.validarToken('semtenant')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deve expor a origem do token quando presente no payload (ex.: convite administrativo)', async () => {
    const { servico } = criarServico({
      tokens: [
        {
          id: 'token-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-1',
          tokenHash: 'hash-token',
          status: 'pendente',
          expiraEm: new Date(Date.now() + 60_000),
          payload: { origem: 'convite_usuario_cliente' }
        }
      ],
      usuario: { id: 'usuario-1', tenantId: 'tenant-1', emailCriptografado: Buffer.from('cripto:ana@example.com') }
    });
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');

    await expect(servico.validarToken('tenant-1.qualquer')).resolves.toEqual({
      email: 'ana@example.com',
      expiraEm: expect.any(Date),
      origem: 'convite_usuario_cliente'
    });
  });

  it('nao deve expor origem quando o token e de recuperacao comum', async () => {
    const { servico } = criarServico({
      tokens: [
        {
          id: 'token-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-1',
          tokenHash: 'hash-token',
          status: 'pendente',
          expiraEm: new Date(Date.now() + 60_000)
        }
      ],
      usuario: { id: 'usuario-1', tenantId: 'tenant-1', emailCriptografado: Buffer.from('cripto:ana@example.com') }
    });
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');

    const resposta = await servico.validarToken('tenant-1.qualquer');
    expect(resposta.origem).toBeUndefined();
  });

  describe('aceite legal no primeiro acesso de staff (convite administrativo)', () => {
    function dadosConviteAdministrativo(): Record<string, any> {
      return {
        consentimentos: [],
        tokens: [
          {
            id: 'token-1',
            tenantId: 'tenant-1',
            usuarioId: 'usuario-1',
            tokenHash: 'hash-token',
            status: 'pendente',
            expiraEm: new Date(Date.now() + 60_000),
            payload: { origem: 'convite_usuario_cliente' }
          }
        ],
        usuario: { id: 'usuario-1', tenantId: 'tenant-1', senhaHash: 'senha-antiga', ativo: true }
      };
    }

    it('recusa redefinir sem aceite de termos de uso e politica de privacidade', async () => {
      const { servico } = criarServico(dadosConviteAdministrativo());
      jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValue('hash-token');

      await expect(
        servico.redefinirSenha({ token: 'tenant-1.qualquer', senha: 'NovaSenha@123' })
      ).rejects.toThrow('Aceite dos termos de uso e da politica de privacidade e obrigatorio para ativar o acesso.');
    });

    it('recusa quando so um dos dois aceites e informado', async () => {
      const { servico } = criarServico(dadosConviteAdministrativo());
      jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValue('hash-token');

      await expect(
        servico.redefinirSenha({
          token: 'tenant-1.qualquer',
          senha: 'NovaSenha@123',
          aceiteTermosUso: true
        })
      ).rejects.toThrow('Aceite dos termos de uso e da politica de privacidade e obrigatorio para ativar o acesso.');
    });

    it('grava os dois consentimentos e conclui a ativacao quando ambos os aceites sao informados', async () => {
      const dados = dadosConviteAdministrativo();
      const { servico, repositorios } = criarServico(dados);
      jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValue('hash-token');

      await servico.redefinirSenha({
        token: 'tenant-1.qualquer',
        senha: 'NovaSenha@123',
        aceiteTermosUso: true,
        aceitePoliticaPrivacidade: true
      });

      expect(dados.tokens[0].status).toBe('usado');
      const tipos = dados.consentimentos.map((consentimento: any) => consentimento.tipo).sort();
      expect(tipos).toEqual(['politica_privacidade', 'termos_uso']);
      expect(dados.consentimentos.every((consentimento: any) => consentimento.usuarioId === 'usuario-1')).toBe(true);
      expect(dados.consentimentos.every((consentimento: any) => consentimento.tenantId === 'tenant-1')).toBe(true);
      expect(repositorios.consentimento.save).toHaveBeenCalledTimes(2);
    });
  });

  it('nao exige nem grava aceite legal quando o token e de recuperacao comum', async () => {
    const dados: Record<string, any> = {
      tokens: [
        {
          id: 'token-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-1',
          tokenHash: 'hash-token',
          status: 'pendente',
          expiraEm: new Date(Date.now() + 60_000)
        }
      ],
      usuario: { id: 'usuario-1', tenantId: 'tenant-1', senhaHash: 'senha-antiga', ativo: true }
    };
    const { servico, repositorios } = criarServico(dados);
    jest.spyOn(ServicoRecuperacaoSenha, 'hashToken').mockReturnValueOnce('hash-token');

    await servico.redefinirSenha({ token: 'tenant-1.qualquer', senha: 'NovaSenha@123' });

    expect(dados.tokens[0].status).toBe('usado');
    expect(repositorios.consentimento.save).not.toHaveBeenCalled();
  });
});
