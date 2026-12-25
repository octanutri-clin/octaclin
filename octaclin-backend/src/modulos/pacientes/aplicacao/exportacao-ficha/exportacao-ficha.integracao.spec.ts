import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { unzipSync } from 'fflate';
import { DataSource, DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ServicoAuditoria } from '../../../../infraestrutura/auditoria/servico-auditoria';
import { ExecutorTenant } from '../../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { ServicoConcessoesPermissao } from '../../../auth/aplicacao/servico-concessoes-permissao';
import type { UsuarioAutenticado } from '../../../auth/dominio/usuario-autenticado';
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
  let a: Clinica, b: Clinica;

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
    runtime = await new DataSource({ ...opcoes, username: 'exportacao_ficha_runtime', password: 'exportacao_ficha_sintetica' } as DataSourceOptions).initialize();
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
