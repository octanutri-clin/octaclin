import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { DataSource, DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ServicoArmazenamentoObjetos } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { ConferenciaAnexosFicha1720000001099 } from '../../../infraestrutura/banco-dados/migracoes/1720000001099-ConferenciaAnexosFicha';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { contarAnexosAtrasados, ProcessadorAnexosFichaEliminada } from './processador-anexos-ficha-eliminada';
import { EVENTO_CONFERIR_COPIA, EVENTO_COPIA_FICHA_ELIMINADA, ProcessadorCopiasAnexo, TIPOS_COPIA_ANEXO } from './processador-copias-anexo';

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
  const listar = jest.fn<Promise<Array<{ chave: string; modificadoEm: Date }>>, [string, string, AbortSignal?]>();
  const novo = (executor = new ExecutorTenant(runtime)) => new ProcessadorAnexosFichaEliminada(runtime, executor,
    { bucket: 'bucket-teste', excluirObjetoVerificado: apagar, listarObjetos: listar } as unknown as ServicoArmazenamentoObjetos);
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
    listar.mockReset().mockResolvedValue([]);
  });
  afterEach(() => { jest.restoreAllMocks(); delete process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA; });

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
  const conferidaEm = async (pacienteId: string) => (await um('select anexos_conferidos_em as em from pacientes where id=$1', [pacienteId])).em as Date | null;
  const evolucao = (pacienteId: string, em: Date) => owner.query(
    `insert into evolucoes_clinicas(tenant_id,paciente_id,autor_usuario_id,conteudo_criptografado,criado_em,atualizado_em)
     select tenant_id, $1, usuario_id, 'sintetico'::bytea, $3, $3 from profissionais where id = $2`, [pacienteId, profissionais.get(a), em]);

  it('apaga o que ficou de cada ficha eliminada e limpa o registro, inclusive em clínica suspensa', async () => {
    const p = await ficha(), q = await ficha('DELETED', suspensa);
    const pendente = await anexo(p);
    const antigo = await anexo(p, { status: 'confirmado', confirmado_em: anos(21), criado_em: anos(21) });
    const temporario = await anexo(p, { status: 'confirmado', categoria: 'temporario', confirmado_em: horas(-40) });
    const outra = await anexo(q, {}, suspensa);

    await expect(novo().apagar(agora)).resolves.toEqual({ clinicas: 2, apagados: 4, falhas: 0, retidos: 0, copias: 0, completa: true });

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

  describe('R4-781-04: várias clínicas com problema', () => {
    const extras: string[] = [];
    beforeAll(async () => { for (let i = 0; i < 6; i += 1) extras.push(await clinica('suspenso')); });
    beforeEach(async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      for (const tenant of extras) { const p = await ficha('DELETED', tenant); for (let i = 0; i < 5; i += 1) await anexo(p, {}, tenant); }
    });
    afterAll(async () => {
      await owner.query('delete from arquivos_midia'); await owner.query('delete from pacientes');
      await owner.query('delete from profissionais where tenant_id = any($1)', [extras]);
      await owner.query('delete from usuarios where tenant_id = any($1)', [extras]);
      await owner.query('delete from tenants where id = any($1)', [extras]);
    });

    it('falhas dos buckets de cinco clínicas não tiram a vez da sexta, em qualquer ordem', async () => {
      const boa = extras[5];
      apagar.mockImplementation(async (_bucket, chave) => { if (!chave.includes(boa)) throw new Error('AccessDenied'); });
      for (let i = 0; i < 6; i += 1) {
        await owner.query(`update arquivos_midia set status='pendente', metadados='{}' where tenant_id=$1`, [boa]);
        await expect(novo().apagar(agora)).resolves.toMatchObject({ clinicas: 8, apagados: 5, falhas: 25, completa: false });
      }
    });

    it('rodada cortada pelo tempo nunca termina como completa, mesmo sem nenhuma falha', async () => {
      let relogio = 0;
      jest.spyOn(performance, 'now').mockImplementation(() => relogio);
      apagar.mockImplementation(async () => { relogio += 50 * 60_000; });
      // Para no primeiro arquivo, já com a prova dele gravada, e não abre outra clínica.
      await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 1, falhas: 0, completa: false });
      expect(apagar).toHaveBeenCalledTimes(1);
      expect((await um(`select count(*)::int n from arquivos_midia where status = 'excluido'`)).n).toBe(1);
    });

    it('a rodada termina antes da próxima: com o tempo esgotado, o resto fica para depois, e a ordem muda', async () => {
      const visitadas = new Set<string>();
      for (let i = 0; i < 80 && visitadas.size < 6; i += 1) {
        let relogio = 0;
        jest.spyOn(performance, 'now').mockImplementation(() => relogio);
        const daVez = new Set<string>();
        apagar.mockImplementation(async (_bucket, chave) => { daVez.add(chave.split('/')[1]); relogio += 6 * 60_000; throw new Error('fora'); });
        const r = await novo().apagar(agora);
        expect(r).toMatchObject({ apagados: 0, completa: false });
        expect(r.clinicas).toBeLessThan(8);
        // Cinco falhas numa clínica e quatro na outra: 54 minutos seria a chamada seguinte.
        expect(daVez.size).toBe(2);
        expect(apagar.mock.calls.length).toBe(9);
        apagar.mockClear();
        daVez.forEach((tenant) => visitadas.add(tenant));
      }
      expect([...visitadas].sort()).toEqual([...extras].sort());
    });
  });

  describe('R4-781-04: o tempo da rodada vale também dentro de uma clínica', () => {
    let relogio = 0;
    const minutos = (n: number) => { relogio += n * 60_000; };
    beforeEach(() => { relogio = 0; jest.spyOn(performance, 'now').mockImplementation(() => relogio); jest.spyOn(Logger.prototype, 'error').mockImplementation(); });

    it('na última clínica, com arquivos demorados: para aos 50 minutos e fica incompleta', async () => {
      const p = await ficha();
      for (let i = 0; i < 120; i += 1) await anexo(p);
      apagar.mockImplementation(async () => minutos(0.45));
      const r = await novo().apagar(agora);
      expect(r).toMatchObject({ falhas: 0, completa: false });
      // 50 / 0,45, com o arquivo que atravessou o limite.
      expect(r.apagados).toBe(112);
      expect(listar).not.toHaveBeenCalled();
    });

    it('cortada dentro da última clínica da ordem, sem nenhuma falha: ainda assim incompleta', async () => {
      const p = await ficha();
      apagar.mockImplementation(async () => minutos(50));
      let foiAUltima = false;
      // A ordem é sorteada: repete até a clínica com arquivos sair por último.
      for (let i = 0; i < 60 && !foiAUltima; i += 1) {
        relogio = 0;
        await owner.query('delete from arquivos_midia');
        await anexo(p); await anexo(p);
        const r = await novo().apagar(agora);
        expect(r).toMatchObject({ apagados: 1, falhas: 0, completa: false });
        foiAUltima = r.clinicas === 2;
      }
      expect(foiAUltima).toBe(true);
    });

    it('na conferência das cópias: não passa para outro bucket nem para outra ficha, e a ficha pela metade não é marcada', async () => {
      const fichas = [await ficha(), await ficha()];
      await anexo(await ficha('ACTIVE'), { bucket: 'bucket-antigo' });
      listar.mockImplementation(async (bucket, prefixo) => { minutos(50); return [{ chave: `${prefixo}documento/${bucket}`, modificadoEm: horas(-25) }]; });
      await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 1, falhas: 0, completa: false });
      expect(listar).toHaveBeenCalledTimes(1);
      for (const id of fichas) expect(await conferidaEm(id)).toBeNull();
    });

    it('a chamada em curso só tem o tempo que resta', async () => {
      const limite = jest.spyOn(AbortSignal, 'timeout');
      const p = await ficha();
      await anexo(p); await anexo(p);
      apagar.mockImplementationOnce(async () => minutos(49.9));
      await novo().apagar(agora);
      const daChamada = apagar.mock.calls.map(([, , sinal]) => limite.mock.calls[limite.mock.results.findIndex(({ value }) => value === sinal)][0]);
      expect(daChamada).toEqual([30_000, 6_000]);
      const daLista = limite.mock.calls[limite.mock.results.findIndex(({ value }) => value === listar.mock.calls[0][2])][0];
      expect(daLista).toBe(6_000);
    });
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
    // A listagem tem a própria contagem: cinco falhas seguidas também encerram.
    expect(listar).toHaveBeenCalledTimes(2);
    listar.mockClear().mockRejectedValue(new Error('fora'));
    apagar.mockClear();
    for (let i = 0; i < 7; i += 1) await ficha();
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, falhas: 15, completa: false });
    expect([apagar.mock.calls.length, listar.mock.calls.length]).toEqual([10, 5]);
  });

  it('R4-781-07: bucket que recusa as exclusões, mas responde à listagem: a cópia sem dono é registrada', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const p = await ficha();
    for (let i = 0; i < 6; i += 1) await anexo(p);
    apagar.mockRejectedValue(new Error('AccessDenied'));
    listar.mockImplementation(async (_bucket, prefixo) => [{ chave: `${prefixo}documento/sem-dono`, modificadoEm: horas(-25) }]);
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, falhas: 5, copias: 1, completa: false });
    expect((await um(`select count(*)::int n from outbox_eventos where tipo=$1 and tenant_id=$2`, [EVENTO_COPIA_FICHA_ELIMINADA, a])).n).toBe(1);
    expect(await conferidaEm(p)).toEqual(agora);
  });

  it('chave que não é desta clínica e desta ficha nunca é apagada', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const p = await ficha(), outraFicha = await ficha('ACTIVE');
    const ids = [];
    for (const chave_objeto of [`confirmados/${suspensa}/${p}/documento/x`, `confirmados/${a}/${outraFicha}/documento/x`, `outro/${a}/${p}/documento/x`]) ids.push(await anexo(p, { chave_objeto, categoria: 'temporario' }));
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
    // Fora da conta de arquivos, mas sem a conferência das cópias há mais de um dia além do prazo dela (R4-781-07).
    const semArquivo = { status: 'excluido', metadados: JSON.stringify({ ausenciaConfirmadaEm: agora.toISOString() }) };
    const atrasada = await ficha('DELETED', suspensa, horas(-49));
    for (let i = 0; i < 2; i += 1) await anexo(atrasada, semArquivo, suspensa);
    const conferida = await ficha('DELETED', suspensa, horas(-49));
    await anexo(conferida, semArquivo, suspensa);
    await owner.query('update pacientes set anexos_conferidos_em=$2 where id=$1', [conferida, agora]);
    await anexo(await ficha('DELETED', suspensa, horas(-25)), {}, suspensa);
    await expect(contar(a)).resolves.toBe(1);
    await expect(contar(suspensa)).resolves.toBe(2);
    // Sem nenhuma linha no catálogo, a ficha também espera a conferência.
    await ficha('DELETED', suspensa, horas(-49)); await ficha('DELETED', suspensa, horas(-47)); await ficha('ACTIVE', suspensa);
    await expect(contar(suspensa)).resolves.toBe(3);
  });

  it('R4-781-01: anexo clínico publicado continua na guarda depois de marcado como excluído; o envio que nunca foi publicado sai', async () => {
    const p = await ficha();
    await evolucao(p, anos(3));
    const excluido = { status: 'excluido', excluido_em: horas(-100) };
    const comData = await anexo(p, { ...excluido, confirmado_em: anos(3), criado_em: anos(3) });
    const soChave = await anexo(p, { ...excluido, chave_objeto: `confirmados/${a}/${p}/documento/${randomUUID()}` });
    const semPublicar = await anexo(p, excluido);
    const vencida = await ficha();
    await evolucao(vencida, anos(21));
    const antigo = await anexo(vencida, { ...excluido, confirmado_em: anos(22), criado_em: anos(22) });
    await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 2, retidos: 2, completa: true });
    expect(chaves()).toEqual([semPublicar.chave, antigo.chave].sort());
    for (const { id } of [comData, soChave]) expect(await linha(id)).toMatchObject({ status: 'excluido', hash: 'abc' });
  });

  describe('R4-781-04: falha de banco numa clínica', () => {
    /** Falha a operação `n` da clínica `a`; as outras clínicas usam o banco de verdade. */
    const comFalha = (n: number) => {
      const real = new ExecutorTenant(runtime);
      let vez = 0;
      return { executar: (tenant: string, ...resto: [never, never, never]) => {
        if (tenant === a && (vez += 1) === n) return Promise.reject(new Error(`falha sintetica ${a}`));
        return real.executar(tenant, ...resto);
      } } as unknown as ExecutorTenant;
    };
    it('na etapa das exclusões: a conferência das cópias da mesma clínica acontece assim mesmo', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const p = await ficha();
      await expect(novo(comFalha(1)).apagar(agora)).resolves.toMatchObject({ falhas: 1, completa: false });
      expect(await conferidaEm(p)).toEqual(agora);
    });

    it.each([['ler a guarda', 1], ['escolher o lote', 2], ['gravar a prova', 3], ['escolher as fichas da conferência', 5]])('ao %s: conta a falha, e a outra clínica sai', async (_passo, n) => {
      const erro = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      await anexo(await ficha());
      const outra = await anexo(await ficha('DELETED', suspensa), {}, suspensa);
      // A ordem é sorteada: em seis rodadas, a clínica com problema vem antes em alguma.
      for (let i = 0; i < 6; i += 1) {
        await owner.query(`update arquivos_midia set status='pendente', metadados='{}'`);
        await owner.query('update pacientes set anexos_conferidos_em = null');
        await expect(novo(comFalha(n)).apagar(agora)).resolves.toMatchObject({ falhas: 1, completa: false });
        expect(await linha(outra.id)).toMatchObject({ status: 'excluido' });
      }
      expect(JSON.stringify(erro.mock.calls)).not.toContain(a);
    });

    it('cada passo no banco tem limite de tempo', async () => {
      const limite = jest.spyOn(AbortSignal, 'timeout');
      await anexo(await ficha());
      const executor = new ExecutorTenant(runtime);
      const executar = jest.spyOn(executor, 'executar');
      await novo(executor).apagar(agora);
      expect(executar.mock.calls.length).toBeGreaterThan(5);
      for (const chamada of executar.mock.calls) expect(chamada[3]).toBeInstanceOf(AbortSignal);
      expect(limite).toHaveBeenCalledWith(60_000);
    });

    it('sem a lista de clínicas, a rodada não termina com zero falhas', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const semBanco = new ProcessadorAnexosFichaEliminada({ createQueryRunner: () => { throw new Error('fora'); } } as never, {} as never, {} as never);
      await expect(semBanco.apagar(agora)).resolves.toMatchObject({ clinicas: 0, falhas: 1, completa: false });
    });
  });

  describe('R4-781-04: banco que não responde', () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    /** Se passar do prazo, o teste falha em vez de ficar preso. */
    const noPrazo = <T>(promessa: Promise<T>) => Promise.race([promessa, new Promise<never>((_, rejeitar) => { setTimeout(() => rejeitar(new Error('continua esperando')), 3_000).unref(); })]);
    let pedidos: number[];
    beforeEach(() => {
      pedidos = [];
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      jest.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => { pedidos.push(ms); return real(Math.min(ms, 300)); });
    });

    it('na lista de clínicas: a rodada termina incompleta, e a seguinte funciona', async () => {
      const q = owner.createQueryRunner();
      try {
        await q.startTransaction();
        await q.query('lock table tenants in access exclusive mode');
        await expect(noPrazo(novo().apagar(agora))).resolves.toEqual({ clinicas: 0, apagados: 0, falhas: 1, retidos: 0, copias: 0, completa: false });
        expect(pedidos).toEqual([60_000]);
        expect(jest.mocked(Logger.prototype.error).mock.calls).toEqual([[expect.stringContaining('rodada incompleta')]]);
      } finally { await q.rollbackTransaction(); await q.release(); }
      jest.mocked(AbortSignal.timeout).mockImplementation(real);
      await expect(novo().apagar(agora)).resolves.toMatchObject({ clinicas: 2, completa: true });
    });

    it('sem conexão livre: a espera também tem limite, e a conexão que chega depois volta para o conjunto', async () => {
      const apertada = await new DataSource({ ...runtime.options, extra: { max: 1, connectionTimeoutMillis: 60_000 } } as DataSourceOptions).initialize();
      try {
        const ocupada = apertada.createQueryRunner();
        await ocupada.connect();
        const p = new ProcessadorAnexosFichaEliminada(apertada, new ExecutorTenant(apertada), { bucket: 'bucket-teste', excluirObjetoVerificado: apagar, listarObjetos: listar } as never);
        await expect(noPrazo(p.apagar(agora))).resolves.toMatchObject({ clinicas: 0, falhas: 1, completa: false });
        const naFila = jest.fn(async () => undefined);
        await expect(noPrazo(new ExecutorTenant(apertada).executar(a, naFila, undefined, real(200)))).rejects.toMatchObject({ name: 'TimeoutError' });
        expect(naFila).not.toHaveBeenCalled();
        await ocupada.release();
        jest.mocked(AbortSignal.timeout).mockImplementation(real);
        await expect(noPrazo(p.apagar(agora))).resolves.toMatchObject({ clinicas: 2, completa: true });
      } finally { await apertada.destroy(); }
    });
  });

  it('migration 1099: desfeita e refeita, a ficha volta a ser conferida e nada mais muda', async () => {
    const p = await ficha();
    await owner.query('update pacientes set anexos_conferidos_em = $2 where id = $1', [p, agora]);
    const q = owner.createQueryRunner();
    try {
      const migration = new ConferenciaAnexosFicha1720000001099();
      await migration.down(q);
      expect(await um('select status_ciclo_vida s, to_jsonb(p) ? \'anexos_conferidos_em\' as tem from pacientes p where id=$1', [p])).toEqual({ s: 'DELETED', tem: false });
      // As leituras e gravações comuns da ficha não dependem da coluna.
      const fichas = owner.getRepository(PacienteOrm);
      const lida = await fichas.findOneByOrFail({ id: p });
      await fichas.save({ ...lida, retentionReason: 'sintetico' });
      await fichas.save(fichas.create({ tenantId: a, nomeCriptografado: Buffer.from('x'), profissionalResponsavelId: profissionais.get(a) }));
      await migration.up(q);
    } finally { await q.release(); }
    expect(await conferidaEm(p)).toBeNull();
  });

  describe('R4-781-07: cópia antiga em confirmados/ que nenhuma tabela conhece', () => {
    const copia = (pacienteId: string, tenant = a) => `confirmados/${tenant}/${pacienteId}/documento/${randomUUID()}/${randomUUID()}`;
    const velho = horas(-25);
    const tentativas = () => owner.query<Array<{ tenant: string; status: string; tipo: string; payload: { chaveObjeto: string; bucket: string } }>>(
      `select tenant_id as tenant, status, tipo, payload from outbox_eventos where tipo = any($1) order by criado_em`, [TIPOS_COPIA_ANEXO]);

    it('entrega a cópia sem dono ao processador de cópias, uma vez, e preserva a publicada e a já registrada', async () => {
      const p = await ficha();
      const publicada = await anexo(p, { status: 'confirmado', confirmado_em: anos(2), criado_em: anos(2) });
      const registrada = copia(p), orfa = copia(p);
      await owner.query(`insert into outbox_eventos(tenant_id,tipo,status,payload) values($1,$2,'falhou',$3)`, [a, EVENTO_CONFERIR_COPIA, JSON.stringify({ bucket: 'bucket-teste', chaveObjeto: registrada })]);
      listar.mockResolvedValue([publicada.chave, registrada, orfa].map((chave) => ({ chave, modificadoEm: velho })));

      await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, retidos: 1, copias: 1, completa: true });
      expect(listar).toHaveBeenCalledWith('bucket-teste', `confirmados/${a}/${p}/`, expect.any(AbortSignal));
      expect(apagar).not.toHaveBeenCalled();
      expect((await tentativas()).map(({ status, payload }) => [status, payload.chaveObjeto]).sort()).toEqual([['falhou', registrada], ['pendente', orfa]].sort());
      expect(await linha(publicada.id)).toMatchObject({ status: 'confirmado', hash: 'abc', metadados: { observacao: 'x' } });
      expect(await conferidaEm(p)).toEqual(agora);

      await expect(novo().apagar(horas(1))).resolves.toMatchObject({ copias: 0 });
      expect(listar).toHaveBeenCalledTimes(1);

      // Quem apaga é a rotina das cópias, com a conferência dela.
      process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA = 'true';
      await owner.query(`update outbox_eventos set criado_em = now() - interval '25 hours'`);
      await owner.query(`delete from outbox_eventos where status = 'falhou'`);
      const versoes = jest.fn(async (_bucket: string, _chave: string) => undefined);
      await new ProcessadorCopiasAnexo(runtime, new ExecutorTenant(runtime), { excluirTodasAsVersoes: versoes } as unknown as ServicoArmazenamentoObjetos).conferirPendentes();
      expect(versoes.mock.calls).toEqual([['bucket-teste', orfa]]);
      expect((await tentativas()).map(({ status }) => status)).toEqual(['processado']);
    });

    it('espera 24 horas depois da eliminação e da última escrita', async () => {
      const cedo = await ficha('DELETED', a, horas(-23)), p = await ficha();
      expect(await conferidaEm(cedo)).toBeNull();
      await anexo(cedo); await anexo(p);
      const antiga = copia(p), nova = copia(p);
      listar.mockImplementation(async (_bucket, prefixo) => (prefixo.includes(p) ? [{ chave: antiga, modificadoEm: velho }, { chave: nova, modificadoEm: horas(-23) }] : []));
      await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 1 });
      expect(listar.mock.calls.map(([, prefixo]) => prefixo)).toEqual([`confirmados/${a}/${p}/`]);
      // Com uma cópia ainda recente, a ficha volta na próxima rodada, sem repetir a que já foi registrada.
      listar.mockClear();
      await expect(novo().apagar(horas(1.5))).resolves.toMatchObject({ copias: 1 });
      expect((await tentativas()).map(({ payload }) => payload.chaveObjeto).sort()).toEqual([antiga, nova].sort());
    });

    it('ficha que perdeu a última linha do catálogo também é conferida, no bucket de hoje e nos outros que a clínica já usou', async () => {
      const p = await ficha(), orfa = copia(p), antiga = copia(p);
      await anexo(await ficha('ACTIVE'), { bucket: 'bucket-antigo' });
      await anexo(await ficha('ACTIVE', suspensa), { bucket: 'bucket-de-outra-clinica' }, suspensa);
      await owner.query(`insert into outbox_eventos(tenant_id,tipo,status,payload) values($1,$2,'processado',$3)`, [a, EVENTO_CONFERIR_COPIA, JSON.stringify({ bucket: 'bucket-so-na-outbox', chaveObjeto: copia(p) })]);
      listar.mockImplementation(async (bucket) => (bucket === 'bucket-teste' ? [{ chave: orfa, modificadoEm: velho }] : bucket === 'bucket-antigo' ? [{ chave: antiga, modificadoEm: velho }] : []));
      await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 2, completa: true });
      expect(listar.mock.calls.map(([bucket, prefixo]) => [bucket, prefixo]).sort()).toEqual(['bucket-antigo', 'bucket-so-na-outbox', 'bucket-teste'].map((bucket) => [bucket, `confirmados/${a}/${p}/`]));
      expect((await tentativas()).filter(({ status }) => status === 'pendente').map(({ payload }) => payload)).toEqual(expect.arrayContaining([
        { bucket: 'bucket-teste', chaveObjeto: orfa }, { bucket: 'bucket-antigo', chaveObjeto: antiga }]));
      expect(await conferidaEm(p)).toEqual(agora);
      listar.mockClear();
      await novo().apagar(horas(1));
      expect(listar).not.toHaveBeenCalled();
    });

    it('um bucket que não responde deixa a ficha por conferir, sem perder o que os outros mostraram', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const p = await ficha(), noBucketDeHoje = copia(p), noAntigo = copia(p);
      await anexo(await ficha('ACTIVE'), { bucket: 'bucket-antigo' });
      listar.mockImplementation(async (bucket) => {
        if (bucket === 'bucket-antigo') throw new Error('fora');
        return [{ chave: noBucketDeHoje, modificadoEm: velho }];
      });
      await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 1, falhas: 1, completa: false });
      expect((await tentativas()).map(({ payload }) => payload)).toEqual([{ bucket: 'bucket-teste', chaveObjeto: noBucketDeHoje }]);
      expect(await conferidaEm(p)).toBeNull();
      // Continua fora: nada se repete. Quando volta, a ficha termina.
      await expect(novo().apagar(horas(1))).resolves.toMatchObject({ copias: 0, falhas: 1 });
      listar.mockImplementation(async (bucket) => [{ chave: bucket === 'bucket-antigo' ? noAntigo : noBucketDeHoje, modificadoEm: velho }]);
      await expect(novo().apagar(horas(2))).resolves.toMatchObject({ copias: 1, falhas: 0, completa: true });
      expect((await tentativas()).map(({ payload }) => payload.chaveObjeto).sort()).toEqual([noBucketDeHoje, noAntigo].sort());
      expect(await conferidaEm(p)).toEqual(horas(2));
    });

    it('um bucket sempre fora do ar não tira a vez das outras fichas nos buckets que respondem', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const fichas = [];
      for (let i = 0; i < 8; i += 1) fichas.push(await ficha());
      await anexo(await ficha('ACTIVE'), { bucket: 'bucket-antigo' });
      listar.mockImplementation(async (bucket, prefixo) => { if (bucket === 'bucket-antigo') throw new Error('fora'); return [{ chave: `${prefixo}documento/x`, modificadoEm: velho }]; });
      await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 8, falhas: 5, completa: false });
      expect(listar.mock.calls.filter(([bucket]) => bucket === 'bucket-antigo')).toHaveLength(5);
      for (const id of fichas) expect(await conferidaEm(id)).toBeNull();
    });

    it('um bucket que recusa as exclusões não segura os arquivos e as cópias dos outros', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const p = await ficha(), orfa = copia(p);
      for (let i = 0; i < 60; i += 1) await anexo(p, { bucket: 'bucket-antigo' });
      const bons = [await anexo(p), await anexo(p), await anexo(p)];
      apagar.mockImplementation(async (bucket) => { if (bucket === 'bucket-antigo') throw new Error('AccessDenied'); });
      listar.mockResolvedValue([{ chave: orfa, modificadoEm: velho }]);
      await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 3, falhas: 5, copias: 2, completa: false });
      for (const { id } of bons) expect(await linha(id)).toEqual(limpa);
      // Recusar a exclusão não impede de listar: o que está nesse bucket também é registrado, e a ficha fica conferida.
      expect(listar.mock.calls.map(([bucket]) => bucket).sort()).toEqual(['bucket-antigo', 'bucket-teste']);
      expect(await conferidaEm(p)).toEqual(agora);
    });

    it('R4-781-10: dois processos na mesma ficha registram cada cópia uma vez', async () => {
      const p = await ficha(), orfa = copia(p);
      // Os dois listam antes de qualquer um gravar.
      let juntos!: () => void, chegaram = 0;
      const ambos = new Promise<void>((resolver) => { juntos = resolver; });
      listar.mockImplementation(async () => { if ((chegaram += 1) === 2) juntos(); await ambos; return [{ chave: orfa, modificadoEm: velho }]; });
      // Segura a ficha até os dois chegarem à gravação.
      const trava = owner.createQueryRunner();
      await trava.connect(); await trava.startTransaction();
      await trava.query('select 1 from pacientes where id = $1 for update', [p]);
      const rodadas = [novo().apagar(agora), novo().apagar(agora)];
      try {
        for (let i = 0; i < 200; i += 1) {
          const { n } = await um(`select count(*)::int n from pg_stat_activity where usename = 'anexos_eliminados_runtime' and wait_event_type = 'Lock'`);
          if (n === 2) break;
          await new Promise((resolver) => { setTimeout(resolver, 25); });
        }
      } finally { await trava.commitTransaction(); await trava.release(); }
      const resultados = await Promise.all(rodadas);
      expect(resultados.map(({ copias }) => copias).sort()).toEqual([0, 1]);
      for (const r of resultados) expect(r).toMatchObject({ falhas: 0, completa: true });
      expect(await tentativas()).toHaveLength(1);
      expect(await conferidaEm(p)).toEqual(agora);
    });

    it('R4-781-10: ficha que deixou de estar eliminada, ou que outro processo já conferiu, não recebe tentativa', async () => {
      for (const mudanca of [`status_ciclo_vida = 'ACTIVE', deleted_at = null`, 'anexos_conferidos_em = now()']) {
        const p = await ficha();
        listar.mockImplementation(async () => { await owner.query(`update pacientes set ${mudanca} where id = $1`, [p]); return [{ chave: copia(p), modificadoEm: velho }]; });
        await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 0, falhas: 0 });
      }
      expect(await tentativas()).toEqual([]);
    });

    it('R4-781-05: a cópia achada tem tipo próprio, que uma versão anterior não consome', async () => {
      const p = await ficha(), achada = copia(p);
      listar.mockResolvedValue([{ chave: achada, modificadoEm: velho }]);
      await novo().apagar(agora);
      expect((await tentativas()).map(({ tipo }) => tipo)).toEqual(['midia.copia.ficha_eliminada']);
      expect(EVENTO_COPIA_FICHA_ELIMINADA).toBe('midia.copia.ficha_eliminada');
      // O filtro que a versão anterior usa: só o tipo que ela conhece.
      expect(await owner.getRepository(OutboxEventoOrm).count({ where: { tenantId: a, tipo: EVENTO_CONFERIR_COPIA } })).toBe(0);
    });

    it('R4-781-05: com a rotina desligada, a cópia que ela achou espera; a tentativa de confirmação segue como sempre', async () => {
      const p = await ficha(), achada = copia(p), daConfirmacao = copia(p);
      listar.mockResolvedValue([{ chave: achada, modificadoEm: velho }]);
      await novo().apagar(agora);
      await owner.query(`insert into outbox_eventos(tenant_id,tipo,status,payload) values($1,$2,'pendente',$3)`, [a, EVENTO_CONFERIR_COPIA, JSON.stringify({ arquivoId: randomUUID(), bucket: 'bucket-teste', chaveObjeto: daConfirmacao })]);
      await owner.query(`update outbox_eventos set criado_em = now() - interval '25 hours'`);
      const versoes = jest.fn(async (_bucket: string, _chave: string) => undefined);
      const conferir = async () => {
        versoes.mockClear();
        await new ProcessadorCopiasAnexo(runtime, new ExecutorTenant(runtime), { excluirTodasAsVersoes: versoes } as unknown as ServicoArmazenamentoObjetos).conferirPendentes();
        return versoes.mock.calls.map(([, chave]) => chave);
      };
      const status = async () => (await tentativas()).find(({ payload }) => payload.chaveObjeto === achada)!.status;
      {
        for (const valor of [undefined, 'false', 'TRUE', '1']) {
          if (valor === undefined) delete process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA; else process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA = valor;
          expect(await conferir()).toEqual(valor === undefined ? [daConfirmacao] : []);
          expect(await status()).toBe('pendente');
        }
        // Nem o que já tinha sido reivindicado, falhado ou devolvido à conferência por Operações.
        for (const [estado, reivindicado] of [['processando', null], ['processando', horas(-24 * 9999)], ['falhou', horas(-24 * 9999)]] as const) {
          await owner.query(`update outbox_eventos set status=$1, reivindicado_em=$2 where payload ->> 'chaveObjeto' = $3`, [estado, reivindicado, achada]);
          expect(await conferir()).toEqual([]);
        }
        process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA = 'true';
        expect(await conferir()).toEqual([achada]);
        expect(await status()).toBe('processado');
      }
    });

    it('tentativa antiga já encerrada não esconde uma cópia que ainda está lá', async () => {
      const p = await ficha(), sobrou = copia(p);
      await anexo(p);
      await owner.query(`insert into outbox_eventos(tenant_id,tipo,status,payload) values($1,$2,'processado',$3)`, [a, EVENTO_CONFERIR_COPIA, JSON.stringify({ bucket: 'bucket-teste', chaveObjeto: sobrou })]);
      listar.mockResolvedValue([{ chave: sobrou, modificadoEm: velho }]);
      await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 1 });
    });

    it('a conferência feita vale mesmo quando o anexo só sai numa rodada seguinte', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const { id } = await anexo(await ficha());
      apagar.mockRejectedValueOnce(new Error('fora'));
      await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 0, falhas: 1 });
      await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 1, completa: true });
      expect(await linha(id)).toEqual(limpa);
      expect(listar).toHaveBeenCalledTimes(1);
    });

    it('listagem fora do ar: desiste da clínica depois de cinco falhas seguidas', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      for (let i = 0; i < 7; i += 1) await anexo(await ficha());
      listar.mockRejectedValue(new Error('fora'));
      await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 7, falhas: 5, completa: false });
      expect(listar).toHaveBeenCalledTimes(5);
    });

    it.each(['ACTIVE', 'DELETION_PENDING', 'RETENTION_HELD'])('não lista ficha %s', async (status) => {
      await anexo(await ficha(status), { status: 'confirmado', confirmado_em: anos(30) });
      await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 0, completa: true });
      expect(listar).not.toHaveBeenCalled();
    });

    it('sem a lista do storage, nada é registrado, a falha conta e a próxima rodada tenta de novo', async () => {
      const erro = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const p = await ficha('DELETED', suspensa);
      const { id } = await anexo(p, {}, suspensa);
      listar.mockRejectedValueOnce(new Error(`AccessDenied ${p}`));
      await expect(novo().apagar(agora)).resolves.toMatchObject({ apagados: 1, copias: 0, falhas: 1, completa: false });
      expect(await linha(id)).toEqual(limpa);
      expect(await conferidaEm(p)).toBeNull();
      expect(JSON.stringify(erro.mock.calls)).not.toContain(p);
      const orfa = copia(p, suspensa);
      listar.mockResolvedValue([{ chave: orfa, modificadoEm: velho }]);
      await expect(novo().apagar(agora)).resolves.toMatchObject({ copias: 1, completa: true });
      expect(await tentativas()).toEqual([{ tenant: suspensa, status: 'pendente', tipo: EVENTO_COPIA_FICHA_ELIMINADA, payload: { bucket: 'bucket-teste', chaveObjeto: orfa } }]);
    });
  });
});
