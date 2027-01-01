import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { AddressInfo, connect, createServer, Socket } from 'node:net';
import { unzipSync } from 'fflate';
import { DataSource, DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ServicoAuditoria } from '../../../../infraestrutura/auditoria/servico-auditoria';
import { ExecutorTenant } from '../../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { ServicoConcessoesPermissao } from '../../../auth/aplicacao/servico-concessoes-permissao';
import type { UsuarioAutenticado } from '../../../auth/dominio/usuario-autenticado';
import { ServicoLembretesAgenda } from '../../../automacoes/aplicacao/servico-lembretes-agenda';
import { aplicarConteudoMensagem } from '../../../comunicacoes/aplicacao/cripto-conteudo-mensagem';
import { construirAnaliseFactual } from '../../../planos-alimentares/aplicacao/construtor-analise-factual';
import { criarSnapshotMicronutrientes } from '../../../planos-alimentares/dominio/micronutrientes';
import { cifrarCampo } from '../../../planos-alimentares/infraestrutura/codec-conteudo-restricao';
import { SECOES, TABELAS_FORA } from './catalogo';
import * as leitura from './coletar-ficha';
import { coletarFicha, ILEGIVEL } from './coletar-ficha';
import * as montagem from './montar-pdf';
import { ServicoExportacaoFicha } from './servico-exportacao-ficha';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;

const conteudoRestricao = { schemaVersao: 1, natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Camarão', observacao: 'Observação sintética' };

interface Clinica { tenantId: string; usuarioId: string; profissionalId: string }

suite('CV-03 decisão 3: exportação completa da ficha em PostgreSQL descartável', () => {
  const envAntes = { ...process.env };
  const cripto = new CriptografiaDadosSensiveis();
  const cifra = (v: unknown) => cripto.criptografar(typeof v === 'string' ? v : JSON.stringify(v));
  const foto = Buffer.from('foto-sintetica');
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, servico: ServicoExportacaoFicha;
  let a: Clinica, b: Clinica, opcoesRuntime: DataSourceOptions;

  /** Só o que o teste precisa: as chaves estrangeiras que não importam aqui ficam de fora. */
  async function inserir(tabela: string, linha: Record<string, unknown>): Promise<string> {
    const completa: Record<string, unknown> = { id: randomUUID(), ...linha };
    const colunas = Object.keys(completa);
    await owner.transaction(async (m) => {
      await m.query('set local session_replication_role = replica');
      await m.query(`insert into ${tabela}(${colunas.join(',')}) values(${colunas.map((_, i) => `$${i + 1}`).join(',')})`, Object.values(completa));
    });
    return completa.id as string;
  }

  beforeAll(async () => {
    for (const nome of ['DATABASE_URL', 'BANCO_HOST', 'BANCO_PORTA', 'BANCO_USUARIO', 'BANCO_SENHA', 'BANCO_NOME', 'BANCO_SSL', 'BANCO_EXECUTAR_MIGRACOES']) delete process.env[nome];
    container = await new GenericContainer('timescale/timescaledb-ha:pg15')
      .withEnvironment({ POSTGRES_USER: 'octaclin', POSTGRES_PASSWORD: 'octaclin_testcontainers', POSTGRES_DB: 'exportacao_ficha_sintetica' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2)).start();
    const opcoes = {
      ...criarOpcoesTypeOrm(), type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432),
      username: 'octaclin', password: 'octaclin_testcontainers', database: 'exportacao_ficha_sintetica', ssl: false,
      synchronize: false, logging: false, migrationsRun: false
    } as DataSourceOptions;
    owner = await new DataSource(opcoes).initialize();
    await owner.runMigrations();
    await owner.query(`create role exportacao_ficha_runtime with login password 'exportacao_ficha_sintetica' nosuperuser nocreatedb nocreaterole nobypassrls;
      grant usage on schema public to exportacao_ficha_runtime; grant select,insert,update,delete on all tables in schema public to exportacao_ficha_runtime;`);
    opcoesRuntime = { ...opcoes, username: 'exportacao_ficha_runtime', password: 'exportacao_ficha_sintetica' } as DataSourceOptions;
    runtime = await new DataSource(opcoesRuntime).initialize();
    const executor = new ExecutorTenant(runtime);
    const armazenamento = { lerObjeto: jest.fn(async (_bucket: string, chave: string) => { if (chave.startsWith('sumiu')) throw new Error('sumiu'); return foto; }) };
    servico = new ServicoExportacaoFicha(executor, cripto, armazenamento as never, new ServicoAuditoria(executor), new ServicoConcessoesPermissao(executor));
    a = await criarClinica('A');
    await autorizarRestricoes(a);
    b = await criarClinica('B');
  }, 180_000);

  afterAll(async () => {
    try { await runtime?.destroy(); } finally {
      try { await owner?.destroy(); } finally { await container?.stop(); process.env = envAntes; }
    }
  });

  async function criarClinica(nome: string): Promise<Clinica> {
    const tenantId = await inserir('tenants', { nome: `Clínica sintética ${nome}`, slug: randomUUID() });
    return { tenantId, ...(await criarProfissional(tenantId, nome)) };
  }
  async function criarProfissional(tenantId: string, nome: string) {
    const usuarioId = await inserir('usuarios', { tenant_id: tenantId, email_hash: randomUUID(), email_criptografado: cifra('e'), senha_hash: 'sintetica', role: 'Professional' });
    return { usuarioId, profissionalId: await inserir('profissionais', { tenant_id: tenantId, usuario_id: usuarioId, nome_criptografado: cifra(`Nutri ${nome}`), registro_profissional: 'CRN-0' }) };
  }
  const autorizarRestricoes = (c: Clinica) => inserir('concessoes_permissao_usuario', {
    tenant_id: c.tenantId, usuario_id: c.usuarioId, permissao: 'restricoes.confirmar', concedida_por: randomUUID(), motivo: 'habilitacao_administrativa'
  });
  const ficha = (c: Clinica, extra: Record<string, unknown> = {}) => inserir('pacientes', {
    tenant_id: c.tenantId, profissional_responsavel_id: c.profissionalId, nome_criptografado: cifra('Paciente Sintético'), status_ciclo_vida: 'ACTIVE', ...extra
  });
  const como = (c: Clinica, papel: 'Professional' | 'SuperAdmin' = 'Professional', usuarioId = c.usuarioId) =>
    ({ usuarioId, tenantId: c.tenantId, papel, emailHash: 'h', permissoes: [] }) as UsuarioAutenticado;
  async function exportar(usuario: UsuarioAutenticado, pacienteId: string) {
    const partes: Uint8Array[] = [];
    for await (const parte of await servico.exportar(usuario, pacienteId, {})) partes.push(parte);
    const arquivos = unzipSync(Buffer.concat(partes));
    return { arquivos, dados: JSON.parse(Buffer.from(arquivos['dados.json']).toString('utf8')) };
  }

  it('leva o que a ficha tem, já legível, com o nome de quem registrou', async () => {
    const c = { tenant_id: a.tenantId };
    const p = await ficha(a, { contato_criptografado: cifra({ email: 'sintetico@exemplo.invalid' }), data_nascimento: '1990-05-01' });
    const doPaciente = { ...c, paciente_id: p };
    await inserir('evolucoes_clinicas', { ...doPaciente, autor_usuario_id: a.usuarioId, titulo_criptografado: cifra('Retorno'), conteudo_criptografado: cifra('Relata melhora ≥ 50%') });
    await inserir('avaliacoes_antropometricas', {
      ...doPaciente, autor_usuario_id: a.usuarioId, avaliada_em: new Date('2026-02-01T13:00:00Z'), protocolo: 'nenhum', idade_anos: 35, sexo: 'feminino', formula_aplicada: 'imc',
      medidas_criptografadas: cifra({ pesoKg: 70.5, _fingerprint: 'controle-interno' }), resultado_criptografado: cifra({ imc: 24.4 })
    });
    const coleta = await inserir('coletas_exames_laboratoriais', { ...doPaciente, autor_usuario_id: a.usuarioId, coletada_em: '2026-01-10', laboratorio_criptografado: cifra('Lab sintético') });
    await inserir('marcadores_exames_laboratoriais', { ...c, coleta_id: coleta, resultado_criptografado: cifra({ marcador: 'Glicose', valor: 92, unidade: 'mg/dL' }) });
    const restricao = randomUUID();
    await inserir('restricoes_pacientes', {
      ...doPaciente, id: restricao, origem: 'profissional', estado: 'ativa', confirmacao: 'pendente', autor_usuario_id: a.usuarioId, revisao: 1, chave_criacao: randomUUID(),
      conteudo_criptografado: cifrarCampo(cripto, 'restricoes_pacientes.conteudo_criptografado', conteudoRestricao, { tenantId: a.tenantId, pacienteId: p, registroId: restricao, revisao: 1 })
    });
    await inserir('agenda_consultas', { ...doPaciente, profissional_id: a.profissionalId, titulo: 'Consulta', inicio_em: new Date('2026-01-10T13:00:00Z'), fim_em: new Date('2026-01-10T14:00:00Z'), valor_centavos: 18000 });
    const midia = { ...doPaciente, bucket: 'balde-interno', tipo: 'imagem', categoria: 'foto', mime_type: 'image/jpeg', tamanho_bytes: foto.length, status: 'confirmado' };
    await inserir('arquivos_midia', { ...midia, chave_objeto: `ok/${randomUUID()}`, hash_conteudo: createHash('sha256').update(foto).digest('hex') });
    await inserir('arquivos_midia', { ...midia, chave_objeto: `sumiu/${randomUUID()}` });
    await inserir('arquivos_midia', { ...midia, chave_objeto: `ok/${randomUUID()}`, status: 'pendente' });
    await inserir('arquivos_midia', { ...midia, chave_objeto: `ok/${randomUUID()}`, metadados: JSON.stringify({ vinculoClinico: { tipo: 'evolucao_fotografica' } }) });

    const { arquivos, dados } = await exportar(como(a), p);
    expect(dados.clinica).toBe('Clínica sintética A');
    expect(dados.secoes.cadastro[0]).toMatchObject({ nome: 'Paciente Sintético', contato: { email: 'sintetico@exemplo.invalid' }, data_nascimento: '1990-05-01', profissional_responsavel: 'Nutri A (CRN-0)', criado_em: expect.stringMatching(/^\d{4}-/) });
    expect(dados.secoes.evolucoes).toEqual([expect.objectContaining({ titulo: 'Retorno', conteudo: 'Relata melhora ≥ 50%', autor: 'Nutri A (CRN-0)' })]);
    expect(dados.secoes.avaliacoes[0]).toMatchObject({ avaliada_em: '2026-02-01', medidas: { pesoKg: 70.5 }, resultado: { imc: 24.4 } });
    expect(dados.secoes.exames[0].coletada_em).toBe('2026-01-10');
    expect(dados.secoes.exames[0].resultados).toEqual([expect.objectContaining({ resultado: { marcador: 'Glicose', valor: 92, unidade: 'mg/dL' } })]);
    expect(dados.secoes.restricoes[0].conteudo).toEqual({ natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Camarão', observacao: 'Observação sintética' });
    expect(dados.secoes.consultas[0]).toMatchObject({ inicio_em: '2026-01-10T13:00:00.000Z', valor_centavos: 18000 });
    expect(Object.keys(arquivos).filter((n) => n.startsWith('anexos/'))).toHaveLength(1);
    expect(dados.pendencias).toEqual([expect.stringMatching(/^1 foto\(s\) fora do prazo/), expect.stringMatching(/^O anexo 2 .*não pôde ser lido/)]);
    const cru = JSON.stringify(dados);
    for (const segredo of ['balde-interno', 'sumiu/', 'controle-interno', '_fingerprint', a.usuarioId]) expect(cru).not.toContain(segredo);
    const trilha = await owner.query('select acao, metadados from user_action_logs where recurso_id=$1 order by criado_em', [p]);
    expect(trilha.map((t: { acao: string }) => t.acao)).toEqual(['pacientes.exportacao_ficha.iniciar', 'pacientes.exportacao_ficha.concluir']);
    expect(trilha[1].metadados).toMatchObject({ completo: true, totalAnexos: 1, totalAnexosFaltantes: 1, totalPendencias: 2 });
  });

  it('texto livre que parece JSON sai igual ao que foi escrito (R4-759-02)', async () => {
    const p = await ficha(a, { contato_criptografado: cifra('["ramal", 12]') });
    const doPaciente = { tenant_id: a.tenantId, paciente_id: p };
    const textos = ['{ "_dor": 7, "schemaVersao": 2,  "relato": "piora" }', '{"escopo":"joelho","dados":"visível"}', '"entre aspas"', '[{"_nota":1}]'];
    for (const [i, texto] of textos.entries()) {
      await inserir('evolucoes_clinicas', { ...doPaciente, autor_usuario_id: a.usuarioId, criado_em: new Date(Date.UTC(2026, 0, i + 1)), conteudo_criptografado: cifra(texto) });
    }
    // Estrutura gravada pelo sistema com valores de quem preencheu: só os controles do sistema saem.
    await inserir('logs_diario_rapido', { ...doPaciente, tipo: 'humor', registrado_em: new Date(), valor_criptografado: cifra({ _campo: 'do paciente', observacoes: '{"_x":1}' }) });
    await inserir('posts_comunidade', { ...doPaciente, circulo_id: randomUUID(), autor_usuario_id: a.usuarioId, conteudo: '', conteudo_criptografado: cifra({ escopo: 'interno', dados: '{"escopo":"meu","dados":"texto"}' }) });
    const { dados } = await exportar(como(a), p);
    expect(dados.secoes.evolucoes.map((e: { conteudo: string }) => e.conteudo)).toEqual(textos);
    expect(dados.secoes.cadastro[0].contato).toBe('["ramal", 12]');
    expect(dados.secoes.diario[0].valor).toEqual({ _campo: 'do paciente', observacoes: '{"_x":1}' });
    expect(dados.secoes.publicacoes[0].conteudo).toBe('{"escopo":"meu","dados":"texto"}');
  });

  it('gestação sai sem a impressão digital do pedido, no PDF e nos dados (R4-759-01)', async () => {
    const p = await ficha(a);
    await inserir('gestacoes_pacientes', { tenant_id: a.tenantId, paciente_id: p, status: 'ativa', autor_usuario_id: a.usuarioId, chave_criacao: randomUUID(), criacao_criptografada: cifra({ fingerprint: 'impressao-interna' }) });
    const pdf = jest.spyOn(montagem, 'montarPdf');
    const { dados } = await exportar(como(a), p);
    expect(dados.secoes.gestacoes).toHaveLength(1);
    for (const saida of [dados, pdf.mock.lastCall?.[0]]) expect(JSON.stringify(saida)).not.toMatch(/impressao-interna|fingerprint/);
  });

  it.each([['futura', 'agendada', '2999-01-10'], ['concluída', 'concluida', '2026-01-10'], ['cancelada', 'cancelada', '2026-01-10']])(
    'consulta %s sai sem o link da sala (R4-759-04)', async (_nome, status, dia) => {
      const p = await ficha(a);
      await inserir('agenda_consultas', {
        tenant_id: a.tenantId, paciente_id: p, profissional_id: a.profissionalId, titulo: 'Retorno', status, modalidade: 'online',
        link_teleconsulta: 'https://sala.exemplo.invalid/entrada', inicio_em: new Date(`${dia}T13:00:00Z`), fim_em: new Date(`${dia}T14:00:00Z`)
      });
      const { dados } = await exportar(como(a), p);
      expect(dados.secoes.consultas).toEqual([expect.objectContaining({ status, modalidade: 'online', inicio_em: `${dia}T13:00:00.000Z` })]);
      expect(JSON.stringify(dados)).not.toContain('sala.exemplo');
    });

  describe('mensagens', () => {
    const SALA = 'https://sala.exemplo.invalid/entrada segura?chave=1';
    const mensagem = async (p: string, payload: Record<string, unknown>) => {
      const linha = {} as { payload: Record<string, unknown>; conteudoCriptografado?: Buffer };
      aplicarConteudoMensagem(linha as never, payload, cripto);
      return inserir('mensagens_notificacao', {
        tenant_id: a.tenantId, paciente_id: p, status: 'enviado', categoria: 'administrativo', payload: JSON.stringify(linha.payload), conteudo_criptografado: linha.conteudoCriptografado
      });
    };
    /** O PDF recebe as mesmas seções que vão para `dados.json`. */
    const saidas = async (p: string) => {
      const pdf = jest.spyOn(montagem, 'montarPdf');
      const { dados } = await exportar(como(a), p);
      const doPdf = pdf.mock.lastCall?.[0] as leitura.FichaColetada;
      pdf.mockRestore();
      expect(JSON.parse(JSON.stringify(doPdf.secoes.mensagens))).toEqual(dados.secoes.mensagens);
      return dados.secoes.mensagens as Array<{ conteudo?: Record<string, unknown> }>;
    };
    const lembrete = (tipo: 'email' | 'whatsapp', consulta: Record<string, unknown>) =>
      (ServicoLembretesAgenda.prototype as unknown as { montarPayload(...args: unknown[]): Record<string, unknown> }).montarPayload.call(
        Object.create(ServicoLembretesAgenda.prototype), tipo, { conteudo: { parametros: ['nomePaciente', 'linkTeleconsulta', 'textoMensagem'] } }, consulta, 'destino-sintetico');
    const consulta = {
      id: randomUUID(), titulo: 'Retorno', inicioEm: new Date('2026-01-10T13:00:00Z'), fimEm: new Date('2026-01-10T14:00:00Z'), timezone: 'America/Sao_Paulo',
      modalidade: 'online', linkTeleconsulta: SALA, payload: { pacienteNome: 'Paciente Sintético' }
    };

    it.each(['email', 'whatsapp'] as const)('lembrete real de teleconsulta por %s sai sem o link da sala (R4-759-05)', async (tipo) => {
      const p = await ficha(a), payload = lembrete(tipo, consulta);
      expect(JSON.stringify(payload).split('sala.exemplo').length).toBeGreaterThan(3);
      await mensagem(p, payload);
      const [linha] = await saidas(p);
      expect(JSON.stringify(linha)).not.toMatch(/sala\.exemplo|segura\?chave/);
      expect(linha.conteudo).toMatchObject({ assunto: 'Lembrete de consulta - OctaClin', texto: expect.stringMatching(/agendada para 10\/01\/2026[^]*Entre por este link no horario: \[link da sala\]/) });
    });

    it('aviso antigo com link que não dá para separar sai só com data, categoria e situação (R4-759-05)', async () => {
      const p = await ficha(a);
      await mensagem(p, { consultaId: consulta.id, texto: `Entre por ${SALA}`, observacao: 'x' });
      const linhas = await saidas(p);
      expect(linhas).toEqual([expect.objectContaining({ status: 'enviado', categoria: 'administrativo' })]);
      expect(linhas[0].conteudo).toBeUndefined();
    });

    const COM_LINK = 'O texto de um aviso de consulta não foi incluído, porque não deu para separá-lo do link de acesso. Ficam a data, a categoria e a situação.';
    const SEM_TEXTO = 'Uma mensagem enviada pela clínica ficou sem o texto, porque ele não está guardado de um jeito que esta cópia consiga ler. Ficam a data, a categoria e a situação.';
    /** Gravada antes da cifra: tudo na coluna `payload`, em claro (migration 1018). */
    const legada = (p: string, payload: Record<string, unknown>) => inserir('mensagens_notificacao', {
      tenant_id: a.tenantId, paciente_id: p, status: 'enviado', categoria: 'administrativo', payload: JSON.stringify(payload), conteudo_criptografado: null
    });
    it.each([
      ['link que não dá para separar', COM_LINK, mensagem, { consultaId: consulta.id, texto: `Entre por ${SALA}` }],
      ['nenhuma parte legível', SEM_TEXTO, mensagem, { consultaId: consulta.id, parametros: ['Conteúdo sintético'] }],
      ['ser anterior à cifra', SEM_TEXTO, legada, { consultaId: consulta.id, texto: `Texto sintético em ${SALA}` }],
      ['nunca ter tido texto', SEM_TEXTO, mensagem, { consultaId: consulta.id, evento: 'agendamento' }],
      ['ser anterior à cifra, sem ser aviso de consulta', SEM_TEXTO, legada, { destino: 'x', texto: 'Texto sintético' }]
    ])('mensagem sem conteúdo por %s é avisada no LEIA-ME, no PDF e nos dados, sem dizer qual (R4-759-09 e 10)', async (_caso, aviso, gravar, conteudo) => {
      const p = await ficha(a), pdf = jest.spyOn(montagem, 'montarPdf');
      const id = await gravar(p, conteudo);
      const { arquivos, dados } = await exportar(como(a), p);
      const leiaMe = Buffer.from(arquivos['LEIA-ME.txt']).toString('utf8');
      expect(dados.pendencias).toEqual([aviso]);
      expect((pdf.mock.lastCall?.[0] as leitura.FichaColetada).pendencias).toEqual([aviso]);
      pdf.mockRestore();
      expect(dados.secoes.mensagens).toEqual([expect.objectContaining({ status: 'enviado', categoria: 'administrativo' })]);
      expect(dados.secoes.mensagens[0].conteudo).toBeUndefined();
      expect(leiaMe).toContain(`- ${aviso}`);
      expect(leiaMe).not.toContain('Nada ficou de fora');
      for (const proibido of ['sala.exemplo', 'sintético', id, consulta.id]) expect(leiaMe + JSON.stringify(dados.pendencias)).not.toContain(proibido);
      expect(JSON.stringify(dados)).not.toContain('sala.exemplo');
    });

    it.each<[string, Record<string, unknown>]>([
      ['só marcas internas', { versaoAviso: 'v'.repeat(64), revisaoTemplate: 'r'.repeat(64) }],
      ['campos vazios ou sem texto', { texto: '  ', assunto: null, parametros: [], tentativas: 3, ok: true }]
    ])('mensagem antiga com %s não gera pendência (R4-759-11)', async (_caso, extra) => {
      const p = await ficha(a);
      await legada(p, { destino: 'x', evento: 'documento', ...extra });
      expect((await exportar(como(a), p)).dados.pendencias).toEqual([]);
    });

    it('mensagem antiga com texto só dentro de uma lista gera pendência (R4-759-11)', async () => {
      const p = await ficha(a);
      await legada(p, { destino: 'x', parametros: [{ valor: 'Texto sintético' }] });
      expect((await exportar(como(a), p)).dados.pendencias).toEqual([SEM_TEXTO]);
    });

    it('mensagem que nunca teve texto nem é aviso de consulta não gera pendência (R4-759-10)', async () => {
      const p = await ficha(a);
      await mensagem(p, { destino: 'x', evento: 'documento' });
      expect((await exportar(como(a), p)).dados.pendencias).toEqual([]);
    });

    it('aviso que sai com o texto não gera pendência (R4-759-09)', async () => {
      const p = await ficha(a);
      await mensagem(p, lembrete('whatsapp', consulta));
      expect((await exportar(como(a), p)).dados.pendencias).toEqual([]);
    });

    it('link repetido no mesmo texto sai de todos os lugares, e o texto fica (R4-759-05)', async () => {
      const p = await ficha(a);
      await mensagem(p, { consultaId: consulta.id, linkTeleconsulta: SALA, texto: `Entre: ${SALA}\nSe cair: ${SALA}` });
      expect((await saidas(p))[0].conteudo).toEqual({ texto: 'Entre: [link da sala]\nSe cair: [link da sala]' });
    });

    it('marcas internas do aviso não saem, e o resto do conteúdo sai (R4-759-06)', async () => {
      const p = await ficha(a);
      await mensagem(p, { consultaId: consulta.id, texto: 'Consulta confirmada', avisoConsulta: 'agendamento', versaoAviso: 'v'.repeat(64), revisaoTemplate: 'r'.repeat(64) });
      // Mensagem comum: link que a clínica mandou é conteúdo dela e fica.
      await mensagem(p, { texto: 'Leia https://material.exemplo.invalid/guia', versaoAviso: 'v'.repeat(64) });
      await inserir('logs_diario_rapido', { tenant_id: a.tenantId, paciente_id: p, tipo: 'humor', registrado_em: new Date(), valor_criptografado: cifra({ versaoAviso: 'do paciente' }) });
      const linhas = await saidas(p);
      expect(linhas.map((l) => l.conteudo)).toEqual([expect.objectContaining({ texto: 'Consulta confirmada' }), { texto: 'Leia https://material.exemplo.invalid/guia' }]);
      expect(JSON.stringify(linhas)).not.toMatch(/versaoAviso|revisaoTemplate|v{64}|r{64}/);
      expect((await exportar(como(a), p)).dados.secoes.diario[0].valor).toEqual({ versaoAviso: 'do paciente' });
    });
  });

  describe('análises registradas (R4-759-07)', () => {
    const registro = async (p: string, mudar: (envelope: Record<string, any>) => void = () => undefined, versao: 1 | 2 = 2, dono = { tenantId: a.tenantId, pacienteId: p }) => {
      const id = randomUUID(), chave = randomUUID();
      const conteudo = JSON.stringify(construirAnaliseFactual({
        escopo: dono, origem: { planoId: 'plano-sintetico', versaoId: 'versao-sintetica', numero: 1, status: 'publicada', registradaEm: '2026-11-03T12:00:00.000Z' },
        ativo: true, selecionado: true, refeicoes: [{ identidadeId: 'refeicao', ativa: true, selecionada: true, itens: [{ porcaoGramas: 100, snapshot: {
          origem: 'manual', nutrientesPor100g: { energiaKcal: 120 }, nutrientesPorcao: { energiaKcal: 120 }, micronutrientes: criarSnapshotMicronutrientes({}, 100, 100)
        } }] }]
      }));
      const envelope: Record<string, any> = {
        schemaVersao: versao, tipo: `food06-registro-protegido-v${versao}`, conteudo, ...(versao === 2 ? { confirmacaoOrigem: 'confirmacao-interna' } : {}),
        vinculo: { id, tenantId: a.tenantId, pacienteId: p, profissionalId: a.profissionalId, usuarioId: a.usuarioId, chaveIdempotencia: chave }
      };
      mudar(envelope);
      await inserir('registros_analises_factuais', {
        id, tenant_id: a.tenantId, paciente_id: p, profissional_id: a.profissionalId, usuario_id: a.usuarioId, chave_idempotencia: chave, conteudo_criptografado: cifra(envelope)
      });
    };

    it.each([1, 2] as const)('versão %i válida sai com o conteúdo, sem o vínculo técnico', async (versao) => {
      const p = await ficha(a);
      await registro(p, undefined, versao);
      const { dados } = await exportar(como(a), p);
      expect(dados.pendencias).toEqual([]);
      expect(dados.secoes.analises[0].conteudo.analise.calculo.nutrientes.energiaKcal.total).toBe(120);
      for (const proibido of ['confirmacao-interna', 'chaveIdempotencia', 'chave_idempotencia', a.tenantId]) expect(JSON.stringify(dados)).not.toContain(proibido);
    });

    it.each<[string, (e: Record<string, any>) => void]>([
      ['de outro paciente', (e) => { e.vinculo.pacienteId = randomUUID(); }],
      ['de outro registro', (e) => { e.vinculo.id = randomUUID(); }],
      ['de outra autoria', (e) => { e.vinculo.usuarioId = randomUUID(); }],
      ['de outro pedido', (e) => { e.vinculo.chaveIdempotencia = randomUUID(); }],
      ['de tipo desconhecido', (e) => { e.tipo = 'outro'; }],
      ['de versão trocada', (e) => { e.schemaVersao = 1; }],
      ['sem a confirmação', (e) => { delete e.confirmacaoOrigem; }],
      ['de conteúdo alterado', (e) => { e.conteudo = e.conteudo.replace('"total":120', '"total":999'); }]
    ])('envelope %s vira pendência, e o conteúdo não sai', async (_nome, mudar) => {
      const p = await ficha(a);
      await registro(p, mudar);
      const { dados } = await exportar(como(a), p);
      expect(dados.secoes.analises[0].conteudo).toBe(ILEGIVEL);
      expect(dados.pendencias).toEqual(['Não foi possível ler um campo (conteudo) em "Análises registradas".']);
    });

    it('conteúdo de outra ficha dentro de um envelope certo também não sai', async () => {
      const p = await ficha(a);
      await registro(p, undefined, 2, { tenantId: a.tenantId, pacienteId: randomUUID() });
      expect((await exportar(como(a), p)).dados.secoes.analises[0].conteudo).toBe(ILEGIVEL);
    });
  });

  describe('banco que para de responder (R4-759-08)', () => {
    /** Entre o driver e o banco: quando `parado`, engole o que o banco responde. O servidor não vê erro algum. */
    const comFio = async (usar: (fio: { parado: boolean }, servicoComFio: ServicoExportacaoFicha, fonte: DataSource) => Promise<void>) => {
      const fio = { parado: false }, abertos = new Set<Socket>();
      const { host, port } = opcoesRuntime as { host: string; port: number };
      const servidor = createServer((cliente) => {
        const banco = connect(port, host);
        for (const s of [cliente, banco]) { abertos.add(s); s.on('error', () => undefined); }
        cliente.on('data', (d) => banco.write(d));
        banco.on('data', (d) => { if (!fio.parado) cliente.write(d); });
        cliente.on('close', () => banco.destroy());
        banco.on('close', () => cliente.destroy());
      });
      await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', pronto));
      const fonte = await new DataSource({ ...opcoesRuntime, host: '127.0.0.1', port: (servidor.address() as AddressInfo).port, extra: { max: 1 } } as DataSourceOptions).initialize();
      try {
        const executor = new ExecutorTenant(fonte);
        await usar(fio, new ServicoExportacaoFicha(executor, cripto, { lerObjeto: jest.fn() } as never, new ServicoAuditoria(new ExecutorTenant(runtime)), new ServicoConcessoesPermissao(executor)), fonte);
      } finally {
        for (const s of abertos) s.destroy();
        await fonte.destroy().catch(() => undefined);
        await new Promise((fim) => servidor.close(fim));
      }
    };
    const depressa = <T>(promessa: Promise<T>) => Promise.race([promessa, new Promise<never>((_r, falhar) => setTimeout(() => falhar(new Error('continuou preso')), 3_000).unref())]);
    const servir = async (s: ServicoExportacaoFicha, p: string) => { for await (const _ of await s.exportar(como(a), p, {})) { /* consome */ } };

    it('quem sai na abertura da transação solta a vaga, e a conexão parada não volta para uso', async () => {
      const p = await ficha(a);
      await comFio(async (fio, comEle) => {
        const pedido = new AbortController();
        fio.parado = true;
        const preso = comEle.exportar(como(a), p, {}, pedido.signal);
        preso.catch(() => undefined);
        await new Promise((r) => setTimeout(r, 200));
        await expect(comEle.exportar(como(a), p, {})).rejects.toThrow('Já há uma exportação em andamento');
        pedido.abort();
        await expect(depressa(preso)).rejects.toMatchObject({ status: 503, message: 'A exportação foi interrompida.' });
        fio.parado = false;
        await depressa(servir(comEle, p));
      });
    });

    it('no meio da leitura também', async () => {
      const p = await ficha(a);
      await comFio(async (fio, comEle) => {
        const pedido = new AbortController();
        const original = leitura.coletarFicha;
        const espiao = jest.spyOn(leitura, 'coletarFicha').mockImplementationOnce(async (...args) => { fio.parado = true; setTimeout(() => pedido.abort(), 200); return original(...args); });
        await expect(depressa(comEle.exportar(como(a), p, {}, pedido.signal))).rejects.toMatchObject({ status: 503 });
        espiao.mockRestore();
        fio.parado = false;
        await depressa(servir(comEle, p));
        expect((await owner.query(`select count(*)::int as n from user_action_logs where recurso_id=$1 and acao='pacientes.exportacao_ficha.iniciar'`, [p]))[0].n).toBe(1);
      });
    });

    it('sem ninguém cancelar, o prazo da leitura derruba a conexão parada', async () => {
      const p = await ficha(a);
      await comFio(async (fio, comEle) => {
        const original = AbortSignal.timeout.bind(AbortSignal), prazos: number[] = [];
        const espiao = jest.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => { prazos.push(ms); return original(200); });
        fio.parado = true;
        await expect(depressa(comEle.exportar(como(a), p, {}))).rejects.toMatchObject({ status: 503, message: 'Não foi possível gerar a exportação.' });
        espiao.mockRestore();
        expect(prazos).toEqual([120_000]);
        fio.parado = false;
        await depressa(servir(comEle, p));
      });
    });

    it('pedido que já terminou não usa conexão', async () => {
      await comFio(async (_fio, _servico, fonte) => {
        const operacao = jest.fn();
        await expect(new ExecutorTenant(fonte).executar(a.tenantId, operacao, undefined, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
        expect(operacao).not.toHaveBeenCalled();
        // Conexão boa volta para o conjunto depois de um uso normal com sinal.
        const pedido = new AbortController();
        const pid = () => new ExecutorTenant(fonte).executar(a.tenantId, async (g) => (await g.query('select pg_backend_pid() as p'))[0].p, 'REPEATABLE READ', pedido.signal);
        const primeiro = await pid();
        expect(await pid()).toBe(primeiro);
        pedido.abort();
        expect((await fonte.query('select pg_backend_pid() as p'))[0].p).toBe(primeiro);
      });
    });
  });

  it('consulta presa no banco tem prazo: a vaga não espera para sempre (R4-759-03)', async () => {
    const p = await ficha(a);
    const limites: string[] = [];
    const original = leitura.coletarFicha;
    const espiao = jest.spyOn(leitura, 'coletarFicha').mockImplementation(async (g, ...resto) => {
      limites.push((await g.query('show statement_timeout'))[0].statement_timeout);
      return original(g, ...resto);
    });
    await exportar(como(a), p);
    espiao.mockRestore();
    expect(limites).toEqual(['20s']);
    expect((await runtime.query('show statement_timeout'))[0].statement_timeout).toBe('0');
  });

  it('nenhuma tabela do banco com paciente_id fica sem decisão, nem as criadas só por migration', async () => {
    const tabelas = await owner.query(`select c.table_name as tabela from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
      where c.table_schema = 'public' and c.column_name = 'paciente_id' and t.table_type = 'BASE TABLE'`);
    const decididas = [...Object.values(SECOES).map((s) => s.tabela), ...Object.keys(TABELAS_FORA)];
    expect(tabelas.map((t: { tabela: string }) => t.tabela).filter((t: string) => !decididas.includes(t))).toEqual([]);
  });

  it('campo que não abre aparece marcado e listado, e o resto sai', async () => {
    const p = await ficha(a);
    await inserir('evolucoes_clinicas', { tenant_id: a.tenantId, paciente_id: p, autor_usuario_id: a.usuarioId, conteudo_criptografado: Buffer.from('lixo') });
    const { dados } = await exportar(como(a), p);
    expect(dados.secoes.evolucoes[0].conteudo).toBe(ILEGIVEL);
    expect(dados.pendencias).toEqual(['Não foi possível ler um campo (conteudo) em "Evoluções clínicas".']);
  });

  it('não mistura fichas: nem da mesma clínica, nem de outra', async () => {
    const [minha, vizinha, deFora] = [await ficha(a), await ficha(a), await ficha(b)];
    for (const [c, p, texto] of [[a, minha, 'texto-minha'], [a, vizinha, 'texto-vizinha'], [b, deFora, 'texto-de-fora']] as const) {
      await inserir('evolucoes_clinicas', { tenant_id: c.tenantId, paciente_id: p, autor_usuario_id: c.usuarioId, conteudo_criptografado: cifra(texto) });
    }
    // Linha de outra clínica apontando esta ficha: não pode acontecer, e se acontecer não sai.
    await inserir('evolucoes_clinicas', { tenant_id: b.tenantId, paciente_id: minha, autor_usuario_id: b.usuarioId, conteudo_criptografado: cifra('texto-cruzado') });
    const { dados } = await exportar(como(a), minha);
    expect(dados.secoes.evolucoes.map((e: { conteudo: string }) => e.conteudo)).toEqual(['texto-minha']);
    // Sem o RLS (dono do banco), o filtro da própria consulta segura sozinho.
    const semRls = await coletarFicha(owner.manager, cripto, a.tenantId, minha, true);
    expect(semRls.secoes.evolucoes.map((e) => e.conteudo)).toEqual(['texto-minha']);
    expect((await coletarFicha(owner.manager, cripto, b.tenantId, minha, true)).secoes.cadastro).toEqual([]);
  });

  it('só o responsável ou o administrador da mesma clínica exporta', async () => {
    const p = await ficha(a);
    const colega = await criarProfissional(a.tenantId, 'Colega');
    await expect(servico.exportar(como(a, 'Professional', colega.usuarioId), p, {})).rejects.toMatchObject({ status: 404 });
    await expect(servico.exportar(como(b, 'SuperAdmin'), p, {})).rejects.toMatchObject({ status: 404 });
    await expect(servico.exportar(como(a, 'SuperAdmin', randomUUID()), randomUUID(), {})).rejects.toMatchObject({ status: 404 });
    expect(await owner.query('select 1 from user_action_logs where recurso_id=$1', [p])).toEqual([]);
    expect((await exportar(como(a, 'SuperAdmin'), p)).dados.secoes.cadastro).toHaveLength(1);
  });

  it.each([['ARCHIVED', true], ['DELETION_PENDING', true], ['RETENTION_HELD', true], ['DELETED', false]])('ficha %s: exporta = %s', async (status, sai) => {
    const p = await ficha(a, { status_ciclo_vida: status, arquivado_em: new Date() });
    if (sai) expect((await exportar(como(a), p)).dados.secoes.cadastro).toHaveLength(1);
    else await expect(servico.exportar(como(a), p, {})).rejects.toMatchObject({ status: 404 });
  });

  it('restrições do profissional seguem a regra da tela: sem a autorização própria, a cópia avisa e não leva', async () => {
    const semAutorizacao = { ...a, ...(await criarProfissional(a.tenantId, 'Sem autorização')) };
    const inserirRestricao = async (c: Clinica, extra: Record<string, unknown> = {}) => {
      const p = await ficha(c, extra);
      await inserir('avaliacoes_restricoes_pacientes', { tenant_id: c.tenantId, paciente_id: p, situacao: 'nao_informado', revisao: 1 });
      return p;
    };
    const minha = await inserirRestricao(a);
    expect((await exportar(como(a), minha)).dados.secoes.avaliacoesRestricoes).toHaveLength(1);
    for (const [quem, p] of [
      [como(semAutorizacao), await inserirRestricao(semAutorizacao)],
      // A regra da tela também não alcança ficha arquivada.
      [como(a), await inserirRestricao(a, { status_ciclo_vida: 'ARCHIVED', arquivado_em: new Date() })]
    ] as const) {
      const { dados } = await exportar(quem, p);
      expect(Object.keys(dados.secoes).filter((k) => /restric|reconfirm/i.test(k))).toEqual([]);
      expect(dados.pendencias).toEqual([expect.stringMatching(/^As restrições alimentares não foram incluídas/)]);
    }
  });

  // Decisão do proprietário, 2026-12-24: vale só na exportação; a tela continua negando ao administrador.
  it.each(['ACTIVE', 'ARCHIVED', 'DELETION_PENDING'])('administrador da clínica leva as restrições da ficha %s, com trilha', async (status) => {
    const p = await ficha(a, status === 'ACTIVE' ? {} : { status_ciclo_vida: status, arquivado_em: new Date() });
    await inserir('avaliacoes_restricoes_pacientes', { tenant_id: a.tenantId, paciente_id: p, situacao: 'nao_informado', revisao: 1 });
    const { usuarioId: admin } = await criarProfissional(a.tenantId, 'Administração'); // usuário sem a concessão de restrições
    const { dados } = await exportar(como(a, 'SuperAdmin', admin), p);
    expect(dados.secoes.avaliacoesRestricoes).toHaveLength(1);
    expect(dados.pendencias).toEqual([]);
    const [trilha] = await owner.query("select metadados from user_action_logs where recurso_id=$1 and acao='pacientes.exportacao_ficha.iniciar'", [p]);
    expect(trilha.metadados).toMatchObject({ comRestricoes: true });
  });

  it('foto de série sai só dentro do prazo de acesso e com a série ativa', async () => {
    const p = await ficha(a);
    const base = { tenant_id: a.tenantId, paciente_id: p };
    for (const [retencao, excluida] of [['2999-01-01', null], ['2020-01-01', null], ['2999-01-01', new Date()]] as const) {
      const consentimento = await inserir('consentimentos_evolucao_fotografica', { ...base, registrado_por_usuario_id: a.usuarioId, versao: 'v1', evidencia_criptografada: cifra('ok'), consentido_em: new Date(), retencao_ate: retencao });
      const serie = await inserir('evolucoes_fotograficas', { ...base, autor_usuario_id: a.usuarioId, consentimento_id: consentimento, protocolo_criptografado: cifra({}), capturada_em: new Date(), excluida_em: excluida });
      const arquivo = await inserir('arquivos_midia', { ...base, bucket: 'b', chave_objeto: `ok/${randomUUID()}`, tipo: 'imagem', categoria: 'foto', mime_type: 'image/jpeg', tamanho_bytes: 1, status: 'confirmado' });
      await inserir('evolucoes_fotograficas_arquivos', { tenant_id: a.tenantId, evolucao_fotografica_id: serie, arquivo_midia_id: arquivo });
    }
    const { arquivos, dados } = await exportar(como(a), p);
    expect(Object.keys(arquivos).filter((n) => n.startsWith('anexos/'))).toHaveLength(1);
    expect(dados.pendencias).toEqual(['2 foto(s) fora do prazo de acesso autorizado não foram incluídas.']);
  });
});
