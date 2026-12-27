import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ServicoArmazenamentoObjetos } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { contarAnexosAtrasados, ProcessadorAnexosFichaEliminada } from './processador-anexos-ficha-eliminada';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;

suite('CV-04 D10: apagar do storage os anexos da ficha eliminada (PostgreSQL descartável)', () => {
  const envAntes = { ...process.env };
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, a: string, suspensa: string;
  const agora = new Date('2050-06-01T12:00:00.000Z');
  const horas = (n: number) => new Date(agora.getTime() + n * 3_600_000);
  const anos = (n: number) => new Date(Date.UTC(2050 - n, 5, 1));
  const profissionais = new Map<string, string>();
  const um = async (sql: string, parametros: unknown[] = []) => (await owner.query(sql, parametros))[0];

  const apagar = jest.fn<Promise<void>, [string, string, AbortSignal?]>();
  const novo = () => new ProcessadorAnexosFichaEliminada(runtime, new ExecutorTenant(runtime), { excluirObjetoVerificado: apagar } as unknown as ServicoArmazenamentoObjetos);
  const chaves = () => apagar.mock.calls.map(([, chave]) => chave).sort();

  beforeAll(async () => {
    for (const nome of ['DATABASE_URL', 'BANCO_HOST', 'BANCO_PORTA', 'BANCO_USUARIO', 'BANCO_SENHA', 'BANCO_NOME', 'BANCO_SSL', 'BANCO_EXECUTAR_MIGRACOES']) delete process.env[nome];
    container = await new GenericContainer('timescale/timescaledb-ha:pg15')
      .withEnvironment({ POSTGRES_USER: 'octaclin', POSTGRES_PASSWORD: 'octaclin_testcontainers', POSTGRES_DB: 'anexos_eliminados_sintetica' })
      .withExposedPorts(5432).withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2)).start();
    const opcoes = {
      ...criarOpcoesTypeOrm(), type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432),
      username: 'octaclin', password: 'octaclin_testcontainers', database: 'anexos_eliminados_sintetica', ssl: false,
      synchronize: false, logging: false, migrationsRun: false
    } as DataSourceOptions;
    owner = await new DataSource(opcoes).initialize();
    await owner.runMigrations();
    await owner.query(`create role anexos_eliminados_runtime with login password 'anexos_eliminados_sintetica' nosuperuser nocreatedb nocreaterole nobypassrls;
      grant usage on schema public to anexos_eliminados_runtime; grant select,insert,update,delete on all tables in schema public to anexos_eliminados_runtime;`);
    runtime = await new DataSource({ ...opcoes, username: 'anexos_eliminados_runtime', password: 'anexos_eliminados_sintetica' } as DataSourceOptions).initialize();
    const clinica = async (status: string) => {
      const tenant = (await um(`insert into tenants(nome,slug,status) values('Clinica sintetica',$1,$2) returning id`, [randomUUID(), status])).id as string;
      const usuario = (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,'\\x00','sintetica','Professional') returning id`, [tenant, randomUUID()])).id;
      profissionais.set(tenant, (await um(`insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,'\\x00') returning id`, [tenant, usuario])).id);
      return tenant;
    };
    a = await clinica('ativo');
    suspensa = await clinica('suspenso');
  }, 180_000);

  afterAll(async () => {
    try { await runtime?.destroy(); } finally {
      try { await owner?.destroy(); } finally { await container?.stop(); process.env = envAntes; }
    }
  });

  beforeEach(async () => {
    await owner.query('delete from arquivos_midia');
    await owner.query('delete from pacientes');
    apagar.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  const ficha = async (status = 'DELETED', tenant = a, eliminadaEm: Date | null = status === 'DELETED' ? horas(-30) : null) => (await um(
    `insert into pacientes(tenant_id,nome_criptografado,status_ciclo_vida,deleted_at,profissional_responsavel_id) values($1,'\\x00',$2,$3,$4) returning id`, [tenant, status, eliminadaEm, profissionais.get(tenant)])).id as string;
  async function anexo(pacienteId: string, extra: Record<string, unknown> = {}, tenant = a): Promise<{ id: string; chave: string }> {
    const status = (extra.status as string) ?? 'pendente';
    const chave = `${status === 'confirmado' ? 'confirmados' : 'pendentes'}/${tenant}/${pacienteId}/documento/${randomUUID()}`;
    const linha: Record<string, unknown> = {
      tenant_id: tenant, paciente_id: pacienteId, tipo: 'documento', bucket: 'bucket-teste', chave_objeto: chave, mime_type: 'application/pdf', tamanho_bytes: 10,
      nome_original_criptografado: Buffer.from('nome'), hash_conteudo: 'abc', metadados: JSON.stringify({ observacao: 'x' }), criado_em: horas(-40), ...extra
    };
    const colunas = Object.keys(linha);
    const { id } = await um(`insert into arquivos_midia(${colunas.join(',')}) values(${colunas.map((_, i) => `$${i + 1}`).join(',')}) returning id`, Object.values(linha));
    return { id, chave: String(linha.chave_objeto) };
  }
  const linha = (id: string) => um('select status, excluido_em, nome_original_criptografado nome, hash_conteudo hash, metadados from arquivos_midia where id=$1', [id]);
  const limpa = { status: 'excluido', excluido_em: agora, nome: null, hash: null, metadados: {} };

  it('apaga o que ficou de cada ficha eliminada e limpa o registro, inclusive em clínica suspensa', async () => {
    const p = await ficha(), q = await ficha('DELETED', suspensa);
    const pendente = await anexo(p);
    const antigo = await anexo(p, { status: 'confirmado', confirmado_em: anos(21), criado_em: anos(21) });
    const temporario = await anexo(p, { status: 'confirmado', categoria: 'temporario', confirmado_em: horas(-40) });
    const outra = await anexo(q, {}, suspensa);

    await expect(novo().apagar(agora)).resolves.toEqual({ clinicas: 2, apagados: 4, falhas: 0, retidos: 0, completa: true });

    expect(chaves()).toEqual([pendente, antigo, temporario, outra].map(({ chave }) => chave).sort());
    expect(apagar).toHaveBeenCalledWith('bucket-teste', pendente.chave, expect.any(AbortSignal));
    for (const { id } of [pendente, antigo, temporario, outra]) expect(await linha(id)).toEqual(limpa);

    apagar.mockClear();
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, completa: true });
    expect(apagar).not.toHaveBeenCalled();
  });

  it.each(['ACTIVE', 'DELETION_PENDING', 'RETENTION_HELD'])('não toca em anexo de ficha %s', async (status) => {
    const { id } = await anexo(await ficha(status), { status: 'confirmado', confirmado_em: anos(30), criado_em: anos(30) });
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, retidos: 0 });
    expect(apagar).not.toHaveBeenCalled();
    expect(await linha(id)).toMatchObject({ status: 'confirmado', hash: 'abc' });
  });

  it('anexo clínico confirmado há menos de 20 anos fica guardado e é contado, mesmo com a ficha eliminada', async () => {
    const p = await ficha();
    const guardados = [];
    for (const categoria of ['exame', 'documento', 'foto', 'diario']) guardados.push(await anexo(p, { status: 'confirmado', categoria, confirmado_em: anos(19) }));
    // Confirmado antes de existir a data de confirmação: vale a de criação.
    guardados.push(await anexo(p, { status: 'confirmado', confirmado_em: null, criado_em: anos(5) }));
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, retidos: 5, completa: true });
    expect(apagar).not.toHaveBeenCalled();
    for (const { id } of guardados) expect(await linha(id)).toMatchObject({ status: 'confirmado', hash: 'abc' });
  });

  it('espera uma hora depois da eliminação: um envio que já tinha autorização ainda pode chegar', async () => {
    const recente = await anexo(await ficha('DELETED', a, horas(-0.9)));
    const noPrazo = await anexo(await ficha('DELETED', a, horas(-1)));
    const semData = await anexo(await ficha('DELETED', a, null));
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 2 });
    expect(chaves()).toEqual([noPrazo.chave, semData.chave].sort());
    expect(await linha(recente.id)).toMatchObject({ status: 'pendente' });
  });

  it('sem confirmação do storage, o registro fica como estava, os outros seguem e a rodada seguinte tenta de novo', async () => {
    const p = await ficha();
    const falho = await anexo(p), bom = await anexo(p);
    const erro = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    apagar.mockImplementation(async (_bucket, chave) => { if (chave === falho.chave) throw new Error(`AccessDenied: ${chave}`); });

    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 1, falhas: 1, completa: false });
    expect(await linha(bom.id)).toEqual(limpa);
    expect(await linha(falho.id)).toMatchObject({ status: 'pendente', hash: 'abc' });
    const texto = JSON.stringify(erro.mock.calls);
    for (const vazou of [falho.chave, p, a, 'AccessDenied']) expect(texto).not.toContain(vazou);

    apagar.mockResolvedValue(undefined);
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 1, falhas: 0, completa: true });
    expect(await linha(falho.id)).toEqual(limpa);
  });

  it('storage fora do ar: para depois de cinco falhas seguidas, sem percorrer tudo', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const p = await ficha(), q = await ficha('DELETED', suspensa);
    for (let i = 0; i < 6; i += 1) { await anexo(p); await anexo(q, {}, suspensa); }
    apagar.mockRejectedValue(new Error('fora'));
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, falhas: 5, completa: false });
    expect(apagar).toHaveBeenCalledTimes(5);
  });

  it('chave que não é desta clínica e desta ficha nunca é apagada', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const p = await ficha(), outraFicha = await ficha('ACTIVE');
    const ids = [];
    for (const chave_objeto of [`confirmados/${suspensa}/${p}/documento/x`, `confirmados/${a}/${outraFicha}/documento/x`, `outro/${a}/${p}/documento/x`]) ids.push(await anexo(p, { chave_objeto }));
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, falhas: 3, completa: false });
    expect(apagar).not.toHaveBeenCalled();
    for (const { id } of ids) expect(await linha(id)).toMatchObject({ status: 'pendente' });
  });

  it('anexo já excluído perde o nome e o conteúdo do registro, sem nova chamada ao storage', async () => {
    const eliminado = await anexo(await ficha(), { status: 'excluido', excluido_em: horas(-100) });
    const ativo = await anexo(await ficha('ACTIVE'), { status: 'excluido', excluido_em: horas(-100) });
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, completa: true });
    expect(apagar).not.toHaveBeenCalled();
    expect(await linha(eliminado.id)).toEqual({ ...limpa, excluido_em: horas(-100) });
    expect(await linha(ativo.id)).toMatchObject({ hash: 'abc' });
  });

  it('dois processos juntos: cada anexo sai uma vez da conta, e o segundo não desfaz o primeiro', async () => {
    const { id } = await anexo(await ficha());
    let segundo: ReturnType<ProcessadorAnexosFichaEliminada['apagar']> | undefined;
    apagar.mockImplementationOnce(async () => { segundo = novo().apagar(horas(1)); await segundo; });
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0 });
    await expect(segundo).resolves.toMatchObject({ apagados: 1 });
    expect(await linha(id)).toEqual({ ...limpa, excluido_em: horas(1) });
  });

  it('mais de um lote na mesma rodada', async () => {
    const p = await ficha();
    await owner.query(`insert into arquivos_midia(tenant_id,paciente_id,tipo,bucket,chave_objeto,mime_type,tamanho_bytes)
      select $1::uuid,$2::uuid,'documento','bucket-teste','pendentes/' || $1 || '/' || $2 || '/documento/' || n,'application/pdf',1 from generate_series(1,120) n`, [a, p]);
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 120, completa: true });
  });

  it('central operacional: conta só o que passou de um dia e ainda dá para apagar, na própria clínica', async () => {
    const contar = (tenant: string) => new ExecutorTenant(runtime).executar(tenant, (g) => contarAnexosAtrasados(g, tenant, agora));
    await anexo(await ficha('DELETED', a, horas(-25)));
    await anexo(await ficha('DELETED', a, horas(-23)));
    await anexo(await ficha('DELETED', a, horas(-25)), { status: 'confirmado', confirmado_em: anos(2) });
    await anexo(await ficha('DELETED', a, horas(-25)), { status: 'excluido' });
    await anexo(await ficha('DELETED', suspensa, horas(-25)), {}, suspensa);
    await expect(contar(a)).resolves.toBe(1);
  });
});
