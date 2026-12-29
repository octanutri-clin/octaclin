import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { LimparDadosFichaEliminada1720000001093 } from '../../../infraestrutura/banco-dados/migracoes/1720000001093-LimparDadosFichaEliminada';
import { criarOpcoesTypeOrm } from '../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { DespachanteAcoesAutomacao } from '../../automacoes/aplicacao/despachante-acoes-automacao';
import { ProcessadorLembretesAcompanhamento } from '../../comunicacoes/aplicacao/processador-lembretes-acompanhamento';
import { ProcessadorNotificacoes } from '../../comunicacoes/aplicacao/processador-notificacoes';
import { ServicoComunicacoes } from '../../comunicacoes/aplicacao/servico-comunicacoes';
import { ServicoWebhookWhatsapp } from '../../comunicacoes/aplicacao/servico-webhook-whatsapp';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { ServicoCirculosPiloto } from '../../gamificacao/aplicacao/servico-circulos-piloto';
import { ServicoGamificacao } from '../../gamificacao/aplicacao/servico-gamificacao';
import { ServicoRetencaoPiloto } from '../../gamificacao/aplicacao/servico-retencao-piloto';
import { ContextoRascunhos318 } from '../../ia/aplicacao/contexto-rascunhos318';
import { ServicoIa } from '../../ia/aplicacao/servico-ia';
import { ServicoRascunhosClinicosIa } from '../../ia/aplicacao/servico-rascunhos-clinicos';
import { ConteudoRascunhos318, contextoSessao318 } from '../../ia/dominio/rascunhos-clinicos';
import { ServicoMateriais } from '../../materiais/aplicacao/servico-materiais';
import { ServicoOperacoes } from '../../operacoes/aplicacao/servico-operacoes';
import { eliminarDadosForaDoProntuario } from './eliminar-dados-ficha';
import { ServicoConvitesPaciente } from './servico-convites-paciente';
import { ServicoPerfilCadastroPaciente } from './servico-perfil-cadastro-paciente';
import { ServicoRecalculoPrioridadeAcompanhamento } from './servico-recalculo-prioridade-acompanhamento';
import { ServicoPacientes } from './servico-pacientes';

/**
 * CV-03 D2 a D8: a eliminação que chega a DELETED limpa os dados da ficha fora do prontuário, na mesma transação.
 * Schema real (todas as migrations) em PostgreSQL descartável, com a role de runtime sob RLS. Só dados sintéticos.
 */
const executar = process.env.RLS_TESTCONTAINERS === 'true';
(executar ? describe : describe.skip)('Limpeza dos dados da ficha eliminada (PostgreSQL descartável)', () => {
  let container: StartedTestContainer | undefined;
  let owner: DataSource;
  let runtime: DataSource;
  let executor: ExecutorTenant;
  let servico: ServicoPacientes;
  let clinicaA: Clinica;
  let clinicaB: Clinica;
  const envAntes = { ...process.env };
  jest.setTimeout(240_000);

  interface Clinica { tenantId: string; usuarioId: string; profissionalId: string; usuario: UsuarioAutenticado; canalId: string }
  interface Ficha { id: string; contaId: string; circuloId: string; postId: string; comentarioId: string; colega: string }

  const um = async (sql: string, parametros: unknown[] = []) => (await owner.query(sql, parametros))[0];
  const bytes = (texto: string) => Buffer.from(texto);

  beforeAll(async () => {
    for (const nome of ['DATABASE_URL', 'BANCO_HOST', 'BANCO_PORTA', 'BANCO_USUARIO', 'BANCO_SENHA', 'BANCO_NOME', 'BANCO_SSL', 'BANCO_EXECUTAR_MIGRACOES']) delete process.env[nome];
    container = await new GenericContainer('timescale/timescaledb-ha:pg15')
      .withEnvironment({ POSTGRES_USER: 'octaclin', POSTGRES_PASSWORD: 'octaclin_testcontainers', POSTGRES_DB: 'limpeza_ficha_sintetica' })
      .withExposedPorts(5432)
      .withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2))
      .start();
    const opcoes = {
      ...criarOpcoesTypeOrm(), type: 'postgres', host: container.getHost(), port: container.getMappedPort(5432),
      username: 'octaclin', password: 'octaclin_testcontainers', database: 'limpeza_ficha_sintetica', ssl: false,
      synchronize: false, logging: false, migrationsRun: false
    } as DataSourceOptions;
    owner = await new DataSource(opcoes).initialize();
    await owner.runMigrations();
    await owner.query(`create role limpeza_runtime with login password 'limpeza_runtime_sintetica' nosuperuser nocreatedb nocreaterole nobypassrls;
      grant usage on schema public to limpeza_runtime; grant select,insert,update,delete on all tables in schema public to limpeza_runtime;`);
    runtime = await new DataSource({ ...opcoes, username: 'limpeza_runtime', password: 'limpeza_runtime_sintetica' } as DataSourceOptions).initialize();
    executor = new ExecutorTenant(runtime);
    servico = new ServicoPacientes(executor, new CriptografiaDadosSensiveis(), {} as never);
    clinicaA = await criarClinica();
    clinicaB = await criarClinica();
  });

  afterAll(async () => {
    try { await runtime?.destroy(); } finally {
      try { await owner?.destroy(); } finally { await container?.stop(); process.env = envAntes; }
    }
  });

  async function criarConta(tenantId: string, papel: UsuarioAutenticado['papel']): Promise<string> {
    return (await um(`insert into usuarios(tenant_id,email_hash,email_criptografado,senha_hash,role) values($1,$2,$3,'sintetica',$4) returning id`,
      [tenantId, randomUUID(), bytes('email-sintetico'), papel])).id;
  }

  async function criarClinica(): Promise<Clinica> {
    const tenantId = (await um(`insert into tenants(nome,slug) values('Clinica sintetica',$1) returning id`, [randomUUID()])).id;
    const usuarioId = await criarConta(tenantId, 'Professional');
    const profissionalId = (await um('insert into profissionais(tenant_id,usuario_id,nome_criptografado) values($1,$2,$3) returning id',
      [tenantId, usuarioId, new CriptografiaDadosSensiveis().criptografar('Profissional sintetico')])).id;
    const canalId = (await um(`insert into canais_notificacao(tenant_id,tipo,nome,configuracao) values($1,'whatsapp','Canal sintetico','{}') returning id`,
      [tenantId])).id;
    return { tenantId, usuarioId, profissionalId, canalId,
      usuario: { tenantId, usuarioId, papel: 'Professional', emailHash: '', permissoes: ['pacientes.ler', 'pacientes.gerenciar'] } };
  }

  async function criarPaciente(c: Clinica): Promise<{ id: string; contaId: string }> {
    const contaId = await criarConta(c.tenantId, 'Patient');
    const id = (await um('insert into pacientes(tenant_id,usuario_id,profissional_responsavel_id,nome_criptografado) values($1,$2,$3,$4) returning id',
      [c.tenantId, contaId, c.profissionalId, bytes('paciente-sintetico')])).id;
    return { id, contaId };
  }

  /** Uma linha em cada tabela de D2 a D8. O colega é outro paciente do mesmo círculo e não pode perder nada. */
  async function semear(c: Clinica, hold = false): Promise<Ficha> {
    const { id, contaId } = await criarPaciente(c);
    const colega = await criarPaciente(c);
    const t = c.tenantId;
    const midia = (await um(`insert into arquivos_midia(tenant_id,paciente_id,tipo,bucket,chave_objeto,mime_type,tamanho_bytes,status,categoria)
      values($1,$2,'imagem','sintetico',$3,'image/png',1,'pendente','temporario') returning id`, [t, id, randomUUID()])).id;
    const material = (await um(`insert into materiais_educativos(tenant_id,criado_por_usuario_id,titulo,tipo) values($1,$2,'Material sintetico','texto') returning id`, [t, c.usuarioId])).id;
    const receita = (await um(`insert into receitas_nutricionais(tenant_id,origem,tipo,profissional_id,nome_criptografado,conteudo_criptografado,total_itens,criado_por_usuario_id)
      values($1,'pessoal','receita',$2,$3,$3,1,$4) returning id`, [t, c.profissionalId, bytes('receita-sintetica'), c.usuarioId])).id;
    const badge = (await um(`insert into badges(tenant_id,nome,icone_svg,regra_conquista) values($1,'Marco sintetico','x','{}') returning id`, [t])).id;
    const badgeLegado = (await um(`insert into badges(tenant_id,nome,icone_svg,regra_conquista) values($1,'Marco legado','x','{}') returning id`, [t])).id;
    const desafio = (await um(`insert into desafios(tenant_id,profissional_id,titulo,regra_pontuacao,inicia_em,termina_em) values($1,$2,'Desafio sintetico','{}',now(),now()) returning id`, [t, c.profissionalId])).id;
    const circuloId = (await um(`insert into circulos_pacientes(tenant_id,profissional_id,nome,objetivo,privado,modelo_versao,snapshot_criptografado) values($1,$2,'Circulo','Sintetico',true,317,$3) returning id`,
      [t, c.profissionalId, bytes('circulo')])).id;
    const circuloLegado = (await um(`insert into circulos_pacientes(tenant_id,profissional_id,nome,objetivo,privado) values($1,$2,'Circulo legado','Sintetico',true) returning id`, [t, c.profissionalId])).id;

    let postId = '';
    let comentarioId = '';
    for (const [paciente, conta, dono] of [[colega.id, colega.contaId, false], [id, contaId, true]] as const) {
      // D2 e D3
      await owner.query('insert into pacientes_perfis(paciente_id,tenant_id,identificacao_criptografada) values($1,$2,$3)', [paciente, t, bytes('perfil')]);
      await owner.query(`insert into prioridades_acompanhamento_paciente(tenant_id,paciente_id,score,faixa,fatores,versao_formula,calculado_em) values($1,$2,10,'baixa','[]','v1',now())`, [t, paciente]);
      await owner.query(`insert into prioridades_acompanhamento_historico(tenant_id,paciente_id,tipo_evento,score,faixa,versao_formula,fatores) values($1,$2,'calculo',10,'baixa','v1','[]')`, [t, paciente]);
      await owner.query(`insert into acompanhamento_tarefas(tenant_id,paciente_id,profissional_id,titulo_criptografado,categoria,prioridade,status) values($1,$2,$3,$4,'meta','media','aberta')`, [t, paciente, c.usuarioId, bytes('tarefa')]);
      await owner.query(`insert into ai_sentiment_analysis(tenant_id,paciente_id,modelo,ansiedade_score,frustracao_score,motivacao_score,confusao_score) values($1,$2,'sintetico',1,1,1,1)`, [t, paciente]);
      await owner.query(`insert into food_recognition_cache(tenant_id,paciente_id,arquivo_midia_id,provedor,imagem_hash,alimentos_detectados) values($1,$2,$3,'sintetico',$4,'[]')`, [t, paciente, midia, randomUUID()]);
      // Pedidos à IA: a confirmação aponta para a geração.
      const geracao = randomUUID();
      await owner.query(`insert into comandos_ia318(tenant_id,usuario_id,chave,paciente_id,acao,estado,fingerprint_criptografado) values($1,$2,$3,$4,'gerar','retornado',$5)`, [t, c.usuarioId, geracao, paciente, bytes('pedido')]);
      await owner.query(`insert into comandos_ia318(tenant_id,usuario_id,chave,paciente_id,acao,estado,fingerprint_criptografado,geracao_chave) values($1,$2,$3,$4,'confirmar','confirmado',$5,$6)`, [t, c.usuarioId, randomUUID(), paciente, bytes('pedido'), geracao]);
      // D4
      await owner.query(`insert into notificacoes(tenant_id,usuario_id,tipo,paciente_id,recurso_tipo,recurso_id) values($1,$2,'mensagem_recebida',$3,'sintetico',$4)`, [t, c.usuarioId, paciente, randomUUID()]);
      await owner.query(`insert into envios_material_paciente(tenant_id,paciente_id,material_id,enviado_por_usuario_id,observacao_criptografada,status) values($1,$2,$3,$4,$5,'enviado')`, [t, paciente, material, c.usuarioId, bytes('observacao')]);
      await owner.query('insert into preferencias_compartilhamento_receita(tenant_id,paciente_id) values($1,$2)', [t, paciente]);
      await owner.query('insert into subscriptions_push_paciente(tenant_id,paciente_id,usuario_id,endpoint_hash,endpoint_criptografado) values($1,$2,$3,$4,$5)', [t, paciente, conta, randomUUID().replace(/-/g, '').repeat(2), bytes('endpoint')]);
      const envio = (await um(`insert into compartilhamentos_receita_nutricional(tenant_id,receita_id,idempotencia,paciente_id,enviado_por_usuario_id,versao_origem,snapshot_criptografado,status) values($1,$2,$3,$4,$5,1,$6,'ativo') returning id`,
        [t, receita, randomUUID(), paciente, c.usuarioId, bytes('snapshot')])).id;
      await owner.query(`insert into entregas_compartilhamento_receita(tenant_id,compartilhamento_id,canal,status,agendado_para,idempotencia) values($1,$2,'email','enviado',now(),$3)`, [t, envio, randomUUID()]);
      // D5
      const conquista = (await um(`insert into paciente_badges(tenant_id,paciente_id,badge_id,modelo_versao,autor_usuario_id,profissional_id,snapshot_criptografado) values($1,$2,$3,317,$4,$5,$6) returning id`,
        [t, paciente, badge, c.usuarioId, c.profissionalId, bytes('medalha')])).id;
      await owner.query('insert into paciente_badges(tenant_id,paciente_id,badge_id) values($1,$2,$3)', [t, paciente, badgeLegado]);
      await owner.query(`insert into consentimentos_conquistas(tenant_id,paciente_id,conquista_id,usuario_id,geracao,termo_versao) values($1,$2,$3,$4,1,'v1')`, [t, paciente, conquista, conta]);
      await owner.query(`insert into participacoes_desafio(tenant_id,desafio_id,paciente_id,pontos,progresso) values($1,$2,$3,1,'{}')`, [t, desafio, paciente]);
      await owner.query(`insert into membros_circulo(tenant_id,circulo_id,paciente_id,estado_piloto,usuario_aceite_id,termo_versao,aceito_em,nome_criptografado) values($1,$2,$3,'ativo',$4,'v1',now(),$5)`, [t, circuloId, paciente, conta, bytes('apelido')]);
      await owner.query('insert into membros_circulo(tenant_id,circulo_id,paciente_id) values($1,$2,$3)', [t, circuloLegado, paciente]);
      // D6
      await mensagem(c, paciente, { status: 'enviado', payload: { destino: '+55 (11) 99999-4321', evento: 'agenda.consulta.lembrete', idExterno: 'wamid.sintetico', resultadoEnvio: { idExterno: `wamid.${paciente}` } } });
      // D7
      const post = (await um(`insert into posts_comunidade(tenant_id,circulo_id,paciente_id,conteudo,status,modelo_versao,autor_usuario_id,geracao_membro,conteudo_criptografado) values($1,$2,$3,'Conteudo privado','publicado',317,$4,1,$5) returning id`,
        [t, circuloId, paciente, conta, bytes('post')])).id;
      const legado = (await um(`insert into posts_comunidade(tenant_id,circulo_id,paciente_id,conteudo,status) values($1,$2,$3,'Texto legado em claro','publicado') returning id`, [t, circuloLegado, paciente])).id;
      await owner.query(`insert into moderacoes_post(tenant_id,post_id,status,motivos) values($1,$2,'aprovado','[]')`, [t, legado]);
      const comentario = (await um(`insert into comentarios_comunidade(tenant_id,circulo_id,post_id,paciente_id,autor_usuario_id,geracao_membro,conteudo_criptografado) values($1,$2,$3,$4,$5,1,$6) returning id`,
        [t, circuloId, post, paciente, conta, bytes('comentario')])).id;
      await owner.query('insert into revisoes_publicacao(tenant_id,circulo_id,post_id,versao,conteudo_criptografado) values($1,$2,$3,1,$4)', [t, circuloId, post, bytes('versao-antiga')]);
      await owner.query('insert into revisoes_publicacao(tenant_id,circulo_id,post_id,comentario_id,versao,conteudo_criptografado) values($1,$2,$3,$4,1,$5)', [t, circuloId, post, comentario, bytes('versao-antiga')]);
      await owner.query('insert into curtidas_comunidade(tenant_id,circulo_id,post_id,paciente_id,geracao_membro) values($1,$2,$3,$4,1)', [t, circuloId, post, paciente]);
      await owner.query(`insert into comandos_gamificacao(tenant_id,usuario_id,chave,acao,fingerprint_criptografado,resultado_criptografado) values($1,$2,$3,'conteudo.publicar',$4,$4)`, [t, conta, randomUUID(), bytes('copia-do-texto')]);
      // D8
      await owner.query('insert into acompanhantes(tenant_id,paciente_id,nome_criptografado,contato_criptografado,pin_hash) values($1,$2,$3,$3,$4)', [t, paciente, bytes('acompanhante'), 'pin-sintetico']);
      await owner.query(`insert into convites_paciente_acesso(tenant_id,paciente_id,usuario_id,criado_por_usuario_id,email_hash,email_criptografado,token_hash,status,expira_em,payload)
        values($1,$2,$3,$4,'hash-email',$5,$6,'pendente',now()+interval '1 day','{"canal":"link"}')`, [t, paciente, conta, c.usuarioId, bytes('email'), randomUUID()]);
      if (dono) { postId = post; comentarioId = comentario; }
      else {
        // O paciente a eliminar comenta, curte e denuncia o post do colega.
        colegaPost = post;
      }
    }
    // Colega interage com o post do paciente; o paciente interage com o post do colega.
    const comentarioColega = (await um(`insert into comentarios_comunidade(tenant_id,circulo_id,post_id,paciente_id,autor_usuario_id,geracao_membro,conteudo_criptografado) values($1,$2,$3,$4,$5,1,$6) returning id`,
      [t, circuloId, postId, colega.id, colega.contaId, bytes('comentario-do-colega')])).id;
    await owner.query('insert into curtidas_comunidade(tenant_id,circulo_id,post_id,comentario_id,paciente_id,geracao_membro) values($1,$2,$3,$4,$5,1)', [t, circuloId, postId, comentarioColega, colega.id]);
    const comentarioNoColega = (await um(`insert into comentarios_comunidade(tenant_id,circulo_id,post_id,paciente_id,autor_usuario_id,geracao_membro,conteudo_criptografado) values($1,$2,$3,$4,$5,1,$6) returning id`,
      [t, circuloId, colegaPost, id, contaId, bytes('comentario-no-colega')])).id;
    await owner.query('insert into curtidas_comunidade(tenant_id,circulo_id,post_id,comentario_id,paciente_id,geracao_membro) values($1,$2,$3,$4,$5,1)', [t, circuloId, colegaPost, comentarioNoColega, colega.id]);
    // Três denúncias: a que ele fez, a que o colega fez contra ele e a do colega contra terceiro (o próprio colega).
    const denunciar = (post: string, comentario: string | null, autor: string, retido: boolean) => owner.query(
      `insert into denuncias_comunidade(tenant_id,circulo_id,post_id,comentario_id,paciente_id,evidencia_criptografada,decisao_criptografada,hold_ate,hold_justificativa_criptografada,hold_autor_usuario_id)
       values($1,$2,$3,$4,$5,$6,$6,$7,$8,$9)`,
      [t, circuloId, post, comentario, autor, bytes('evidencia'), retido ? new Date(Date.now() + 86_400_000) : null, retido ? bytes('justificativa') : null, retido ? c.usuarioId : null]);
    await denunciar(colegaPost, null, id, false);
    await denunciar(postId, comentarioId, colega.id, hold);
    await denunciar(colegaPost, null, colega.id, false);
    return { id, contaId, circuloId, postId, comentarioId, colega: colega.id };
  }
  let colegaPost = '';

  async function mensagem(c: Clinica, paciente: string, dados: { status: string; payload: Record<string, unknown>; erro?: string }): Promise<string> {
    return (await um(`insert into mensagens_notificacao(tenant_id,paciente_id,canal_id,status,payload,conteudo_criptografado,erro,enviado_em,status_entrega_whatsapp,chave_idempotencia)
      values($1,$2,$3,$4,$5,$6,$7,'2026-01-02T03:04:05Z','read',$8) returning id`,
    [c.tenantId, paciente, c.canalId, dados.status, dados.payload, bytes('texto-da-mensagem'), dados.erro ?? null, randomUUID()])).id;
  }

  const APAGADAS = [
    'pacientes_perfis', 'prioridades_acompanhamento_paciente', 'prioridades_acompanhamento_historico', 'acompanhamento_tarefas',
    'ai_sentiment_analysis', 'comandos_ia318', 'food_recognition_cache', 'notificacoes', 'envios_material_paciente', 'preferencias_compartilhamento_receita',
    'subscriptions_push_paciente', 'compartilhamentos_receita_nutricional', 'paciente_badges', 'consentimentos_conquistas',
    'participacoes_desafio', 'curtidas_comunidade', 'acompanhantes'
  ];
  const DEMAIS = ['membros_circulo', 'posts_comunidade', 'comentarios_comunidade', 'denuncias_comunidade', 'mensagens_notificacao', 'convites_paciente_acesso'];

  /** Retrato de todas as linhas de uma ficha, para provar que nada mudou. */
  async function retrato(paciente: string): Promise<Record<string, unknown[]>> {
    const linhas: Record<string, unknown[]> = {};
    for (const tabela of [...APAGADAS, ...DEMAIS]) {
      linhas[tabela] = (await owner.query(`select to_jsonb(x) as linha from ${tabela} x where paciente_id=$1 order by to_jsonb(x)::text`, [paciente])).map((r: { linha: unknown }) => r.linha);
    }
    return linhas;
  }
  const contar = (tabela: string, paciente: string) => um(`select count(*)::int as n from ${tabela} where paciente_id=$1`, [paciente]).then((r) => r.n as number);
  const eliminar = (c: Clinica, id: string) => servico.solicitarEliminacaoDadosLgpd(c.tenantId, id, c.usuario);

  it('apaga D2 a D5 e D8, sem tocar no colega do mesmo círculo nem em outra clínica', async () => {
    const alvo = await semear(clinicaA);
    const vizinha = await semear(clinicaB);
    const colegaAntes = await retrato(alvo.colega);
    const vizinhaAntes = await retrato(vizinha.id);
    for (const tabela of APAGADAS) expect([tabela, await contar(tabela, alvo.id)]).not.toEqual([tabela, 0]);

    await expect(eliminar(clinicaA, alvo.id)).resolves.toMatchObject({ status: 'DELETED' });

    for (const tabela of APAGADAS) expect([tabela, await contar(tabela, alvo.id)]).toEqual([tabela, 0]);
    expect(await um(`select count(*)::int as n from entregas_compartilhamento_receita e where tenant_id=$1
      and not exists(select 1 from compartilhamentos_receita_nutricional c where c.id=e.compartilhamento_id)`, [clinicaA.tenantId])).toEqual({ n: 0 });
    const convites = await owner.query('select * from convites_paciente_acesso where paciente_id=$1', [alvo.id]);
    expect(convites).toHaveLength(1);
    expect(convites[0]).toMatchObject({ status: 'revogado', payload: {}, criado_por_usuario_id: clinicaA.usuarioId });
    expect(convites[0].revogado_em).toBeInstanceOf(Date);
    expect(convites[0].email_hash).toMatch(/^eliminado:/);
    expect(convites[0].token_hash).toMatch(/^eliminado:/);
    expect(convites[0].email_criptografado.equals(bytes('email'))).toBe(false);

    const colegaDepois = await retrato(alvo.colega);
    // O colega só perde a curtida no comentário apagado e o comentário dele no post apagado fica oculto (regra do piloto).
    const semComunidade = ({ curtidas_comunidade: _c, comentarios_comunidade: _m, denuncias_comunidade: _d, ...resto }: Record<string, unknown[]>) => resto;
    expect(semComunidade(colegaDepois)).toEqual(semComunidade(colegaAntes));
    expect(await retrato(vizinha.id)).toEqual(vizinhaAntes);
    expect(await um('select fingerprint_criptografado as f, resultado_criptografado as r, expirado_em is not null as e from comandos_gamificacao where usuario_id=$1', [alvo.contaId])).toEqual({ f: null, r: null, e: true });
    expect(await um('select count(*)::int as n from comandos_gamificacao where tenant_id=$1 and expirado_em is null', [clinicaB.tenantId])).toEqual({ n: 2 });
  });

  it('pedido à IA sai; a evolução confirmada e a origem dela ficam com o prontuário', async () => {
    const { id } = await criarPaciente(clinicaA);
    const t = clinicaA.tenantId;
    const evolucao = (await um(`insert into evolucoes_clinicas(tenant_id,paciente_id,autor_usuario_id,titulo_criptografado,conteudo_criptografado,criado_em,atualizado_em) values($1,$2,$3,$4,$4,'2001-01-01','2001-01-01') returning id`,
      [t, id, clinicaA.usuarioId, bytes('evolucao')])).id;
    await owner.query('insert into proveniencias_ia318(tenant_id,paciente_id,evolucao_id,snapshot_criptografado) values($1,$2,$3,$4)', [t, id, evolucao, bytes('origem')]);
    const geracao = randomUUID();
    await owner.query(`insert into comandos_ia318(tenant_id,usuario_id,chave,paciente_id,acao,estado,fingerprint_criptografado) values($1,$2,$3,$4,'gerar','retornado',$5)`, [t, clinicaA.usuarioId, geracao, id, bytes('pedido')]);
    await owner.query(`insert into comandos_ia318(tenant_id,usuario_id,chave,paciente_id,acao,estado,fingerprint_criptografado,geracao_chave,resultado_id) values($1,$2,$3,$4,'confirmar','confirmado',$5,$6,$7)`,
      [t, clinicaA.usuarioId, randomUUID(), id, bytes('pedido'), geracao, evolucao]);

    await eliminar(clinicaA, id);

    expect((await um('select status_ciclo_vida from pacientes where id=$1', [id])).status_ciclo_vida).toBe('DELETED');
    expect([await contar('comandos_ia318', id), await contar('evolucoes_clinicas', id), await contar('proveniencias_ia318', id)]).toEqual([0, 1, 1]);
  });

  describe('R4-755-01: eliminar a ficha não devolve a cota nem a reserva da IA', () => {
    const modelo = { id: 'sintetico', versao: 'v1', nome: 'Sintetico', padrao: true, maxOutputTokens: 512, precoEntradaMilhaoUsd: 0, precoSaidaMilhaoUsd: 0, precoEm: '2026-10-13' };
    const resposta = { itens: [{ texto: 'Sem consulta anterior.', refs: ['F1'] }], limitacoes: [] };
    const operacaoAntes = process.env.IA_RASCUNHOS_OPERACAO_APROVADA;
    const provider = { gerar: jest.fn(async () => resposta) };
    let clinica: Clinica, gerar: (paciente: string) => Promise<unknown>;

    beforeEach(async () => {
      process.env.IA_RASCUNHOS_OPERACAO_APROVADA = 'true';
      clinica = await criarClinica();
      const cripto = new CriptografiaDadosSensiveis();
      const base = new ContextoRascunhos318(executor, new ConteudoRascunhos318(cripto), true, [modelo]);
      const usuario: UsuarioAutenticado = { ...clinica.usuario, permissoes: ['ia.executar', 'pacientes.gerenciar'] };
      const gestor: UsuarioAutenticado = { tenantId: clinica.tenantId, usuarioId: await criarConta(clinica.tenantId, 'Client'), papel: 'Client', emailHash: '', permissoes: ['cliente.configuracoes.gerenciar'] };
      await base.configurar(gestor, { contextoSessao: contextoSessao318(gestor), habilitada: true, versaoEsperada: 0 });
      await base.definirCredencial(usuario, { chave: 'credencial-sintetica', contextoSessao: contextoSessao318(usuario), versaoEsperada: 0 });
      const ia = new ServicoRascunhosClinicosIa(base, provider as never, cripto);
      gerar = (paciente) => ia.gerar(usuario, paciente, {
        contextoSessao: contextoSessao318(usuario), chaveComando: randomUUID(), modeloId: modelo.id, selecoes: [{ tipo: 'preparacao', id: 'resumo' }]
      }, 'pre_consulta');
    });
    afterAll(() => {
      if (operacaoAntes === undefined) delete process.env.IA_RASCUNHOS_OPERACAO_APROVADA;
      else process.env.IA_RASCUNHOS_OPERACAO_APROVADA = operacaoAntes;
    });
    const passar = async (minutos: number) => {
      await owner.query('alter table user_action_logs disable trigger trg_trilha_auditoria_append_only');
      await owner.query(`update user_action_logs set criado_em = criado_em - make_interval(mins => $2) where tenant_id=$1`, [clinica.tenantId, minutos]);
      await owner.query('alter table user_action_logs enable always trigger trg_trilha_auditoria_append_only');
      await owner.query(`update comandos_ia318 set criado_em = criado_em - make_interval(mins => $2) where tenant_id=$1`, [clinica.tenantId, minutos]);
    };

    it('com o fornecedor ainda respondendo, a segunda ficha espera a reserva vencer', async () => {
      const [primeira, segunda] = [await criarPaciente(clinica), await criarPaciente(clinica)];
      let chegou!: () => void, responder!: () => void;
      const noFornecedor = new Promise<void>((resolver) => { chegou = resolver; });
      provider.gerar.mockImplementationOnce(async () => { chegou(); await new Promise<void>((resolver) => { responder = resolver; }); return resposta; });
      const emAndamento = gerar(primeira.id).then(() => 'gerou', () => 'recusou');
      await noFornecedor;
      // Antes da eliminação a reserva já segura: o pedido em andamento não conta como terminado.
      await expect(gerar(segunda.id)).rejects.toThrow('Limite');
      await eliminar(clinica, primeira.id);
      expect(await contar('comandos_ia318', primeira.id)).toBe(0);

      const chamadas = provider.gerar.mock.calls.length;
      await expect(gerar(segunda.id)).rejects.toThrow('Limite');
      expect(provider.gerar.mock.calls.length).toBe(chamadas);
      responder();
      expect(await emAndamento).toBe('recusou');

      await passar(3);
      await expect(gerar(segunda.id)).resolves.toMatchObject({ modalidade: 'pre_consulta' });
    });

    it('as gerações da ficha eliminada continuam contando na janela de 15 minutos', async () => {
      const [primeira, segunda] = [await criarPaciente(clinica), await criarPaciente(clinica)];
      for (let i = 0; i < 5; i += 1) await gerar(primeira.id);
      await eliminar(clinica, primeira.id);
      await passar(3);
      await expect(gerar(segunda.id)).rejects.toThrow('Limite');
      await passar(13);
      await expect(gerar(segunda.id)).resolves.toMatchObject({ modalidade: 'pre_consulta' });
    });
  });

  it('D6: a mensagem perde texto, destino e rastro do provedor e guarda data, canal, status e destino mascarado', async () => {
    const alvo = await semear(clinicaA);
    const casos: Array<[string, Record<string, unknown>, string | undefined]> = [
      ['enviado', { destino: 'Helena@Example.test' }, 'h***@e***.test'],
      ['recebido', { direcao: 'recebida', remetente: '5511988887777' }, '***7777'],
      ['falhou', { destino: 'Maria Sintetica 12345678' }, '***'],
      ['falhou', { destino: '1234567' }, '***'],
      ['pendente', { evento: 'Texto livre com nome' }, undefined],
      ['processando', { contato: '11 3333-2222' }, '***2222']
    ];
    const ids: string[] = [];
    for (const [status, payload] of casos) ids.push(await mensagem(clinicaA, alvo.id, { status, payload: { ...payload, nomePaciente: 'Nome sintetico' }, erro: 'falha para Nome sintetico' }));

    await eliminar(clinicaA, alvo.id);

    for (const [indice, [status, , mascara]] of casos.entries()) {
      const linha = await um('select * from mensagens_notificacao where id=$1', [ids[indice]]);
      const interrompida = status === 'pendente' || status === 'processando';
      expect(linha).toMatchObject({
        conteudo_criptografado: null, canal_id: clinicaA.canalId, status: interrompida ? 'cancelado' : status,
        erro: interrompida ? 'ficha_indisponivel' : null, status_entrega_whatsapp: 'read', enviado_em: new Date('2026-01-02T03:04:05Z')
      });
      expect(linha.payload).toEqual({
        conteudoEliminado: true, ...(mascara ? { destinoMascarado: mascara } : {}), ...(indice === 1 ? { direcao: 'recebida' } : {})
      });
    }
    const semeada = await um(`select payload from mensagens_notificacao where paciente_id=$1 and payload->>'evento' is not null`, [alvo.id]);
    expect(semeada.payload).toEqual({ conteudoEliminado: true, evento: 'agenda.consulta.lembrete', destinoMascarado: '***4321' });
  });

  it('D7: publicações somem; o que uma denúncia ou o comentário de outra pessoa ainda referencia fica sem texto e sem nome', async () => {
    const alvo = await semear(clinicaA);
    await eliminar(clinicaA, alvo.id);

    // O post do paciente tem denúncia no comentário dele e comentário do colega: sobra o esqueleto.
    expect(await owner.query('select id, conteudo, conteudo_criptografado, status, modelo_versao from posts_comunidade where paciente_id=$1', [alvo.id]))
      .toEqual([{ id: alvo.postId, conteudo: '', conteudo_criptografado: null, status: 'excluido', modelo_versao: 317 }]);
    // Do comentário no post do colega não sobra nada: ninguém o denunciou.
    expect(await owner.query('select id, conteudo_criptografado, estado from comentarios_comunidade where paciente_id=$1', [alvo.id]))
      .toEqual([{ id: alvo.comentarioId, conteudo_criptografado: null, estado: 'excluido' }]);
    expect(await owner.query('select nome_criptografado, estado_piloto from membros_circulo where paciente_id=$1', [alvo.id]))
      .toEqual([{ nome_criptografado: null, estado_piloto: 'revogado' }]);
    expect(await um(`select count(*)::int as n from revisoes_publicacao where post_id=$1`, [alvo.postId])).toEqual({ n: 0 });
    expect(await um(`select count(*)::int as n from moderacoes_post where tenant_id=$1 and not exists(select 1 from posts_comunidade p where p.id=post_id)`, [clinicaA.tenantId])).toEqual({ n: 0 });

    // Trilha de moderação: a linha da denúncia fica, sem evidência. A denúncia entre terceiros continua inteira.
    const denuncias = await owner.query('select paciente_id, comentario_id, evidencia_criptografada as evidencia, decisao_criptografada as decisao from denuncias_comunidade where circulo_id=$1 order by evidencia_criptografada nulls first', [alvo.circuloId]);
    expect(denuncias).toHaveLength(3);
    expect(denuncias.filter((d: { evidencia: Buffer | null }) => d.evidencia === null).map((d: { paciente_id: string; decisao: Buffer | null }) => [d.paciente_id, d.decisao]).sort())
      .toEqual([[alvo.id, null], [alvo.colega, null]].sort());
    expect(denuncias[2]).toMatchObject({ paciente_id: alvo.colega, comentario_id: null, evidencia: bytes('evidencia'), decisao: bytes('evidencia') });

    // O conteúdo do colega permanece: comentário oculto pela regra do piloto, post intacto.
    expect(await owner.query('select estado, conteudo_criptografado from comentarios_comunidade where post_id=$1 and paciente_id=$2', [alvo.postId, alvo.colega]))
      .toEqual([{ estado: 'oculto', conteudo_criptografado: bytes('comentario-do-colega') }]);
    expect(await um('select status, conteudo_criptografado from posts_comunidade where paciente_id=$1 and modelo_versao=317', [alvo.colega]))
      .toEqual({ status: 'publicado', conteudo_criptografado: bytes('post') });
  });

  it('D7: a rotina de retenção remove os esqueletos quando a denúncia e o comentário alheio vencem', async () => {
    const alvo = await semear(clinicaA);
    await eliminar(clinicaA, alvo.id);
    const retencao = new ServicoRetencaoPiloto(executor, { perfis: async () => new Map(), ocultarAutor: ServicoCirculosPiloto.prototype.ocultarAutor } as never);
    await retencao.limparTenant(clinicaA.tenantId);
    expect(await contar('posts_comunidade', alvo.id)).toBe(1);
    await owner.query(`update denuncias_comunidade set eliminar_em=now()-interval '1 second' where circulo_id=$1`, [alvo.circuloId]);
    await owner.query(`update comentarios_comunidade set eliminar_em=now()-interval '1 second' where post_id=$1`, [alvo.postId]);
    await retencao.limparTenant(clinicaA.tenantId);
    await retencao.limparTenant(clinicaA.tenantId);
    for (const tabela of ['posts_comunidade', 'comentarios_comunidade', 'denuncias_comunidade', 'membros_circulo']) expect([tabela, await contar(tabela, alvo.id)]).toEqual([tabela, 0]);
  });

  it('D7: exceção legal vigente preserva só a evidência da denúncia', async () => {
    const alvo = await semear(clinicaA, true);
    await eliminar(clinicaA, alvo.id);
    const retida = await um('select evidencia_criptografada as e, hold_justificativa_criptografada as j, hold_ate is not null as h, decisao_criptografada as d from denuncias_comunidade where comentario_id=$1', [alvo.comentarioId]);
    expect(retida).toEqual({ e: bytes('evidencia'), j: bytes('justificativa'), h: true, d: null });
    expect(await um('select conteudo_criptografado as c from comentarios_comunidade where id=$1', [alvo.comentarioId])).toEqual({ c: null });
  });

  it('guarda vigente (RETENTION_HELD) não apaga nenhum desses dados', async () => {
    const alvo = await semear(clinicaA);
    await owner.query(`insert into evolucoes_clinicas(tenant_id,paciente_id,autor_usuario_id,titulo,conteudo_criptografado) values($1,$2,$3,'Registro sintetico',$4)`, [clinicaA.tenantId, alvo.id, clinicaA.usuarioId, bytes('evolucao')]);
    const antes = await retrato(alvo.id);
    await expect(eliminar(clinicaA, alvo.id)).resolves.toMatchObject({ status: 'RETENTION_HELD' });
    const depois = await retrato(alvo.id);
    // A comunidade já era ocultada (sem apagar) na saída do paciente; o resto fica idêntico.
    for (const tabela of [...APAGADAS, ...DEMAIS]) if (!/circulo|comunidade|badges|conquistas/.test(tabela)) expect([tabela, depois[tabela]]).toEqual([tabela, antes[tabela]]);
    expect(await um('select conteudo_criptografado as c from posts_comunidade where id=$1', [alvo.postId])).toEqual({ c: bytes('post') });
    expect(await contar('paciente_badges', alvo.id)).toBe(2);
  });

  it('falha no meio da limpeza desfaz a eliminação inteira', async () => {
    const alvo = await semear(clinicaA);
    const antes = await retrato(alvo.id);
    await owner.query(`create function falha_sintetica() returns trigger language plpgsql as $$ begin if old.paciente_id='${alvo.id}' then raise exception 'falha sintetica'; end if; return old; end $$;
      create trigger trg_falha_sintetica before delete on acompanhantes for each row execute function falha_sintetica();`);
    try {
      await expect(eliminar(clinicaA, alvo.id)).rejects.toThrow('falha sintetica');
    } finally {
      await owner.query('drop trigger trg_falha_sintetica on acompanhantes; drop function falha_sintetica();');
    }
    expect(await retrato(alvo.id)).toEqual(antes);
    expect(await um('select status_ciclo_vida as s from pacientes where id=$1', [alvo.id])).toEqual({ s: 'ACTIVE' });
    expect(await um('select count(*)::int as n from tombstones_exclusao_lgpd where registro_id=$1', [alvo.id])).toEqual({ n: 0 });
  });

  it('usuário de outra clínica não elimina nem limpa a ficha', async () => {
    const alvo = await semear(clinicaA);
    const antes = await retrato(alvo.id);
    await expect(eliminar(clinicaB, alvo.id)).rejects.toThrow('Paciente nao encontrado');
    expect(await retrato(alvo.id)).toEqual(antes);
  });

  it('histórico de prioridade e medalha continuam protegidos fora de DELETED; a migration volta ao bloqueio total', async () => {
    const alvo = await semear(clinicaA);
    const apagar = (tabela: string) => executor.executar(clinicaA.tenantId, (m) => m.query(`delete from ${tabela} where tenant_id=$1 and paciente_id=$2`, [clinicaA.tenantId, alvo.id]));
    const esperado = { prioridades_acompanhamento_historico: 'append-only', paciente_badges: 'procedimento de retencao' };
    await owner.query('delete from consentimentos_conquistas where paciente_id=$1', [alvo.id]);
    for (const status of ['ACTIVE', 'ARCHIVED', 'DELETION_PENDING', 'RETENTION_HELD']) {
      await owner.query('update pacientes set status_ciclo_vida=$2 where id=$1', [alvo.id, status]);
      for (const [tabela, erro] of Object.entries(esperado)) await expect(apagar(tabela)).rejects.toThrow(erro);
    }
    await owner.query(`update pacientes set status_ciclo_vida='DELETED' where id=$1`, [alvo.id]);
    await expect(executor.executar(clinicaA.tenantId, (m) => m.query(`update prioridades_acompanhamento_historico set score=99 where paciente_id=$1`, [alvo.id]))).rejects.toThrow('append-only');
    await expect(executor.executar(clinicaA.tenantId, (m) => m.query(`update paciente_badges set snapshot_criptografado='\\x00' where paciente_id=$1 and modelo_versao=317`, [alvo.id]))).rejects.toThrow('procedimento de retencao');
    await expect(owner.query('truncate prioridades_acompanhamento_historico')).rejects.toThrow('append-only');

    const q = owner.createQueryRunner();
    const migration = new LimparDadosFichaEliminada1720000001093();
    try {
      await migration.down(q);
      for (const [tabela, erro] of Object.entries(esperado)) await expect(apagar(tabela)).rejects.toThrow(erro);
    } finally { await migration.up(q); await q.release(); }
    for (const tabela of Object.keys(esperado)) { await apagar(tabela); expect(await contar(tabela, alvo.id)).toBe(0); }
  });

  /** Espera a eliminação ficar parada numa trava, sem depender de tempo fixo. */
  async function esperarBloqueio(): Promise<void> {
    for (let i = 0; i < 200; i += 1) {
      if ((await um(`select count(*)::int as n from pg_stat_activity where usename='limpeza_runtime' and wait_event_type='Lock'`)).n > 0) return;
      await new Promise((resolver) => setTimeout(resolver, 25));
    }
    throw new Error('A eliminação não ficou aguardando a trava.');
  }

  it('envio em andamento que falha não trava a eliminação nem deixa mensagem ou notificação para trás', async () => {
    const alvo = await semear(clinicaA);
    const id = await mensagem(clinicaA, alvo.id, { status: 'pendente', payload: { destino: 'a@b.test' } });
    const worker = runtime.createQueryRunner();
    await worker.startTransaction();
    try {
      await worker.query(`select set_config('app.tenant_id',$1,true)`, [clinicaA.tenantId]);
      await worker.query(`update mensagens_notificacao set status='processando' where id=$1`, [id]);
      const eliminacao = eliminar(clinicaA, alvo.id);
      await esperarBloqueio();
      await worker.query(`update mensagens_notificacao set status='falhou', erro='falha para a@b.test' where id=$1`, [id]);
      await worker.query(`insert into notificacoes(tenant_id,usuario_id,tipo,paciente_id,recurso_tipo,recurso_id) values($1,$2,'falha_envio',$3,'mensagem_notificacao',$4)`, [clinicaA.tenantId, clinicaA.usuarioId, alvo.id, id]);
      await worker.commitTransaction();
      await expect(eliminacao).resolves.toMatchObject({ status: 'DELETED' });
    } finally {
      if (worker.isTransactionActive) await worker.rollbackTransaction();
      await worker.release();
    }
    expect(await contar('notificacoes', alvo.id)).toBe(0);
    expect(await um('select status, erro, payload from mensagens_notificacao where id=$1', [id])).toEqual({ status: 'falhou', erro: null, payload: { conteudoEliminado: true, destinoMascarado: 'a***@b***.test' } });
  });

  /**
   * Janela perigosa: a rota lê a mensagem, a eliminação confirma, e a rota grava a entidade lida antes. Sem trava na
   * leitura, a limpeza termina no meio e o `save` devolve o conteúdo; com a trava, a limpeza espera e roda depois.
   */
  async function comEliminacaoDepoisDaLeitura(fichaId: string, transacaoAlvo: number, rota: (executor: ExecutorTenant) => Promise<unknown>, leituraAlvo = 1): Promise<void> {
    let transacoes = 0;
    let leituras = 0;
    let eliminacao: Promise<unknown> | undefined;
    const aoLer = async () => {
      if ((leituras += 1) !== leituraAlvo) return;
      eliminacao = eliminar(clinicaA, fichaId);
      await Promise.race([eliminacao, esperarBloqueio()]);
    };
    const intercalado = { executar: (tenantId: string, operacao: (m: unknown) => Promise<unknown>) => executor.executar(tenantId, (m) => {
      transacoes += 1;
      if (transacoes !== transacaoAlvo) return operacao(m);
      return operacao(new Proxy(m, { get: (alvo, chave) => {
        if (chave !== 'getRepository') return Reflect.get(alvo, chave);
        return (entidade: never) => {
          const repositorio = alvo.getRepository(entidade) as unknown as Record<string, unknown>;
          if ((entidade as unknown) !== MensagemNotificacaoOrm) return repositorio;
          const findOne = (repositorio.findOne as (o: unknown) => Promise<unknown>).bind(repositorio);
          return new Proxy(repositorio, { get: (r, k) => k === 'findOne'
            ? async (opcoes: unknown) => { const lida = await findOne(opcoes); await aoLer(); return lida; }
            : typeof r[k as string] === 'function' ? (r[k as string] as (...a: unknown[]) => unknown).bind(r) : r[k as string] });
        };
      } }));
    }) };
    await rota(intercalado as never).catch(() => undefined);
    await expect(eliminacao).resolves.toMatchObject({ status: 'DELETED' });
  }
  const conteudoDaMensagem = (id: string) => um('select payload, conteudo_criptografado as conteudo, erro from mensagens_notificacao where id=$1', [id]);

  it('envio com reserva própria não devolve o conteúdo eliminado depois de lida a mensagem', async () => {
    const alvo = await semear(clinicaA);
    const id = await mensagem(clinicaA, alvo.id, { status: 'pendente', payload: { destino: 'a@b.test', evento: 'agenda.consulta.followup' } });
    const adaptador = { enviar: jest.fn() } as never;
    await comEliminacaoDepoisDaLeitura(alvo.id, 2, (intercalado) =>
      new ProcessadorNotificacoes(intercalado, adaptador, adaptador, adaptador, new CriptografiaDadosSensiveis()).processarMensagem(clinicaA.tenantId, id));
    expect(await conteudoDaMensagem(id)).toMatchObject({ payload: { conteudoEliminado: true, evento: 'agenda.consulta.followup', destinoMascarado: 'a***@b***.test' }, conteudo: null });
    expect(await contar('notificacoes', alvo.id)).toBe(0);
  });

  it.each([
    // Antes de a ficha ser travada, a eliminação passa na frente e o pedido é recusado: a mensagem não volta à fila.
    ['antes da trava da ficha', 1, { status: 'falhou', erro: null }],
    // Depois, a eliminação espera o pedido e cancela a mensagem que ele devolveu à fila.
    ['depois da trava da ficha', 2, { status: 'cancelado', erro: 'ficha_indisponivel' }]
  ])('reprocessamento manual de uma falha não devolve o conteúdo eliminado (%s)', async (_nome, leitura, final) => {
    const alvo = await semear(clinicaA);
    const id = await mensagem(clinicaA, alvo.id, { status: 'falhou', payload: { destino: 'a@b.test' }, erro: 'falha' });
    await comEliminacaoDepoisDaLeitura(alvo.id, 1, (intercalado) => (Object.assign(Object.create(ServicoOperacoes.prototype), {
      executorTenant: intercalado, comunicacoes: { retomarEventoNotificacao: async () => 'retomada' }
    }) as { reprocessarMensagemFalha: (t: string, id: string) => Promise<unknown> }).reprocessarMensagemFalha(clinicaA.tenantId, id), leitura);
    expect(await conteudoDaMensagem(id)).toEqual({ payload: { conteudoEliminado: true, destinoMascarado: 'a***@b***.test' }, conteudo: null, erro: final.erro });
    expect(await um('select status from mensagens_notificacao where id=$1', [id])).toEqual({ status: final.status });
  });

  it('mensagem recebida que o WhatsApp entrega de novo depois da eliminação não volta, nem em outra clínica do mesmo número', async () => {
    const alvo = await criarPaciente(clinicaA);
    const contato = `5511${String(Date.now()).slice(-9)}`;
    await owner.query('update pacientes set contato_criptografado=$2 where id=$1', [alvo.id, new CriptografiaDadosSensiveis().criptografar(contato)]);
    const webhook = new ServicoWebhookWhatsapp(runtime, executor, new CriptografiaDadosSensiveis());
    const entrada = { mensagem: { id: `wamid.${randomUUID()}`, from: contato, type: 'text', timestamp: '1700000000', text: { body: 'texto sintetico' } } };
    // As duas clínicas têm canal ativo sem número próprio: compartilham o número da plataforma.
    const entregar = () => (webhook as unknown as { registrarMensagemEmAlgumTenant: (t: { id: string }[], e: unknown) => Promise<boolean> })
      .registrarMensagemEmAlgumTenant([{ id: clinicaA.tenantId }, { id: clinicaB.tenantId }], entrada);
    const total = async () => (await um('select count(*)::int as n from mensagens_notificacao')).n as number;

    await expect(entregar()).resolves.toBe(true);
    expect(await contar('mensagens_notificacao', alvo.id)).toBe(1);
    const antes = await total();
    await expect(entregar()).resolves.toBe(false);
    expect(await total()).toBe(antes);

    await eliminar(clinicaA, alvo.id);
    await expect(entregar()).resolves.toBe(false);
    expect(await total()).toBe(antes);
    const linha = await um('select payload, chave_idempotencia as chave from mensagens_notificacao where paciente_id=$1', [alvo.id]);
    expect(linha.payload).toEqual({ conteudoEliminado: true, direcao: 'recebida', destinoMascarado: `***${contato.slice(-4)}` });
    expect(linha.chave).toEqual(expect.any(String));
    expect(linha.chave).not.toContain(entrada.mensagem.id);
  });

  it.each([['com ficha, eliminada entre as duas', true], ['sem ficha', false]])('R4-750-05: duas entregas simultâneas da mesma mensagem gravam uma só (%s)', async (_caso, comFicha) => {
    const alvo = await criarPaciente(clinicaA);
    const contato = `5511${String(Date.now()).slice(-9)}`;
    if (comFicha) await owner.query('update pacientes set contato_criptografado=$2 where id=$1', [alvo.id, new CriptografiaDadosSensiveis().criptografar(contato)]);
    const entrada = { mensagem: { id: `wamid.${randomUUID()}`, from: contato, type: 'text', timestamp: '1700000000', text: { body: 'texto sintetico' } } };
    const entregar = (por: unknown) => (new ServicoWebhookWhatsapp(runtime, por as ExecutorTenant, new CriptografiaDadosSensiveis()) as unknown as {
      registrarMensagemEmAlgumTenant: (t: { id: string }[], e: unknown) => Promise<boolean>
    }).registrarMensagemEmAlgumTenant([{ id: clinicaA.tenantId }], entrada);
    const total = async () => (await um('select count(*)::int as n from mensagens_notificacao')).n as number;
    const antes = await total();

    let passou!: () => void, seguir!: () => void;
    const segundaPassou = new Promise<void>((resolver) => { passou = resolver; });
    const liberada = new Promise<void>((resolver) => { seguir = resolver; });
    // A segunda entrega para depois de conferir que a mensagem não existe e antes de procurar a ficha.
    const pausada = { executar: (t: string, operacao: (m: unknown) => Promise<unknown>) => executor.executar(t, (m) => operacao(new Proxy(m, {
      get: (gerenciador, chave) => chave !== 'getRepository' ? Reflect.get(gerenciador, chave) : (entidade: never) => {
        const repositorio = gerenciador.getRepository(entidade) as unknown as { find: (o: unknown) => Promise<unknown> };
        if ((entidade as unknown) !== PacienteOrm) return repositorio;
        return { find: async (opcoes: unknown) => { passou(); await liberada; return repositorio.find(opcoes); } };
      }
    }))) };
    let segunda!: Promise<boolean>;
    // A primeira grava, e a segunda chega antes do commit dela.
    const primeira = { executar: (t: string, operacao: (m: unknown) => Promise<unknown>) => executor.executar(t, async (m) => {
      const resultado = await operacao(m);
      segunda = entregar(pausada);
      await Promise.race([segundaPassou, esperarBloqueio()]);
      return resultado;
    }) };

    await expect(entregar(primeira)).resolves.toBe(true);
    if (comFicha) await eliminar(clinicaA, alvo.id);
    seguir();
    await expect(segunda).resolves.toBe(false);
    expect(await total()).toBe(antes + 1);
  });

  it('mensagem recebida gravada em duplicidade, na mesma ficha ou em outra, não trava a eliminação', async () => {
    const fichas = [await criarPaciente(clinicaA), await criarPaciente(clinicaA)];
    const idExterno = `wamid.${randomUUID()}`;
    for (const { id } of [fichas[0], fichas[0], fichas[1]]) {
      await owner.query(`insert into mensagens_notificacao(tenant_id,paciente_id,canal_id,status,payload) values($1,$2,$3,'recebido',$4)`,
        [clinicaA.tenantId, id, clinicaA.canalId, { direcao: 'recebida', idExterno }]);
    }
    for (const { id } of fichas) await eliminar(clinicaA, id);
    const linhas = await owner.query('select payload, chave_idempotencia as chave from mensagens_notificacao where paciente_id = any($1)', [fichas.map(({ id }) => id)]);
    expect(linhas.map((linha: { payload: unknown }) => linha.payload)).toEqual(Array(3).fill({ conteudoEliminado: true, direcao: 'recebida' }));
    expect(linhas.filter((linha: { chave: string | null }) => linha.chave)).toHaveLength(1);
  });

  it('falha já higienizada sai da central e não pode ser reprocessada', async () => {
    const alvo = await semear(clinicaA);
    const id = await mensagem(clinicaA, alvo.id, { status: 'falhou', payload: { destino: 'a@b.test' }, erro: 'falha' });
    const visivel = await mensagem(clinicaA, alvo.colega, { status: 'falhou', payload: { destino: 'c@d.test' }, erro: 'falha' });
    await eliminar(clinicaA, alvo.id);
    const antes = await um('select to_jsonb(m) as linha from mensagens_notificacao m where id=$1', [id]);
    const retomarEventoNotificacao = jest.fn();
    const central = Object.assign(Object.create(ServicoOperacoes.prototype), { executorTenant: executor, comunicacoes: { retomarEventoNotificacao } }) as {
      reprocessarMensagemFalha: (t: string, id: string) => Promise<unknown>;
      carregarFalhasComunicacao: (m: unknown, t: string, f: unknown) => Promise<Array<{ referenciaId: string }>>;
    };
    await expect(central.reprocessarMensagemFalha(clinicaA.tenantId, id)).rejects.toThrow('Mensagem falha nao encontrada.');
    expect(retomarEventoNotificacao).not.toHaveBeenCalled();
    expect(await um('select to_jsonb(m) as linha from mensagens_notificacao m where id=$1', [id])).toEqual(antes);
    const falhas = await executor.executar(clinicaA.tenantId, (m) => central.carregarFalhasComunicacao(m, clinicaA.tenantId, {}));
    const referencias = falhas.map((falha) => falha.referenciaId);
    expect(referencias).toContain(visivel);
    expect(referencias).not.toContain(id);
  });

  it('recibo tardio do provedor, lido antes da limpeza, não devolve o destino à mensagem', async () => {
    const alvo = await semear(clinicaA);
    const externo = `wamid.${randomUUID()}`;
    const id = await mensagem(clinicaA, alvo.id, { status: 'enviado', payload: { destino: '5511977776666', resultadoEnvio: { idExterno: externo } } });
    const registrar = (ServicoWebhookWhatsapp.prototype as unknown as { registrarStatusNoTenant: (r: unknown, s: unknown) => Promise<boolean> }).registrarStatusNoTenant;
    const contexto = Object.assign(Object.create(ServicoWebhookWhatsapp.prototype), {});
    // A eliminação segura a linha da mensagem até o fim; o recibo chega nesse intervalo.
    const trava = runtime.createQueryRunner();
    await trava.startTransaction();
    let recibo: Promise<boolean>;
    try {
      await trava.query(`select set_config('app.tenant_id',$1,true)`, [clinicaA.tenantId]);
      await trava.query(`update mensagens_notificacao set payload='{"conteudoEliminado": true}' where id=$1`, [id]);
      recibo = executor.executar(clinicaA.tenantId, (m) => registrar.call(contexto, m.getRepository(MensagemNotificacaoOrm), { id: externo, status: 'read', timestamp: '1700000000', recipient_id: '5511977776666' }));
      await esperarBloqueio();
      await trava.commitTransaction();
      await expect(recibo).resolves.toBe(false);
    } finally {
      if (trava.isTransactionActive) await trava.rollbackTransaction();
      await trava.release();
    }
    expect(await um('select payload from mensagens_notificacao where id=$1', [id])).toEqual({ payload: { conteudoEliminado: true } });
  });

  it('o recálculo diário não recria a prioridade de ficha eliminada', async () => {
    const alvo = await semear(clinicaA);
    await eliminar(clinicaA, alvo.id);
    const recalculo = new ServicoRecalculoPrioridadeAcompanhamento(executor, new CriptografiaDadosSensiveis());
    const resultado = await recalculo.recalcularTenant(clinicaA.tenantId);
    expect(resultado.pacientesComFalha).toBe(0);
    expect(await contar('prioridades_acompanhamento_paciente', alvo.id)).toBe(0);
    expect(await contar('prioridades_acompanhamento_historico', alvo.id)).toBe(0);
    // Ficha ativa do mesmo tenant continua sendo recalculada.
    expect(await contar('prioridades_acompanhamento_historico', alvo.colega)).toBeGreaterThan(1);
  });

  describe('escrita concorrente: a eliminação segura a ficha enquanto a rota tenta gravar', () => {
    interface Rota { alvo: Ficha; extra: Record<string, string> }
    const cripto = new CriptografiaDadosSensiveis();
    const ia = () => new ServicoIa(executor);
    const comunicacoes = () => new ServicoComunicacoes(executor, {} as never, cripto);
    const legado = () => new ServicoGamificacao(executor);
    const materiais = () => new ServicoMateriais(executor, cripto);
    const convites = () => new ServicoConvitesPaciente(executor, cripto, { gerarHash: () => 'sintetica' } as never, { emitirSessaoUsuario: async () => ({}) } as never);
    const perfil = () => new ServicoPerfilCadastroPaciente(executor, cripto, {} as never);
    const despachante = () => new DespachanteAcoesAutomacao(executor, cripto, comunicacoes());
    const automacao = (r: Rota, acao: Record<string, unknown>) => despachante().executar({
      tenantId: clinicaA.tenantId, execucaoId: randomUUID(), regraId: randomUUID(), profissionalId: clinicaA.profissionalId,
      pacienteId: r.alvo.id, contexto: {}, acao: acao as never, chaveIdempotencia: randomUUID()
    });

    beforeAll(async () => {
      const t = clinicaA.tenantId;
      await owner.query(`insert into tenant_configuracoes(tenant_id,chave,valor) values
        ($1,'gamificacao','{"metasBadgesHabilitados":true,"comunidadeHabilitada":true,"rankingHabilitado":true}'),
        ($1,'lembretes_acompanhamento',$2)`, [t, {
        plano: { ativo: false }, tarefas: { ativo: true, ativadoEm: new Date(Date.now() - 86_400_000).toISOString(), antecedenciaHoras: 24 }
      }]);
      process.env.IA_SERVICE_TOKEN = 'token-sintetico-de-teste-com-32-caracteres';
      process.env.IA_SERVICE_URL = 'http://ia.test';
    });

    async function preparar(): Promise<Rota> {
      const alvo = await semear(clinicaA);
      const t = clinicaA.tenantId;
      // Conta desligada da ficha: os cenários de convite exigem ficha sem acesso.
      await owner.query('update pacientes set usuario_id=null, contato_criptografado=$2 where id=$1', [alvo.id, cripto.criptografar(JSON.stringify({ email: 'sintetico@example.test' }))]);
      const id = async (sql: string, parametros: unknown[]) => (await um(sql, parametros)).id as string;
      const hash = randomUUID().replace(/-/g, '').repeat(2);
      const telefone = `55119${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
      await mensagem(clinicaA, alvo.id, { status: 'enviado', payload: { destino: telefone } });
      // O vínculo da mensagem recebida exige envio anterior a ela.
      await owner.query("update mensagens_notificacao set enviado_em='2023-11-01' where paciente_id=$1 and payload->>'destino'=$2", [alvo.id, telefone]);
      const canalEmail = await id(`insert into canais_notificacao(tenant_id,tipo,nome,configuracao) values($1,'email','E-mail sintetico','{}') returning id`, [t]);
      const token = `${t}.${randomUUID()}`;
      await owner.query(`update convites_paciente_acesso set token_hash=$2, email_criptografado=$3, usuario_id=null where paciente_id=$1`,
        [alvo.id, createHash('sha256').update(token).digest('hex'), cripto.criptografar('sintetico@example.test')]);
      return { alvo, extra: {
        telefone, token, canalEmail,
        template: await id(`insert into templates_mensagem(tenant_id,canal,nome,conteudo,aprovado) values($1,'email','Template sintetico','{}',true) returning id`, [t]),
        material: await id(`insert into materiais_educativos(tenant_id,criado_por_usuario_id,titulo,tipo) values($1,$2,'Material','texto') returning id`, [t, clinicaA.usuarioId]),
        badge: await id(`insert into badges(tenant_id,nome,icone_svg,regra_conquista) values($1,'Outra','x','{}') returning id`, [t]),
        desafio: await id(`insert into desafios(tenant_id,profissional_id,titulo,regra_pontuacao,inicia_em,termina_em) values($1,$2,'Outro','{}',now(),now()) returning id`, [t, clinicaA.profissionalId]),
        circulo: await id(`insert into circulos_pacientes(tenant_id,profissional_id,nome,objetivo,privado) values($1,$2,'Outro','Sintetico',true) returning id`, [t, clinicaA.profissionalId]),
        midia: await id(`insert into arquivos_midia(tenant_id,paciente_id,tipo,bucket,chave_objeto,mime_type,tamanho_bytes,status,categoria,hash_conteudo)
          values($1,$2,'imagem','sintetico',$3,'image/png',1,'confirmado','temporario',$4) returning id`, [t, alvo.id, randomUUID(), hash]),
        hash,
        envio: (await um('select id from envios_material_paciente where paciente_id=$1', [alvo.id])).id,
        analise: (await um('select id from ai_sentiment_analysis where paciente_id=$1', [alvo.id])).id,
        reconhecimento: (await um('select id from food_recognition_cache where paciente_id=$1', [alvo.id])).id
      } };
    }

    function responderIa(corpo: Record<string, unknown>): void {
      jest.spyOn(global, 'fetch').mockImplementation(async () => new Response(JSON.stringify(corpo)));
    }

    const rotas: Array<[string, (r: Rota) => Promise<unknown>]> = [
      ['cadastro complementar', (r) => perfil().atualizarContato(clinicaA.tenantId, r.alvo.id, { instagram: 'sintetico' }, clinicaA.usuario)],
      ['convite novo', (r) => convites().criarConvite(clinicaA.tenantId, clinicaA.usuario, r.alvo.id, { email: 'sintetico@example.test' })],
      ['revogação de convite', (r) => convites().revogarConvitePendente(clinicaA.tenantId, r.alvo.id, clinicaA.usuario)],
      ['ativação de convite', (r) => convites().ativarConvite({ token: r.extra.token, senha: 'Sintetica#123', aceiteTermosUso: true, aceitePoliticaPrivacidade: true, aceiteLgpd: true } as never)],
      ['envio de material', (r) => materiais().enviarMaterialParaPaciente(clinicaA.tenantId, r.alvo.id, clinicaA.usuarioId, { materialId: r.extra.material }, clinicaA.usuario)],
      ['envio de material em lote', (r) => materiais().enviarMaterialLote(clinicaA.tenantId, clinicaA.usuarioId, { materialId: r.extra.material, pacienteIds: [r.alvo.id] }, clinicaA.usuario)],
      ['medalha legada', (r) => legado().concederBadge(clinicaA.tenantId, { pacienteId: r.alvo.id, badgeId: r.extra.badge }, clinicaA.usuario)],
      ['entrada em círculo legado', (r) => legado().entrarCirculo(clinicaA.tenantId, r.extra.circulo, { pacienteId: r.alvo.id }, clinicaA.usuario)],
      ['post legado', (r) => legado().criarPost(clinicaA.tenantId, { circuloId: r.extra.circulo, pacienteId: r.alvo.id, conteudo: 'texto novo' }, clinicaA.usuario)],
      ['progresso de desafio', (r) => legado().atualizarProgresso(clinicaA.tenantId, { desafioId: r.extra.desafio, pacienteId: r.alvo.id, pontos: 1, progresso: {} }, clinicaA.usuario)],
      ['análise de sentimento', (r) => {
        responderIa({ ansiedade_score: 1, frustracao_score: 1, motivacao_score: 1, confusao_score: 1, revisao_humana_obrigatoria: true,
          explicacao: { provedor: 'heuristica-local', limitacoes: ['Sintetico.'], sinais: { ansiedade: [], frustracao: [], motivacao: [], confusao: [] } } });
        return ia().analisarSentimento(clinicaA.tenantId, { pacienteId: r.alvo.id, texto: 'sintetico' }, clinicaA.usuario);
      }],
      ['reconhecimento de alimento', (r) => {
        responderIa({ provedor: 'heuristica-local', imagem_hash: r.extra.hash, alimentos_detectados: [{ nome: 'arroz', confianca: 0.5 }], confianca_media: 50, limitacoes: ['Sintetico.'], revisao_humana_obrigatoria: true });
        return ia().reconhecerAlimento(clinicaA.tenantId, { pacienteId: r.alvo.id, arquivoMidiaId: r.extra.midia }, clinicaA.usuario);
      }],
      ['revisão de análise', (r) => ia().revisarAnaliseSentimento(clinicaA.tenantId, r.extra.analise, { decisao: 'aceita' }, clinicaA.usuario)],
      ['revisão de reconhecimento', (r) => ia().revisarReconhecimentoAlimentar(clinicaA.tenantId, r.extra.reconhecimento, { decisao: 'aceita' }, clinicaA.usuario)],
      ['automação: aviso ao profissional', (r) => automacao(r, { tipo: 'notificar_profissional' })],
      ['automação: tarefa', (r) => automacao(r, { tipo: 'criar_tarefa', titulo: 'Sintetica', prazoDias: 1, prioridade: 'media' })],
      ['automação: mensagem', (r) => comunicacoes().enfileirarMensagemAutomacao(clinicaA.tenantId, { pacienteId: r.alvo.id, canalId: r.extra.canalEmail, templateId: r.extra.template, intervaloMinimoHoras: 1, chaveIdempotencia: randomUUID() }, new Date('2026-06-10T15:00:00Z'))],
      ['mensagem de sistema', (r) => comunicacoes().dispararMensagemSistema(clinicaA.tenantId, { pacienteId: r.alvo.id, canalId: r.extra.canalEmail, templateId: r.extra.template, payload: { destino: 'sintetico@example.test' } } as never)],
      ['lembrete de material', (r) => comunicacoes().processarLembreteMaterialNaoVisualizado(clinicaA.tenantId, { envioId: r.extra.envio, chaveIdempotencia: randomUUID() })],
      ['lembrete de tarefa', async (r) => {
        await owner.query(`update acompanhamento_tarefas set categoria='tarefa', status='pendente', vencimento_em=now()+interval '2 hours' where paciente_id=$1`, [r.alvo.id]);
        // A rotina percorre todos os tenants; aqui só o da ficha interessa.
        const fonte = { getRepository: () => ({ find: async () => [{ id: clinicaA.tenantId }] }), createQueryRunner: () => runtime.createQueryRunner(), query: runtime.query.bind(runtime) };
        return new ProcessadorLembretesAcompanhamento(fonte as never, executor, cripto).agendarPendentes();
      }],
      ['mensagem recebida no WhatsApp', (r) => executor.executar(clinicaA.tenantId, (m) => (new ServicoWebhookWhatsapp(runtime, executor, cripto) as unknown as {
        registrarMensagemNoTenant: (...a: unknown[]) => Promise<boolean>;
      }).registrarMensagemNoTenant(m, clinicaA.tenantId, { canalId: clinicaA.canalId, canaisEquivalentes: [clinicaA.canalId] }, { phoneNumberId: '1', mensagem: { id: `wamid.${randomUUID()}`, from: r.extra.telefone, type: 'text', text: { body: 'texto recebido' }, timestamp: '1700000000' } }))],
      ['recálculo de prioridade', () => new ServicoRecalculoPrioridadeAcompanhamento(executor, cripto).recalcularTenant(clinicaA.tenantId)]
    ];

    it.each(rotas)('%s não deixa dado na ficha eliminada', async (_nome, escrever) => {
      const r = await preparar();
      const linhas = async () => um(`select (select count(*)::int from mensagens_notificacao where paciente_id=$1) as mensagens,
        (select count(*)::int from convites_paciente_acesso where paciente_id=$1) as convites`, [r.alvo.id]);
      const antes = await linhas();
      const eliminacao = runtime.createQueryRunner();
      await eliminacao.startTransaction();
      let escrita: Promise<unknown>;
      try {
        await eliminacao.query(`select set_config('app.tenant_id',$1,true)`, [clinicaA.tenantId]);
        await eliminacao.query('select id from pacientes where id=$1 for no key update', [r.alvo.id]);
        escrita = escrever(r).then(() => 'gravou', (erro: Error) => erro.message);
        await esperarBloqueio();
        await eliminacao.query(`update pacientes set status_ciclo_vida='DELETED', contato_criptografado=null where id=$1`, [r.alvo.id]);
        await eliminarDadosForaDoProntuario(eliminacao.manager, { tenantId: clinicaA.tenantId, pacienteId: r.alvo.id, marcadorCifrado: bytes('marcador'), chaveMensagemRecebida: (id) => id });
        await eliminacao.commitTransaction();
        await escrita;
      } finally {
        if (eliminacao.isTransactionActive) await eliminacao.rollbackTransaction();
        await eliminacao.release();
        jest.restoreAllMocks();
      }
      for (const tabela of APAGADAS) expect([tabela, await contar(tabela, r.alvo.id)]).toEqual([tabela, 0]);
      expect(await linhas()).toEqual(antes);
      expect(await um(`select
        (select count(*)::int from mensagens_notificacao where paciente_id=$1 and (conteudo_criptografado is not null or payload->>'conteudoEliminado' is null)) as mensagens,
        (select count(*)::int from convites_paciente_acesso where paciente_id=$1 and (email_hash not like 'eliminado:%' or status='aceito')) as convites,
        (select count(*)::int from posts_comunidade where paciente_id=$1 and (conteudo<>'' or conteudo_criptografado is not null)) as posts,
        (select count(*)::int from membros_circulo where paciente_id=$1 and estado_piloto<>'revogado') as membros,
        (select count(*)::int from pacientes where id=$1 and usuario_id is not null) as contas`, [r.alvo.id])).toEqual({ mensagens: 0, convites: 0, posts: 0, membros: 0, contas: 0 });
    });

    // Revogar convite é ação protetiva; mensagem de sistema é cancelada no envio.
    const PERMITIDAS_EM_ANDAMENTO = ['revogação de convite', 'mensagem de sistema'];
    it.each(rotas.filter(([nome]) => !PERMITIDAS_EM_ANDAMENTO.includes(nome)))('%s não grava em ficha em DELETION_PENDING', async (nome, escrever) => {
      const r = await preparar();
      await owner.query(`update pacientes set status_ciclo_vida='DELETION_PENDING' where id=$1`, [r.alvo.id]);
      const foto = async () => ({ ...await retrato(r.alvo.id), ...(nome === 'lembrete de tarefa' ? { acompanhamento_tarefas: [] } : {}) });
      const antes = await foto();
      try { await escrever(r).catch(() => undefined); } finally { jest.restoreAllMocks(); }
      expect(await foto()).toEqual(antes);
    });

    it.each(rotas)('%s continua gravando em ficha ativa', async (nome, escrever) => {
      const r = await preparar();
      const antes = JSON.stringify(await retrato(r.alvo.id));
      try { await escrever(r); } finally { jest.restoreAllMocks(); }
      expect([nome, JSON.stringify(await retrato(r.alvo.id)) !== antes]).toEqual([nome, true]);
    });
  });
});
