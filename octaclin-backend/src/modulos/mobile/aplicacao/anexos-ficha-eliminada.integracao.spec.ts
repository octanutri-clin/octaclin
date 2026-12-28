import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ServicoArmazenamentoObjetos } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { contarAnexosAtrasados, ProcessadorAnexosFichaEliminada } from './processador-anexos-ficha-eliminada';
import { EVENTO_CONFERIR_COPIA, ProcessadorCopiasAnexo } from './processador-copias-anexo';

const suite = process.env.RLS_TESTCONTAINERS === 'true' ? describe : describe.skip;

suite('CV-04 D10: apagar do storage os anexos da ficha eliminada (PostgreSQL descartável)', () => {
  const envAntes = { ...process.env };
  let container: StartedTestContainer, owner: DataSource, runtime: DataSource, a: string, suspensa: string, clinica: (status: string) => Promise<string>;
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
    clinica = async (status: string) => {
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
    await owner.query('delete from outbox_eventos');
    await owner.query('delete from evolucoes_clinicas');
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
  const limpa = { status: 'excluido', excluido_em: agora, nome: null, hash: null, metadados: { ausenciaConfirmadaEm: agora.toISOString() } };
  const evolucao = (pacienteId: string, em: Date) => owner.query(
    `insert into evolucoes_clinicas(tenant_id,paciente_id,autor_usuario_id,conteudo_criptografado,criado_em,atualizado_em)
     select tenant_id, $1, usuario_id, 'sintetico'::bytea, $3, $3 from profissionais where id = $2`, [pacienteId, profissionais.get(a), em]);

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

  it('R4-781-01: a guarda conta do último registro do prontuário, não da data do anexo', async () => {
    const comRegistro = await ficha(), vencida = await ficha();
    await evolucao(comRegistro, anos(19));
    await evolucao(vencida, anos(21));
    const guardado = await anexo(comRegistro, { status: 'confirmado', confirmado_em: anos(25), criado_em: anos(25) });
    const naoClinico = await anexo(comRegistro, { status: 'confirmado', categoria: 'temporario', confirmado_em: anos(25) });
    const sai = await anexo(vencida, { status: 'confirmado', confirmado_em: anos(25), criado_em: anos(25) });
    // Sem data de confirmação, vale a de criação: este ainda está no prazo, mesmo com o resto do prontuário vencido.
    const semConfirmacao = await ficha();
    await evolucao(semConfirmacao, anos(21));
    const recente = await anexo(semConfirmacao, { status: 'confirmado', confirmado_em: null, criado_em: anos(2) });
    // Sem data de confirmação e sem outro registro, não dá para mostrar que o prazo passou.
    const semProva = await anexo(await ficha(), { status: 'confirmado', confirmado_em: null, criado_em: anos(25) });
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 2, retidos: 3, completa: true });
    expect(chaves()).toEqual([naoClinico.chave, sai.chave].sort());
    for (const { id } of [guardado, recente, semProva]) expect(await linha(id)).toMatchObject({ status: 'confirmado', hash: 'abc' });
  });

  it('R4-781-01: um anexo clínico recente guarda os antigos da mesma ficha', async () => {
    const p = await ficha();
    await anexo(p, { status: 'confirmado', confirmado_em: anos(25), criado_em: anos(25) });
    await anexo(p, { status: 'confirmado', categoria: 'exame', confirmado_em: anos(3), criado_em: anos(3) });
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, retidos: 2 });
    expect(apagar).not.toHaveBeenCalled();
  });

  it('R4-781-04: falhas seguidas numa clínica não impedem as outras', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const ruim = await ficha(), boa = await ficha('DELETED', suspensa);
    for (let i = 0; i < 8; i += 1) await anexo(ruim);
    for (let i = 0; i < 8; i += 1) await anexo(boa, {}, suspensa);
    apagar.mockImplementation(async (_bucket, chave) => { if (chave.includes(a)) throw new Error('AccessDenied'); });
    for (let i = 0; i < 6; i += 1) await novo().apagar(agora);
    expect((await um(`select count(*)::int n from arquivos_midia where paciente_id=$1 and status='excluido'`, [boa])).n).toBe(8);
    // A clínica com problema desiste em cinco a cada rodada, sem gastar a rodada inteira.
    expect(chaves().filter((chave) => chave.includes(a))).toHaveLength(30);
  });

  it('R4-781-04: três clínicas seguidas sem conseguir param a rodada; um sucesso no meio recomeça a conta, e a ordem muda', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const extras: string[] = [];
    for (let i = 0; i < 6; i += 1) extras.push(await clinica('ativo'));
    try {
      for (const tenant of extras) { const p = await ficha('DELETED', tenant); for (let i = 0; i < 5; i += 1) await anexo(p, {}, tenant); }
      const daVez: string[] = [];
      const clinicaDe = (chave: string) => chave.split('/')[1];
      const responder = (falha: (posicao: number) => boolean) => apagar.mockImplementation(async (_bucket, chave) => {
        if (!daVez.includes(clinicaDe(chave))) daVez.push(clinicaDe(chave));
        if (falha(daVez.indexOf(clinicaDe(chave)))) throw new Error('fora');
      });
      responder(() => true);
      const visitadas = new Set<string>();
      for (let i = 0; i < 80 && visitadas.size < 6; i += 1) {
        daVez.length = 0;
        await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, falhas: 15, completa: false });
        expect(daVez).toHaveLength(3);
        daVez.forEach((tenant) => visitadas.add(tenant));
      }
      expect([...visitadas].sort()).toEqual([...extras].sort());

      // Duas falham, uma consegue, duas falham, uma consegue: o storage está no ar, e a rodada vai até o fim.
      daVez.length = 0;
      responder((posicao) => posicao % 3 !== 2);
      await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 10, falhas: 20 });
      expect(daVez).toHaveLength(6);
    } finally {
      await owner.query('delete from arquivos_midia'); await owner.query('delete from pacientes');
      await owner.query(`update tenants set status='suspenso' where id = any($1)`, [extras]);
    }
  });

  it('R4-781-03: cópia não publicada de clínica suspensa também sai; a publicada e a recente ficam', async () => {
    const p = await ficha('DELETED', suspensa);
    const publicada = await anexo(p, { status: 'confirmado', confirmado_em: anos(2), criado_em: anos(2) }, suspensa);
    const evento = async (chaveObjeto: string, criadoEm: Date) => (await um(
      `insert into outbox_eventos(tenant_id,tipo,status,payload,criado_em) values($1,$2,'pendente',$3,$4) returning id`,
      [suspensa, EVENTO_CONFERIR_COPIA, JSON.stringify({ arquivoId: randomUUID(), bucket: 'bucket-teste', chaveObjeto }), criadoEm])).id as string;
    const orfa = `confirmados/${suspensa}/${p}/documento/${randomUUID()}`;
    const velho = await evento(orfa, new Date(Date.now() - 25 * 3_600_000)), daPublicada = await evento(publicada.chave, new Date(Date.now() - 25 * 3_600_000));
    // Dentro da janela de escrita tardia: apaga e confere de novo depois.
    const recente = await evento(`${orfa}-2`, new Date(Date.now() - 3_600_000));
    const emCurso = await evento(`${orfa}-3`, new Date());
    const versoes = jest.fn(async (_bucket: string, _chave: string) => undefined);
    await new ProcessadorCopiasAnexo(runtime, new ExecutorTenant(runtime), { excluirTodasAsVersoes: versoes } as unknown as ServicoArmazenamentoObjetos).conferirPendentes();
    expect(versoes.mock.calls.map(([, chave]) => chave).sort()).toEqual([orfa, `${orfa}-2`]);
    const status = async (id: string) => (await owner.getRepository(OutboxEventoOrm).findOneByOrFail({ id })).status;
    expect([await status(velho), await status(daPublicada), await status(recente), await status(emCurso)]).toEqual(['processado', 'processado', 'processando', 'pendente']);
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

  it('storage fora do ar: cada clínica para depois de cinco falhas seguidas, sem percorrer tudo', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const p = await ficha(), q = await ficha('DELETED', suspensa);
    for (let i = 0; i < 6; i += 1) { await anexo(p); await anexo(q, {}, suspensa); }
    apagar.mockRejectedValue(new Error('fora'));
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, falhas: 10, completa: false });
    expect(apagar).toHaveBeenCalledTimes(10);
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

  it('R4-781-02: anexo já excluído só perde o registro depois que o storage confirma a ausência', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const eliminado = await anexo(await ficha(), { status: 'excluido', excluido_em: horas(-100) });
    const ativo = await anexo(await ficha('ACTIVE'), { status: 'excluido', excluido_em: horas(-100) });
    const contar = () => new ExecutorTenant(runtime).executar(a, (g) => contarAnexosAtrasados(g, a, agora));
    apagar.mockRejectedValueOnce(new Error('fora'));
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, falhas: 1 });
    expect(await linha(eliminado.id)).toMatchObject({ status: 'excluido', hash: 'abc' });
    await expect(contar()).resolves.toBe(1);

    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 1, completa: true });
    // A data da exclusão continua sendo a original.
    expect(await linha(eliminado.id)).toEqual({ ...limpa, excluido_em: horas(-100) });
    expect(await linha(ativo.id)).toMatchObject({ hash: 'abc' });
    await expect(contar()).resolves.toBe(0);
    apagar.mockClear();
    await novo().apagar(agora);
    expect(apagar).not.toHaveBeenCalled();
  });

  it('dois processos juntos: cada anexo sai uma vez da conta, e o segundo não desfaz o primeiro', async () => {
    const { id } = await anexo(await ficha());
    let segundo: ReturnType<ProcessadorAnexosFichaEliminada['apagar']> | undefined;
    apagar.mockImplementationOnce(async () => { segundo = novo().apagar(horas(1)); await segundo; });
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0 });
    await expect(segundo).resolves.toMatchObject({ apagados: 1 });
    expect(await linha(id)).toEqual({ ...limpa, excluido_em: horas(1), metadados: { ausenciaConfirmadaEm: horas(1).toISOString() } });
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
    await anexo(await ficha('DELETED', a, horas(-25)), { status: 'excluido', metadados: JSON.stringify({ ausenciaConfirmadaEm: agora.toISOString() }) });
    await anexo(await ficha('DELETED', suspensa, horas(-25)), {}, suspensa);
    await expect(contar(a)).resolves.toBe(1);
  });
});
