import { POST as consultarTeorM11 } from '../app/api/planos-alimentares/catalogo/teor-micronutriente/consulta/route';
import { POST as relatorioFactual } from '../app/api/pacientes/[id]/planos-alimentares/analises-factuais/relatorio/route';
import { POST as registrarFactual } from '../app/api/pacientes/[id]/planos-alimentares/analises-factuais/route';
import { POST as listarFactuais } from '../app/api/pacientes/[id]/planos-alimentares/analises-factuais/listar/route';
import { POST as historicoFactuais } from '../app/api/pacientes/[id]/planos-alimentares/analises-factuais/historico/route';
import { POST as consultarFactual } from '../app/api/pacientes/[id]/planos-alimentares/analises-factuais/consultar/route';
import { POST as compararFactuais } from '../app/api/pacientes/[id]/planos-alimentares/analises-factuais/comparar/route';
import { POST as previaMicros } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/previa-micronutrientes/route';
import { POST as confirmarMicros } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/previa-micronutrientes/confirmar/route';
import { POST as cenariosRascunho } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/cenarios/route';
import { POST as aplicarCenarioRascunho } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/cenarios/aplicar/route';
import { POST as detalharMicronutrientesFood06 } from '../app/api/pacientes/[id]/planos-alimentares/analise-micronutrientes/contribuicoes/route';
import { POST as analisarMicronutrientesFood06 } from '../app/api/pacientes/[id]/planos-alimentares/analise-micronutrientes/route';
import { preverEquivalenciasPlano, obterPreferenciasEquivalencia, salvarPreferenciasEquivalencia } from '../lib/equivalencias-plano-api';
import { POST as preverFood05 } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/equivalencias/previa/route';
import { GET as obterPreferenciasFood05, PUT as salvarPreferenciasFood05 } from '../app/api/profissionais/me/preferencias-equivalencia/route';
import { POST as consultarReceitasFood07 } from '../app/api/planos-alimentares/receitas/consulta/route';
import { POST as preverReceitasFood07 } from '../app/api/planos-alimentares/receitas/[receitaId]/previa-porcionamento/route';
import { POST as compartilharReceitasFood07 } from '../app/api/planos-alimentares/receitas/compartilhamentos/route';
import * as receitasFood07Api from '../lib/plano-alimentar-api';
import { POST as consultarFontesGruposFood04 } from '../app/api/planos-alimentares/grupos-substituicoes-administracao/alimentos/consulta/route';
import { POST as consultarGruposFood04 } from '../app/api/planos-alimentares/grupos-substituicoes/consulta/route';
import { POST as criarGrupoFood04 } from '../app/api/planos-alimentares/grupos-substituicoes/route';
import { PATCH as editarGrupoFood04 } from '../app/api/planos-alimentares/grupos-substituicoes/[grupoId]/route';
import { POST as consultarGruposAdminFood04 } from '../app/api/planos-alimentares/grupos-substituicoes-administracao/consulta/route';
import { GET as obterApresentacaoPaciente } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/versoes/[numero]/apresentacao-paciente/route';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as nextHeaders from 'next/headers';
import { GET as listarPlanos, POST as criarPlano } from '../app/api/pacientes/[id]/planos-alimentares/route';
import { GET as obterPlano } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/route';
import { PUT as alterarAtivacaoPlano } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/ativacao/route';
import { PUT as alterarAtivacaoRefeicao } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/refeicoes/[identidadeId]/ativacao/route';
import { GET as obterSelecaoCalculo } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/selecao-calculo/route';
import { POST as calcularPlanosCombinados } from '../app/api/pacientes/[id]/planos-alimentares/calculo-combinado/route';
import { GET as listarPlanosPortal } from '../app/api/portal/paciente/planos-alimentares/route';
import { GET as obterPlanoPortal } from '../app/api/portal/paciente/planos-alimentares/[planoId]/route';
import { POST as registrarEscolhaPortal } from '../app/api/portal/paciente/plano-alimentar/itens/[itemId]/escolha/route';
import { GET as listarEscolhasPaciente } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/escolhas-paciente/route';
import { GET as buscarAlimentos } from '../app/api/pacientes/[id]/planos-alimentares/alimentos/route';
import { GET as buscarAlimentosModelo } from '../app/api/planos-alimentares/alimentos/route';
import { GET as listarFavoritos, POST as favoritar } from '../app/api/planos-alimentares/favoritos/route';
import { DELETE as desfavoritar } from '../app/api/planos-alimentares/favoritos/[origem]/[alimentoId]/route';
import { GET as listarMedidasCaseiras, POST as criarMedidaCaseira } from '../app/api/planos-alimentares/alimentos/[alimentoId]/medidas-caseiras/route';
import { PATCH as editarMedidaCaseira } from '../app/api/planos-alimentares/alimentos/[alimentoId]/medidas-caseiras/[medidaId]/route';
import { GET as listarPersonalizados, POST as criarPersonalizado } from '../app/api/planos-alimentares/alimentos-personalizados/route';
import { POST as buscarPersonalizados } from '../app/api/planos-alimentares/alimentos-personalizados/busca/route';
import { GET as obterPersonalizado, PATCH as editarPersonalizado } from '../app/api/planos-alimentares/alimentos-personalizados/[alimentoId]/route';
import { GET as listarMedidasPersonalizadas, POST as criarMedidaPersonalizada } from '../app/api/planos-alimentares/alimentos-personalizados/[alimentoId]/medidas-caseiras/route';
import { PATCH as editarMedidaPersonalizada } from '../app/api/planos-alimentares/alimentos-personalizados/[alimentoId]/medidas-caseiras/[medidaId]/route';
import { GET as obterVersao } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/versoes/[numero]/route';
import { GET as obterAcompanhamentoVersao } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/versoes/[numero]/acompanhamento/route';
import { PUT as salvarRascunho } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/route';
import { POST as publicarPlano } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/publicacao/route';
import { POST as revisarPlano } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/revisao/route';
import { POST as criarNovaVersao } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/nova-versao/route';
import { POST as arquivarPlano } from '../app/api/pacientes/[id]/planos-alimentares/[planoId]/arquivamento/route';
import { GET as listarModelos, POST as criarModelo } from '../app/api/planos-alimentares/modelos/route';
import { GET as obterModelo, DELETE as arquivarModelo, PUT as editarModelo } from '../app/api/planos-alimentares/modelos/[modeloId]/route';
import { GET as listarVersoesModelo } from '../app/api/planos-alimentares/modelos/[modeloId]/versoes/route';
import { GET as obterVersaoModelo } from '../app/api/planos-alimentares/modelos/[modeloId]/versoes/[numero]/route';
import { POST as restaurarVersaoModelo } from '../app/api/planos-alimentares/modelos/[modeloId]/versoes/[numero]/restaurar/route';
import { GET as listarReceitas, POST as criarReceita } from '../app/api/planos-alimentares/receitas/route';
import { GET as obterReceita, PUT as atualizarReceita, DELETE as arquivarReceita } from '../app/api/planos-alimentares/receitas/[receitaId]/route';
import { alterarAtivacaoPlanoAlimentar, alterarAtivacaoRefeicaoPlanoAlimentar, obterAcompanhamentoVersaoPlanoAlimentar, listarAlimentosPersonalizados, buscarAlimentosPersonalizados, criarAlimentoPersonalizado, atualizarAlimentoPersonalizado, listarMedidasCaseirasAlimento, alterarFavoritoAlimento } from '../lib/plano-alimentar-api';
import { calcularPlanosCombinados as calcularPlanosCombinadosApi, obterSelecaoCalculoPlano } from '../lib/calculo-combinado-planos-api';
import { listarPlanosAlimentaresPortalPaciente, obterPlanoAlimentarPortalPaciente } from '../lib/portal-api';
import { aplicarAckAtivacao, ativacaoOperacionalEstaDesatualizada, localizarAtivacaoRefeicao, mesclarProjecaoAtivacao } from '../lib/ativacao-plano';

const { __clearCookies, __setCookies } = nextHeaders as typeof nextHeaders & {
  __clearCookies: () => void;
  __setCookies: (cookies: Record<string, string>) => void;
};

function cookiesSessaoValida(permissoes: string[]) {
  return {
    octaclin_access_token: 'access-token-valido',
    octaclin_refresh_token: 'refresh-token-valido',
    octaclin_api_url: encodeURIComponent('http://backend.octaclin.local'),
    octaclin_tenant_slug: encodeURIComponent('octaclin-admin'),
    octaclin_email: encodeURIComponent('profissional@octaclin.local'),
    octaclin_access_expira_em: '2030-08-08T15:00:00.000Z',
    octaclin_permissoes: encodeURIComponent(JSON.stringify(permissoes))
  };
}

function restaurarFetch(original: typeof global.fetch | undefined) {
  if (original) global.fetch = original;
  else Reflect.deleteProperty(globalThis, 'fetch');
}

test('BFF recusa listagem sem sessao antes de consultar o backend', async () => {
  __clearCookies();
  const original = global.fetch;
  let chamado = false;
  global.fetch = (async () => {
    chamado = true;
    throw new Error('nao deveria consultar o backend');
  }) as typeof global.fetch;

  try {
    const resposta = await listarPlanos(new Request('http://localhost/api/planos'), {
      params: Promise.resolve({ id: 'paciente-1' })
    });
    assert.equal(resposta.status, 401);
    assert.equal(chamado, false);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF da biblioteca personalizada exige permissao de leitura e nunca lista sem sessao', async () => {
  __setCookies(cookiesSessaoValida(['pacientes.ler']));
  const original = global.fetch;
  let chamado = false;
  global.fetch = (async () => { chamado = true; return Response.json({ itens: [] }); }) as typeof global.fetch;
  try {
    const resposta = await listarPersonalizados(new Request('http://localhost/api/alimentos-personalizados'));
    assert.equal(resposta.status, 403);
    assert.equal(resposta.headers.get('cache-control'), 'private, no-store');
    assert.equal(chamado, false);
  } finally { restaurarFetch(original); }
});

test('BFF lista apenas parâmetros permitidos e exige permissão planos_alimentares.ler', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => { url = String(entrada); return Response.json({ itens: [], total: 0, pagina: 1, limite: 25 }); }) as typeof global.fetch;
  try {
    const resposta = await listarPersonalizados(new Request('http://localhost/api/alimentos-personalizados?pagina=2&limite=25&escopo=clinica&tenant=alheio&busca=nome-livre'));
    assert.equal(resposta.status, 200);
    assert.equal(url, 'http://backend.octaclin.local/planos-alimentares/alimentos-personalizados?pagina=2&limite=25&escopo=clinica');
    assert.equal(resposta.headers.get('cache-control'), 'private, no-store');
  } finally { restaurarFetch(original); }
});

test('BFF cria com permissão gerenciar, limita corpo a 16 KiB e mantém no-store', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch;
  let chamada: { url?: string; metodo?: string; corpo?: string } = {};
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => { chamada = { url: String(entrada), metodo: init?.method, corpo: String(init?.body) }; return Response.json({ id: 'custom-1' }); }) as typeof global.fetch;
  try {
    const resposta = await criarPersonalizado(new Request('http://localhost/api/alimentos-personalizados', { method: 'POST', body: '{"nome":"Alimento sintético"}' }));
    assert.ok(resposta);
    assert.equal(resposta.status, 200);
    assert.equal(chamada.url, 'http://backend.octaclin.local/planos-alimentares/alimentos-personalizados');
    assert.equal(chamada.metodo, 'POST');
    assert.equal(chamada.corpo, '{"nome":"Alimento sintético"}');
    assert.equal(resposta.headers.get('cache-control'), 'private, no-store');
    const excessiva = await criarPersonalizado(new Request('http://localhost/api/alimentos-personalizados', { method: 'POST', body: 'x'.repeat(16 * 1024 + 1) }));
    assert.ok(excessiva);
    assert.equal(excessiva.status, 413);
    assert.match(await excessiva.text(), /limite/);
  } finally { restaurarFetch(original); }
});

test('BFF pesquisa no corpo com permissão de leitura e não coloca nome livre na URL', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let chamada: { url?: string; metodo?: string; corpo?: string } = {};
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => { chamada = { url: String(entrada), metodo: init?.method, corpo: String(init?.body) }; return Response.json({ itens: [] }); }) as typeof global.fetch;
  try {
    const resposta = await buscarPersonalizados(new Request('http://localhost/api/alimentos-personalizados/busca', { method: 'POST', body: '{"busca":"Farinha de teste","pagina":2}' }));
    assert.ok(resposta);
    assert.equal(resposta.status, 200);
    assert.equal(chamada.url, 'http://backend.octaclin.local/planos-alimentares/alimentos-personalizados/busca');
    assert.equal(chamada.metodo, 'POST');
    assert.equal(chamada.corpo, '{"busca":"Farinha de teste","pagina":2}');
  } finally { restaurarFetch(original); }
});

test('BFF protege detalhe e edição por UUID e encaminha revisão sem expor dados no caminho', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler', 'planos_alimentares.gerenciar']));
  const original = global.fetch;
  const chamadas: string[] = [];
  global.fetch = (async (entrada: string | URL | Request) => { chamadas.push(String(entrada)); return Response.json({ ok: true }); }) as typeof global.fetch;
  try {
    const id = '00000000-0000-4000-8000-000000000001';
    assert.equal((await obterPersonalizado(new Request('http://localhost/api/custom'), { params: Promise.resolve({ alimentoId: 'invalido' }) })).status, 400);
    assert.equal(chamadas.length, 0);
    const detalhe = await obterPersonalizado(new Request('http://localhost/api/custom'), { params: Promise.resolve({ alimentoId: id }) });
    assert.equal(detalhe.status, 200);
    const edicao = await editarPersonalizado(new Request('http://localhost/api/custom', { method: 'PATCH', body: '{"revisaoEsperada":1,"ativo":false}' }), { params: Promise.resolve({ alimentoId: id }) });
    assert.ok(edicao);
    assert.equal(edicao.status, 200);
    assert.deepEqual(chamadas, [
      `http://backend.octaclin.local/planos-alimentares/alimentos-personalizados/${id}`,
      `http://backend.octaclin.local/planos-alimentares/alimentos-personalizados/${id}`
    ]);
  } finally { restaurarFetch(original); }
});

test('BFF de medidas personalizadas usa permissão, UUIDs, paginação e limite estrito de 4 KiB', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler', 'planos_alimentares.gerenciar']));
  const original = global.fetch;
  const chamadas: Array<{ url: string; metodo?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => { chamadas.push({ url: String(entrada), metodo: init?.method }); return Response.json({ itens: [] }); }) as typeof global.fetch;
  try {
    const alimentoId = '00000000-0000-4000-8000-000000000001';
    const medidaId = '00000000-0000-4000-8000-000000000002';
    assert.equal((await listarMedidasPersonalizadas(new Request('http://localhost/api/custom'), { params: Promise.resolve({ alimentoId: 'bad' }) })).status, 400);
    const lista = await listarMedidasPersonalizadas(new Request('http://localhost/api/custom?pagina=1&limite=25&tenant=alheio'), { params: Promise.resolve({ alimentoId }) });
    assert.equal(lista.status, 200);
    const criada = await criarMedidaPersonalizada(new Request('http://localhost/api/custom', { method: 'POST', body: '{}' }), { params: Promise.resolve({ alimentoId }) });
    assert.ok(criada);
    assert.equal(criada.status, 200);
    const editada = await editarMedidaPersonalizada(new Request('http://localhost/api/custom', { method: 'PATCH', body: '{}' }), { params: Promise.resolve({ alimentoId, medidaId }) });
    assert.ok(editada);
    assert.equal(editada.status, 200);
    const excessiva = await criarMedidaPersonalizada(new Request('http://localhost/api/custom', { method: 'POST', body: 'x'.repeat(4 * 1024 + 1) }), { params: Promise.resolve({ alimentoId }) });
    assert.ok(excessiva);
    assert.equal(excessiva.status, 413);
    assert.deepEqual(chamadas.map(x => [x.url, x.metodo]), [
      [`http://backend.octaclin.local/planos-alimentares/alimentos-personalizados/${alimentoId}/medidas-caseiras?pagina=1&limite=25`, undefined],
      [`http://backend.octaclin.local/planos-alimentares/alimentos-personalizados/${alimentoId}/medidas-caseiras`, 'POST'],
      [`http://backend.octaclin.local/planos-alimentares/alimentos-personalizados/${alimentoId}/medidas-caseiras/${medidaId}`, 'PATCH']
    ]);
    for (const resposta of [lista, criada, editada, excessiva]) assert.equal(resposta.headers.get('cache-control'), 'private, no-store');
  } finally { restaurarFetch(original); }
});

test('FOOD03 BFF protege favoritos por sessão e permissão, valida identidade e não usa cache', async () => {
  __clearCookies();
  const original = global.fetch;
  let chamadas = 0;
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    chamadas += 1;
    const url = new URL(String(input));
    assert.match(url.pathname, /^\/planos-alimentares\/favoritos(?:\/catalogo\/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa)?$/);
    assert.equal(init?.cache, 'no-store');
    return Response.json({ itens: [{ origem: 'catalogo', alimentoId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }] });
  }) as typeof global.fetch;
  try {
    const semSessao = await listarFavoritos();
    assert.equal(semSessao.status, 401);
    assert.equal(chamadas, 0);

    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
    const lista = await listarFavoritos();
    assert.equal(lista.status, 200);
    assert.equal(chamadas, 1);

    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
    const negado = await favoritar(new Request('http://localhost/api/favoritos', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origem: 'catalogo', alimentoId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })
    }));
    assert.ok(negado);
    assert.equal(negado.status, 403);
    assert.equal(chamadas, 1);

    __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
    const uuid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const removido = await desfavoritar(new Request('http://localhost/api/favoritos', { method: 'DELETE' }), {
      params: Promise.resolve({ origem: 'catalogo', alimentoId: uuid })
    });
    assert.equal(removido.status, 200);
    assert.equal(chamadas, 2);
    const invalido = await desfavoritar(new Request('http://localhost/api/favoritos', { method: 'DELETE' }), {
      params: Promise.resolve({ origem: 'paciente', alimentoId: uuid })
    });
    assert.equal(invalido.status, 400);
  } finally { restaurarFetch(original); __clearCookies(); }
});

test('FOOD03 cliente de favorito usa origem discriminada, body restrito e no-store', async () => {
  const original = global.fetch;
  let requisicao: RequestInit | undefined;
  global.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    requisicao = init;
    return Response.json({ origem: 'custom', alimentoId: 'id', favorito: true });
  }) as typeof global.fetch;
  try {
    await alterarFavoritoAlimento('custom', 'id', true);
    assert.equal(requisicao?.method, 'POST');
    assert.equal(requisicao?.cache, 'no-store');
    assert.deepEqual(JSON.parse(String(requisicao?.body)), { origem: 'custom', alimentoId: 'id' });
  } finally { restaurarFetch(original); }
});

test('FOOD02 cliente usa no-store, busca em body, preserva base original e seleciona rota de medidas custom', async () => {
  const original = global.fetch;
  const chamadas: Array<{ url: string; method: string; body?: string; cache?: RequestCache }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), method: init?.method ?? 'GET', body: init?.body?.toString(), cache: init?.cache });
    return Response.json({ itens: [], total: 0, pagina: 1, limite: 25 });
  }) as typeof global.fetch;
  try {
    await listarAlimentosPersonalizados({ pagina: 1, limite: 25, escopo: 'pessoal' });
    await buscarAlimentosPersonalizados({ busca: 'Arroz exemplo', pagina: 2, limite: 25 });
    const entrada = {
      chaveIdempotencia: '00000000-0000-4000-8000-000000000001', nome: 'Arroz teste',
      base: { tipo: 'porcao' as const, pesoGramas: 30 }, nutrientes: { energiaKcal: 90 }, micronutrientes: { ferroMg: 0.6 }
    };
    await criarAlimentoPersonalizado(entrada);
    await atualizarAlimentoPersonalizado('00000000-0000-4000-8000-000000000002', { revisaoEsperada: 1, nome: 'Arroz teste', base: { tipo: 'por100g' }, nutrientes: {} });
    await atualizarAlimentoPersonalizado('00000000-0000-4000-8000-000000000002', { revisaoEsperada: 2, ativo: false });
    await listarMedidasCaseirasAlimento('00000000-0000-4000-8000-000000000002', 1, 25, undefined, 'custom');
    assert.deepEqual(chamadas.map(c => [c.url, c.method, c.cache]), [
      ['/api/planos-alimentares/alimentos-personalizados?pagina=1&limite=25&escopo=pessoal', 'GET', 'no-store'],
      ['/api/planos-alimentares/alimentos-personalizados/busca', 'POST', 'no-store'],
      ['/api/planos-alimentares/alimentos-personalizados', 'POST', 'no-store'],
      ['/api/planos-alimentares/alimentos-personalizados/00000000-0000-4000-8000-000000000002', 'PATCH', 'no-store'],
      ['/api/planos-alimentares/alimentos-personalizados/00000000-0000-4000-8000-000000000002', 'PATCH', 'no-store'],
      ['/api/planos-alimentares/alimentos-personalizados/00000000-0000-4000-8000-000000000002/medidas-caseiras?pagina=1&limite=25', 'GET', 'no-store']
    ]);
    assert.equal(chamadas[1].body, JSON.stringify({ busca: 'Arroz exemplo', pagina: 2, limite: 25 }));
    assert.equal(chamadas[2].body, JSON.stringify(entrada));
    assert.equal(chamadas[3].body, JSON.stringify({ revisaoEsperada: 1, nome: 'Arroz teste', base: { tipo: 'por100g' }, nutrientes: {} }));
    assert.doesNotMatch(chamadas[2].body ?? '', /nutrientesPor100g|normalizacaoVersao/);
  } finally { restaurarFetch(original); }
});

test('BFF recusa plano alimentar sem permissao clinica especifica', async () => {
  __setCookies(cookiesSessaoValida(['pacientes.ler']));
  const original = global.fetch;
  let chamado = false;
  global.fetch = (async () => {
    chamado = true;
    throw new Error('nao deveria consultar o backend');
  }) as typeof global.fetch;

  try {
    const resposta = await listarPlanos(new Request('http://localhost/api/planos'), {
      params: Promise.resolve({ id: 'paciente-1' })
    });
    assert.equal(resposta.status, 403);
    assert.equal(chamado, false);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha listagem e criacao somente ao paciente da rota', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler', 'planos_alimentares.gerenciar']));
  const original = global.fetch;
  const chamadas: Array<{ url: string; metodo: string; corpo?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), metodo: init?.method ?? 'GET', corpo: init?.body?.toString() });
    return Response.json({ ok: true });
  }) as typeof global.fetch;

  try {
    await listarPlanos(new Request('http://localhost/api/planos'), {
      params: Promise.resolve({ id: 'paciente/1' })
    });
    await criarPlano(new Request('http://localhost/api/planos', {
      method: 'POST',
      body: JSON.stringify({ titulo: 'Plano 1' })
    }), { params: Promise.resolve({ id: 'paciente/1' }) });

    assert.deepEqual(chamadas.map((item) => [item.url, item.metodo]), [
      ['http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares', 'GET'],
      ['http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares', 'POST']
    ]);
    assert.equal(chamadas[1].corpo, JSON.stringify({ titulo: 'Plano 1' }));
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha detalhe com permissao de leitura e IDs codificados', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let chamada = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    chamada = String(entrada);
    return Response.json({ id: 'plano-1' });
  }) as typeof global.fetch;

  try {
    const resposta = await obterPlano(new Request('http://localhost/api/plano'), {
      params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1' })
    });
    assert.equal(resposta.status, 200);
    assert.equal(
      chamada,
      'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1'
    );
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha a trilha de trocas somente com paginacao permitida', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ itens: [], total: 0, pagina: 2, limite: 10 });
  }) as typeof global.fetch;

  try {
    const resposta = await listarEscolhasPaciente(
      new Request('http://localhost/api/trocas?pagina=2&limite=10&profissionalId=alheio'),
      { params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1' }) }
    );
    assert.equal(resposta.status, 200);
    assert.equal(
      url,
      'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/escolhas-paciente?pagina=2&limite=10'
    );
  } finally {
    restaurarFetch(original);
  }
});

test('BFF recusa detalhe sem permissao de leitura antes do backend', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch;
  let chamado = false;
  global.fetch = (async () => {
    chamado = true;
    throw new Error('nao deveria consultar o backend');
  }) as typeof global.fetch;

  try {
    const resposta = await obterPlano(new Request('http://localhost/api/plano'), {
      params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1' })
    });
    assert.equal(resposta.status, 403);
    assert.equal(chamado, false);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF recusa todas as mutacoes para usuario com somente leitura', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let chamadas = 0;
  global.fetch = (async () => {
    chamadas += 1;
    throw new Error('nao deveria consultar o backend');
  }) as typeof global.fetch;
  const paramsPaciente = { params: Promise.resolve({ id: 'paciente-1' }) };
  const paramsPlano = { params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1' }) };

  try {
    const respostas = await Promise.all([
      criarPlano(new Request('http://localhost/api/planos', { method: 'POST', body: '{}' }), paramsPaciente),
      salvarRascunho(new Request('http://localhost/api/rascunho', { method: 'PUT', body: '{}' }), paramsPlano),
      revisarPlano(new Request('http://localhost/api/revisao', { method: 'POST' }), paramsPlano),
      publicarPlano(new Request('http://localhost/api/publicacao', { method: 'POST' }), paramsPlano),
      criarNovaVersao(new Request('http://localhost/api/nova-versao', { method: 'POST' }), paramsPlano),
      arquivarPlano(new Request('http://localhost/api/arquivamento', { method: 'POST' }), paramsPlano)
    ]);

    assert.deepEqual(respostas.map((resposta) => resposta.status), [403, 403, 403, 403, 403, 403]);
    assert.equal(chamadas, 0);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha ativacao CAS com identidade codificada, permissao e no-store', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch;
  const chamadas: Array<{ url: string; metodo: string; corpo?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), metodo: init?.method ?? 'GET', corpo: init?.body?.toString() });
    return Response.json({ ativo: false });
  }) as typeof global.fetch;
  try {
    const corpo = JSON.stringify({ ativo: false, ativacaoRevisaoEsperada: 7 });
    const plano = await alterarAtivacaoPlano(new Request('http://localhost/toggle', { method: 'PUT', body: corpo }), {
      params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1' })
    });
    const refeicao = await alterarAtivacaoRefeicao(new Request('http://localhost/toggle', { method: 'PUT', body: corpo }), {
      params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1', identidadeId: 'refeicao/1' })
    });
    assert.equal(plano.status, 200);
    assert.equal(plano.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(refeicao.status, 200);
    assert.deepEqual(chamadas, [
      { url: 'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/ativacao', metodo: 'PUT', corpo },
      { url: 'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/refeicoes/refeicao%2F1/ativacao', metodo: 'PUT', corpo }
    ]);
  } finally { restaurarFetch(original); }
});

test('BFF bloqueia ativacao sem permissao antes do backend', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let chamou = false;
  global.fetch = (async () => { chamou = true; return Response.json({}); }) as typeof global.fetch;
  try {
    const resposta = await alterarAtivacaoPlano(new Request('http://localhost/toggle', { method: 'PUT', body: '{}' }), {
      params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1' })
    });
    assert.equal(resposta.status, 403);
    assert.equal(chamou, false);
  } finally { restaurarFetch(original); }
});

test('BFF limita o corpo das mutacoes operacionais antes de encaminhar', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch;
  let chamou = false;
  global.fetch = (async () => { chamou = true; return Response.json({}); }) as typeof global.fetch;
  try {
    const resposta = await alterarAtivacaoPlano(new Request('http://localhost/toggle', { method: 'PUT', body: 'x'.repeat(2049) }), {
      params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1' })
    });
    assert.equal(resposta.status, 413);
    assert.equal(chamou, false);
  } finally { restaurarFetch(original); }
});

test('PA06 BFF lê seleção publicada sem cache e preserva status de conflito', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  const urls: string[] = [];
  global.fetch = (async (entrada: string | URL | Request) => {
    urls.push(String(entrada));
    return new Response(JSON.stringify({ mensagem: 'Atualize a seleção.' }), { status: 409, headers: { 'Content-Type': 'application/json' } });
  }) as typeof global.fetch;
  try {
    const resposta = await obterSelecaoCalculo(new Request('http://localhost/api/selecao'), {
      params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1' })
    });
    assert.equal(resposta.status, 409);
    assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(urls, ['http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/selecao-calculo']);
  } finally { restaurarFetch(original); }
});

test('PA06 BFF encaminha somente o cálculo pedido, protegido e com limite de 64 KiB', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let chamada: { url: string; body?: string } | undefined;
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamada = { url: String(entrada), body: init?.body?.toString() };
    return Response.json({ estado: 'sem_selecao' });
  }) as typeof global.fetch;
  try {
    const corpo = JSON.stringify({ selecoes: [] });
    const resposta = await calcularPlanosCombinados(new Request('http://localhost/api/calcular', { method: 'POST', body: corpo }), {
      params: Promise.resolve({ id: 'paciente/1' })
    });
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(chamada, { url: 'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/calculo-combinado', body: corpo });
  } finally { restaurarFetch(original); }
});

test('PA06 BFF bloqueia cálculo sem permissão e corpos maiores que 64 KiB', async () => {
  const original = global.fetch;
  let chamadas = 0;
  global.fetch = (async () => { chamadas += 1; return Response.json({}); }) as typeof global.fetch;
  try {
    __setCookies(cookiesSessaoValida(['pacientes.ler']));
    const semPermissao = await calcularPlanosCombinados(new Request('http://localhost/api/calcular', { method: 'POST', body: '{}' }), {
      params: Promise.resolve({ id: 'paciente-1' })
    });
    assert.equal(semPermissao.status, 403);
    assert.equal(semPermissao.headers.get('Cache-Control'), 'private, no-store');
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
    const grande = await calcularPlanosCombinados(new Request('http://localhost/api/calcular', { method: 'POST', body: 'x'.repeat(65 * 1024) }), {
      params: Promise.resolve({ id: 'paciente-1' })
    });
    assert.equal(grande.status, 413);
    assert.equal(grande.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(chamadas, 0);
  } finally { restaurarFetch(original); }
});

test('PA06 cliente web usa no-store, escapa IDs e preserva conflito sem retry', async () => {
  const original = global.fetch;
  const chamadas: Array<{ url: string; metodo: string; cache?: RequestCache; body?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), metodo: init?.method ?? 'GET', cache: init?.cache, body: init?.body?.toString() });
    return chamadas.length === 1 ? Response.json({ planoId: 'plano/1' }) : new Response(JSON.stringify({ mensagem: 'Atualize a seleção.' }), { status: 409 });
  }) as typeof global.fetch;
  try {
    const selecao = await obterSelecaoCalculoPlano('paciente/1', 'plano/1');
    assert.equal(selecao.planoId, 'plano/1');
    await assert.rejects(calcularPlanosCombinadosApi('paciente/1', { selecoes: [] }), (erro: unknown) => erro instanceof Error && erro.name === 'ErroApiPlanoAlimentar' && (erro as Error & { status?: number }).status === 409);
    assert.deepEqual(chamadas, [
      { url: '/api/pacientes/paciente%2F1/planos-alimentares/plano%2F1/selecao-calculo', metodo: 'GET', cache: 'no-store', body: undefined },
      { url: '/api/pacientes/paciente%2F1/planos-alimentares/calculo-combinado', metodo: 'POST', cache: 'no-store', body: '{"selecoes":[]}' }
    ]);
  } finally { restaurarFetch(original); }
});

test('BFF do portal limita query e encaminha lista e detalhe sem cache', async () => {
  __setCookies(cookiesSessaoValida([]));
  const original = global.fetch;
  const urls: string[] = [];
  global.fetch = (async (entrada: string | URL | Request) => {
    urls.push(String(entrada));
    return Response.json({ itens: [], total: 0, pagina: 2, limite: 10 });
  }) as typeof global.fetch;
  try {
    const lista = await listarPlanosPortal(new Request('http://localhost/portal?pagina=2&limite=10&tenantId=alheio'));
    const detalhe = await obterPlanoPortal(new Request('http://localhost/portal'), {
      params: Promise.resolve({ planoId: 'plano/1' })
    });
    assert.equal(lista.status, 200);
    assert.equal(lista.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(detalhe.status, 200);
    assert.equal(detalhe.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(urls, [
      'http://backend.octaclin.local/portal/paciente/planos-alimentares?pagina=2&limite=10',
      'http://backend.octaclin.local/portal/paciente/planos-alimentares/plano%2F1'
    ]);
  } finally { restaurarFetch(original); }
});

test('cliente da API transmite CAS e consulta portal com no-store', async () => {
  const original = global.fetch;
  const chamadas: Array<{ url: string; method?: string; cache?: RequestCache; body?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), method: init?.method, cache: init?.cache, body: init?.body?.toString() });
    return Response.json({ ok: true });
  }) as typeof global.fetch;
  try {
    await alterarAtivacaoPlanoAlimentar('paciente/1', 'plano/1', false, 8);
    await alterarAtivacaoRefeicaoPlanoAlimentar('paciente/1', 'plano/1', 'identidade/1', true, 9);
    await listarPlanosAlimentaresPortalPaciente({ pagina: 3, limite: 10 });
    await obterPlanoAlimentarPortalPaciente('plano/1');
    assert.deepEqual(chamadas, [
      { url: '/api/pacientes/paciente%2F1/planos-alimentares/plano%2F1/ativacao', method: 'PUT', cache: 'no-store', body: JSON.stringify({ ativo: false, ativacaoRevisaoEsperada: 8 }) },
      { url: '/api/pacientes/paciente%2F1/planos-alimentares/plano%2F1/refeicoes/identidade%2F1/ativacao', method: 'PUT', cache: 'no-store', body: JSON.stringify({ ativo: true, ativacaoRevisaoEsperada: 9 }) },
      { url: '/api/portal/paciente/planos-alimentares?pagina=3&limite=10', method: undefined, cache: 'no-store', body: undefined },
      { url: '/api/portal/paciente/planos-alimentares/plano%2F1', method: undefined, cache: 'no-store', body: undefined }
    ]);
  } finally { restaurarFetch(original); }
});

test('ativacao de refeicao usa identidade de chave exata e falha fechada sem mapa', () => {
  const versao = {
    ativacaoEdicao: [
      { chaveCliente: 'chave-atual', identidadeId: 'raiz-atual', ativa: false },
      { chaveCliente: 'chave-mesma', identidadeId: 'raiz-compartilhada', ativa: true }
    ],
    ativacaoRefeicoes: [
      { refeicaoId: 'id-fisico-legado', identidadeId: 'raiz-legada', ativa: false },
      { refeicaoId: 'id-fisico-mesma', identidadeId: 'raiz-compartilhada', ativa: false }
    ]
  };
  assert.deepEqual(localizarAtivacaoRefeicao(versao, 'chave-atual'), { identidadeId: 'raiz-atual', ativa: false });
  assert.deepEqual(localizarAtivacaoRefeicao(versao, 'id-fisico-legado'), { identidadeId: 'raiz-legada', ativa: false });
  assert.deepEqual(localizarAtivacaoRefeicao(versao, 'chave-mesma'), { identidadeId: 'raiz-compartilhada', ativa: true });
  assert.equal(localizarAtivacaoRefeicao(versao, 'chave-antiga'), undefined);
  assert.deepEqual(localizarAtivacaoRefeicao(versao, 'id-fisico-mesma'), { identidadeId: 'raiz-compartilhada', ativa: false });
});

test('ACK editorial atrasado nao pode regredir a revisao ou flags operacionais', () => {
  assert.equal(ativacaoOperacionalEstaDesatualizada(
    { ativacaoRevisao: 12, ativoParaPaciente: false },
    { ativacaoRevisao: 11, ativoParaPaciente: true }
  ), true);
  assert.equal(ativacaoOperacionalEstaDesatualizada(
    { ativacaoRevisao: 12 },
    { ativacaoRevisao: 12 }
  ), false);
});

test('ACK operacional atualiza só visibilidade e não regressa um ACK posterior', () => {
  const plano = {
    id: 'plano-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano', criadoEm: '', atualizadoEm: '',
    ativoParaPaciente: true, ativacaoRevisao: 4,
    current: { id: 'versao-publicada', ativacaoRevisao: 4, ativoParaPaciente: true, objetivos: 'preservar', refeicoes: [],
      ativacaoRefeicoes: [{ refeicaoId: 'fisica-1', identidadeId: 'raiz-1', ativa: true }] },
    draft: { id: 'versao-rascunho', ativacaoRevisao: 4, ativoParaPaciente: true, objetivos: 'preservar rascunho', refeicoes: [],
      ativacaoEdicao: [{ chaveCliente: 'chave-1', identidadeId: 'raiz-1', ativa: true }] },
    historico: []
  } as unknown as import('../lib/plano-alimentar-api').PlanoAlimentarApi;
  const anterior = aplicarAckAtivacao(plano, { planoId: plano.id, ativoParaPaciente: false, ativacaoRevisao: 3 });
  assert.equal(anterior, plano);
  const atualizado = aplicarAckAtivacao(plano, {
    planoId: plano.id, ativoParaPaciente: true, ativacaoRevisao: 5, identidadeRefeicaoId: 'raiz-1', ativa: false
  });
  assert.equal(atualizado.draft?.objetivos, 'preservar rascunho');
  assert.equal(atualizado.current?.ativacaoRefeicoes?.[0].ativa, false);
  assert.equal(atualizado.draft?.ativacaoEdicao?.[0].ativa, false);
  assert.equal(atualizado.ativacaoRevisao, 5);
});

test('reconciliação operacional atrasada preserva o mapa da revisão editorial mais recente', () => {
  const plano = {
    id: 'plano-sintetico', ativacaoRevisao: 5, ativoParaPaciente: true,
    draft: { id: 'draft-sintetico', rascunhoRevisao: 8, ativacaoRevisao: 5,
      ativacaoEdicao: [{ chaveCliente: 'nova-chave', identidadeId: 'nova-raiz', ativa: true }],
      resumoRefeicoesAtivas: { estado: 'completo', energiaKcal: 200 } }
  } as unknown as import('../lib/plano-alimentar-api').PlanoAlimentarApi;
  const remoto = { ...plano, draft: { ...plano.draft!, rascunhoRevisao: 7,
    ativacaoEdicao: [{ chaveCliente: 'antiga-chave', identidadeId: 'antiga-raiz', ativa: false }],
    resumoRefeicoesAtivas: { estado: 'completo' as const, energiaKcal: 0 } } };
  const resultado = mesclarProjecaoAtivacao(plano, remoto);
  assert.deepEqual(resultado.draft?.ativacaoEdicao, plano.draft?.ativacaoEdicao);
  assert.deepEqual(resultado.draft?.resumoRefeicoesAtivas, plano.draft?.resumoRefeicoesAtivas);
  // Uma combinação contraditória não confirma vínculos de outro documento.
  const contraditorio = mesclarProjecaoAtivacao(plano, { ...remoto, ativacaoRevisao: 6,
    draft: { ...remoto.draft, ativacaoRevisao: 6 } });
  assert.equal(contraditorio.draft?.rascunhoRevisao, 8);
  assert.equal(contraditorio.draft?.ativacaoEdicao, undefined);
  assert.deepEqual(contraditorio.draft?.resumoRefeicoesAtivas, { estado: 'indisponivel' });
});

test('BFF preserva PUT do rascunho e POST sem payload da publicacao', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch;
  const chamadas: Array<{ url: string; metodo: string; corpo?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), metodo: init?.method ?? 'GET', corpo: init?.body?.toString() });
    return Response.json({ ok: true });
  }) as typeof global.fetch;

  try {
    const corpo = JSON.stringify({ formula: 'mifflin_st_jeor_1990' });
    await salvarRascunho(new Request('http://localhost/api/rascunho', { method: 'PUT', body: corpo }), {
      params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1' })
    });
    await publicarPlano(new Request('http://localhost/api/publicacao', { method: 'POST' }), {
      params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1' })
    });

    assert.deepEqual(chamadas.map((item) => [item.url, item.metodo, item.corpo]), [
      ['http://backend.octaclin.local/pacientes/paciente-1/planos-alimentares/plano-1/rascunho', 'PUT', corpo],
      ['http://backend.octaclin.local/pacientes/paciente-1/planos-alimentares/plano-1/publicacao', 'POST', '{}']
    ]);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF codifica a busca TACO antes de encaminhar ao catalogo global', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json([]);
  }) as typeof global.fetch;

  try {
    await buscarAlimentos(new Request('http://localhost/api/alimentos?busca=arroz%20%26%20feijao'), {
      params: Promise.resolve({ id: 'paciente-1' })
    });
    assert.equal(url, 'http://backend.octaclin.local/planos-alimentares/alimentos?busca=arroz%20%26%20feijao');
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha paginacao da listagem somente pelos parametros conhecidos', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ itens: [], total: 0 });
  }) as typeof global.fetch;

  try {
    await listarPlanos(
      new Request('http://localhost/api/planos?pagina=3&limite=10&ordem=DROP%20TABLE'),
      { params: Promise.resolve({ id: 'paciente-1' }) }
    );
    assert.equal(
      url,
      'http://backend.octaclin.local/pacientes/paciente-1/planos-alimentares?pagina=3&limite=10'
    );
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha filtros multifonte da busca e descarta parametro desconhecido', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ itens: [], total: 0, fontes: [] });
  }) as typeof global.fetch;

  try {
    await buscarAlimentos(
      new Request(
        'http://localhost/api/alimentos?busca=arroz&pagina=2&limite=5&fonteCodigo=TBCA&versao=7.3&baseCodigo=BD-AIN&interno=1'
      ),
      { params: Promise.resolve({ id: 'paciente-1' }) }
    );
    assert.equal(
      url,
      'http://backend.octaclin.local/planos-alimentares/alimentos?busca=arroz&pagina=2&limite=5&fonteCodigo=TBCA&versao=7.3&baseCodigo=BD-AIN'
    );
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha versao historica com permissao de leitura e IDs codificados', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ numero: 0 });
  }) as typeof global.fetch;

  try {
    const resposta = await obterVersao(new Request('http://localhost/api/versao'), {
      params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1', numero: '2' })
    });
    assert.equal(resposta.status, 200);
    assert.equal(
      url,
      'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/versoes/2'
    );
  } finally {
    restaurarFetch(original);
  }
});

test('BFF recusa versao historica sem permissao de leitura antes do backend', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch;
  let chamado = false;
  global.fetch = (async () => {
    chamado = true;
    throw new Error('nao deveria consultar o backend');
  }) as typeof global.fetch;

  try {
    const resposta = await obterVersao(new Request('http://localhost/api/versao'), {
      params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1', numero: '2' })
    });
    assert.equal(resposta.status, 403);
    assert.equal(chamado, false);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha acompanhamento da versao com allowlist, leitura e no-store', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ versao: { numero: 2 } });
  }) as typeof global.fetch;

  try {
    const resposta = await obterAcompanhamentoVersao(
      new Request('http://localhost/api/acompanhamento?paginaCheckins=2&paginaQuestionarios=3&paginaEscolhas=4&limite=10&tenantId=alheio'),
      { params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1', numero: '2' }) }
    );
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(
      url,
      'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/versoes/2/acompanhamento?paginaCheckins=2&paginaQuestionarios=3&paginaEscolhas=4&limite=10'
    );
  } finally {
    restaurarFetch(original);
  }
});

test('BFF recusa acompanhamento da versao sem permissao antes do backend', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch;
  let chamado = false;
  global.fetch = (async () => {
    chamado = true;
    throw new Error('nao deveria consultar o backend');
  }) as typeof global.fetch;

  try {
    const resposta = await obterAcompanhamentoVersao(new Request('http://localhost/api/acompanhamento'), {
      params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1', numero: '2' })
    });
    assert.equal(resposta.status, 403);
    assert.equal(chamado, false);
  } finally {
    restaurarFetch(original);
  }
});

test('cliente web consulta acompanhamento sem cache e com paginacao explicita', async () => {
  const original = global.fetch;
  let entrada = '';
  let init: RequestInit | undefined;
  global.fetch = (async (recurso: string | URL | Request, opcoes?: RequestInit) => {
    entrada = String(recurso);
    init = opcoes;
    return Response.json({ versao: { numero: 3 } });
  }) as typeof global.fetch;

  try {
    await obterAcompanhamentoVersaoPlanoAlimentar('paciente/1', 'plano/1', 3, {
      paginaCheckins: 2,
      paginaQuestionarios: 3,
      paginaEscolhas: 4,
      limite: 10
    });
    assert.equal(
      entrada,
      '/api/pacientes/paciente%2F1/planos-alimentares/plano%2F1/versoes/3/acompanhamento?paginaCheckins=2&paginaQuestionarios=3&paginaEscolhas=4&limite=10'
    );
    assert.equal(init?.cache, 'no-store');
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha listagem de modelos so com os parametros da allowlist', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ itens: [], total: 0, pagina: 1, limite: 25 });
  }) as typeof global.fetch;

  try {
    await listarModelos(
      new Request('http://localhost/api/planos-alimentares/modelos?pagina=2&limite=10&origem=clinica&profissionalId=alheio')
    );
    // `profissionalId` e descartado: deixar o cliente escolher de quem sao os
    // modelos pessoais listados seria contornar o escopo do backend.
    assert.equal(
      url,
      'http://backend.octaclin.local/planos-alimentares/modelos?pagina=2&limite=10&origem=clinica'
    );
  } finally {
    restaurarFetch(original);
  }
});

test('BFF exige permissao de gerenciar para criar modelo', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let chamou = false;
  global.fetch = (async () => {
    chamou = true;
    return Response.json({});
  }) as typeof global.fetch;

  try {
    const resposta = await criarModelo(
      new Request('http://localhost/api/planos-alimentares/modelos', { method: 'POST', body: '{}' })
    );
    assert.equal(resposta.status, 403);
    assert.equal(chamou, false);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF codifica o id do modelo ao obter e ao arquivar', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler', 'planos_alimentares.gerenciar']));
  const original = global.fetch;
  const urls: string[] = [];
  const metodos: string[] = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    urls.push(String(entrada));
    metodos.push(init?.method ?? 'GET');
    return Response.json({});
  }) as typeof global.fetch;

  try {
    await obterModelo(new Request('http://localhost'), { params: Promise.resolve({ modeloId: 'modelo/1' }) });
    await arquivarModelo(new Request('http://localhost'), { params: Promise.resolve({ modeloId: 'modelo/1' }) });
    assert.equal(urls[0], 'http://backend.octaclin.local/planos-alimentares/modelos/modelo%2F1');
    assert.equal(urls[1], 'http://backend.octaclin.local/planos-alimentares/modelos/modelo%2F1');
    assert.equal(metodos[1], 'DELETE');
  } finally {
    restaurarFetch(original);
  }
});

test('BFF recusa arquivar modelo sem permissao de gerenciar', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let chamou = false;
  global.fetch = (async () => {
    chamou = true;
    return Response.json({});
  }) as typeof global.fetch;

  try {
    const resposta = await arquivarModelo(new Request('http://localhost'), {
      params: Promise.resolve({ modeloId: 'modelo-1' })
    });
    assert.equal(resposta.status, 403);
    assert.equal(chamou, false);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF permite buscar catálogo para modelos sem aceitar parâmetros de escopo do cliente', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ itens: [], total: 0, pagina: 1, limite: 10 });
  }) as typeof global.fetch;
  try {
    const resposta = await buscarAlimentosModelo(new Request(
      'http://localhost/api/planos-alimentares/alimentos?busca=aveia&pagina=2&limite=10&tenantId=outro'
    ));
    assert.equal(resposta.status, 200);
    assert.equal(url, 'http://backend.octaclin.local/planos-alimentares/alimentos?busca=aveia&pagina=2&limite=10');
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha edição e restauração com permissão de gerenciar e corpo intacto', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler', 'planos_alimentares.gerenciar']));
  const original = global.fetch;
  const chamadas: Array<{ url: string; metodo: string; corpo?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), metodo: init?.method ?? 'GET', corpo: init?.body?.toString() });
    return Response.json({ versaoAtual: 2 });
  }) as typeof global.fetch;
  const parametros = { params: Promise.resolve({ modeloId: 'modelo/1', numero: '1' }) };
  try {
    const corpoEdicao = JSON.stringify({ versaoEsperada: 1, nome: 'Cópia revisada', refeicoes: [] });
    const corpoRestauracao = JSON.stringify({ versaoEsperada: 1 });
    const respostas = await Promise.all([
      editarModelo(new Request('http://localhost/modelo', { method: 'PUT', body: corpoEdicao }), parametros),
      restaurarVersaoModelo(new Request('http://localhost/restaurar', { method: 'POST', body: corpoRestauracao }), parametros)
    ]);
    assert.deepEqual(respostas.map((resposta) => resposta.status), [200, 200]);
    assert.deepEqual(chamadas, [
      { url: 'http://backend.octaclin.local/planos-alimentares/modelos/modelo%2F1', metodo: 'PUT', corpo: corpoEdicao },
      { url: 'http://backend.octaclin.local/planos-alimentares/modelos/modelo%2F1/versoes/1/restaurar', metodo: 'POST', corpo: corpoRestauracao }
    ]);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF protege leitura paginada e snapshot sob demanda com permissão de ler', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  const urls: string[] = [];
  global.fetch = (async (entrada: string | URL | Request) => {
    urls.push(String(entrada));
    return Response.json({ itens: [], total: 0 });
  }) as typeof global.fetch;
  const parametros = { params: Promise.resolve({ modeloId: 'modelo/1', numero: '2' }) };
  try {
    await listarVersoesModelo(new Request('http://localhost/versoes?pagina=2&limite=10&tenantId=alheio'), parametros);
    await obterVersaoModelo(new Request('http://localhost/versao'), parametros);
    assert.deepEqual(urls, [
      'http://backend.octaclin.local/planos-alimentares/modelos/modelo%2F1/versoes?pagina=2&limite=10',
      'http://backend.octaclin.local/planos-alimentares/modelos/modelo%2F1/versoes/2'
    ]);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF encaminha receitas com allowlist e descarta filtros de escopo', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ itens: [], total: 0, pagina: 1, limite: 25 });
  }) as typeof global.fetch;

  try {
    await listarReceitas(new Request('http://localhost/api/receitas?pagina=2&limite=10&origem=clinica&tipo=receita&profissionalId=alheio'));
    assert.equal(
      url,
      'http://backend.octaclin.local/planos-alimentares/receitas?pagina=2&limite=10&origem=clinica&tipo=receita'
    );
  } finally {
    restaurarFetch(original);
  }
});

test('BFF exige gerenciar para criar, editar e arquivar receitas', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  let chamadas = 0;
  global.fetch = (async () => {
    chamadas += 1;
    return Response.json({});
  }) as typeof global.fetch;
  const params = { params: Promise.resolve({ receitaId: 'receita-1' }) };

  try {
    const respostas = await Promise.all([
      criarReceita(new Request('http://localhost/api/receitas', { method: 'POST', body: '{}' })),
      atualizarReceita(new Request('http://localhost/api/receitas', { method: 'PUT', body: '{}' }), params),
      arquivarReceita(new Request('http://localhost/api/receitas', { method: 'DELETE' }), params)
    ]);
    assert.deepEqual(respostas.map((resposta) => resposta.status), [403, 403, 403]);
    assert.equal(chamadas, 0);
  } finally {
    restaurarFetch(original);
  }
});

test('BFF codifica ID de receita e preserva corpo da atualizacao', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler', 'planos_alimentares.gerenciar']));
  const original = global.fetch;
  const chamadas: Array<{ url: string; metodo: string; corpo?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), metodo: init?.method ?? 'GET', corpo: init?.body?.toString() });
    return Response.json({});
  }) as typeof global.fetch;
  const params = { params: Promise.resolve({ receitaId: 'receita/1' }) };

  try {
    const corpo = JSON.stringify({ nome: 'Cafe' });
    await obterReceita(new Request('http://localhost/api/receitas'), params);
    await atualizarReceita(new Request('http://localhost/api/receitas', { method: 'PUT', body: corpo }), params);
    assert.deepEqual(chamadas, [
      { url: 'http://backend.octaclin.local/planos-alimentares/receitas/receita%2F1', metodo: 'GET', corpo: undefined },
      { url: 'http://backend.octaclin.local/planos-alimentares/receitas/receita%2F1', metodo: 'PUT', corpo }
    ]);
  } finally {
    restaurarFetch(original);
  }
});

test('PA05 BFF de prévia paciente exige sessão/permissão e não encaminha escopo do cliente', async () => {
  const original = global.fetch;
  let chamado = 0;
  global.fetch = (async (url: string | URL | Request) => {
    chamado++;
    assert.equal(String(url), 'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/versoes/2/apresentacao-paciente');
    return new Response(JSON.stringify({ status: 'rascunho', refeicoes: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof global.fetch;
  const props = { params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1', numero: '2' }) };
  try {
    __clearCookies();
    assert.equal((await obterApresentacaoPaciente(new Request('http://localhost/preview'), props)).status, 401);
    __setCookies(cookiesSessaoValida(['pacientes.ler']));
    assert.equal((await obterApresentacaoPaciente(new Request('http://localhost/preview'), props)).status, 403);
    assert.equal(chamado, 0);
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
    const resposta = await obterApresentacaoPaciente(new Request('http://localhost/preview?tenantId=alheio&versaoId=alheia'), props);
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(chamado, 1);
  } finally { restaurarFetch(original); __clearCookies(); }
});

test('PA06 revisão e publicação preservam precondição e conflito sem retry', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch;
  const chamadas: string[] = [];
  const corpo = JSON.stringify({ rascunhoIdEsperado: 'geracao-sintetica', rascunhoRevisaoEsperada: 7 });
  global.fetch = (async (_entrada: unknown, init?: RequestInit) => {
    chamadas.push(String(init?.body));
    return Response.json({ message: 'Conflito de edição' }, { status: 409 });
  }) as typeof global.fetch;
  try {
    for (const rota of [revisarPlano, publicarPlano]) {
      const resposta = await rota(new Request('http://localhost/api/transicao', { method: 'POST', body: corpo }), { params: Promise.resolve({ id: 'p', planoId: 'pl' }) });
      assert.equal(resposta.status, 409);
      assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    }
    assert.deepEqual(chamadas, [corpo, corpo]);
  } finally { restaurarFetch(original); }
});

test('PA06 edição exige gerenciar, preserva escopo, documento, status e no-store', async () => {
  const { PUT } = await import('../app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/edicao/route');
  const original = global.fetch;
  const corpo = JSON.stringify({ rascunhoIdEsperado: 'g', rascunhoRevisaoEsperada: 1, documento: { schemaVersao: 1, refeicoes: [] } });
  const chamadas: string[] = [];
  global.fetch = (async (url: unknown, init?: RequestInit) => {
    chamadas.push(String(url)); assert.equal(init?.method, 'PUT'); assert.equal(init?.body, corpo);
    return Response.json({ message: 'Conflito sintético' }, { status: 409 });
  }) as typeof global.fetch;
  const params = { params: Promise.resolve({ id: 'paciente/1', planoId: 'plano/1' }) };
  const request = () => new Request('http://localhost/api/edicao', { method: 'PUT', body: corpo });
  try {
    __clearCookies(); assert.equal((await PUT(request(), params)).status, 401);
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler'])); assert.equal((await PUT(request(), params)).status, 403);
    assert.equal(chamadas.length, 0);
    __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
    const resposta = await PUT(request(), params);
    assert.equal(resposta.status, 409); assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(chamadas, ['http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/rascunho/edicao']);
  } finally { restaurarFetch(original); }
});

test('FOOD01 BFF lista medidas com paginação allowlist, UUID, sessão e no-store', async () => {
  const original = global.fetch;
  let url = '';
  global.fetch = (async (entrada: string | URL | Request) => {
    url = String(entrada);
    return Response.json({ itens: [], total: 0, pagina: 2, limite: 10 });
  }) as typeof global.fetch;
  const params = { params: Promise.resolve({ alimentoId: '7a1bb690-b95b-4c9f-b179-06fa8e8d5030' }) };
  try {
    __clearCookies();
    assert.equal((await listarMedidasCaseiras(new Request('http://localhost/api/medidas'), params)).status, 401);
    __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
    assert.equal((await listarMedidasCaseiras(new Request('http://localhost/api/medidas'), params)).status, 403);
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
    const resposta = await listarMedidasCaseiras(new Request('http://localhost/api/medidas?pagina=2&limite=10&tenantId=outro'), params);
    assert.equal(resposta.status, 200);
    assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(url, 'http://backend.octaclin.local/planos-alimentares/alimentos/7a1bb690-b95b-4c9f-b179-06fa8e8d5030/medidas-caseiras?pagina=2&limite=10');
    const invalida = await listarMedidasCaseiras(new Request('http://localhost/api/medidas'), { params: Promise.resolve({ alimentoId: '../segredo' }) });
    assert.equal(invalida.status, 400);
  } finally { restaurarFetch(original); __clearCookies(); }
});

test('FOOD01 BFF cria e edita medidas somente com gerenciar, body limitado e UUIDs', async () => {
  const original = global.fetch;
  const chamadas: Array<{ url: string; method?: string; body?: string }> = [];
  global.fetch = (async (entrada: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(entrada), method: init?.method, body: String(init?.body ?? '') });
    return Response.json({ id: 'measure-id' });
  }) as typeof global.fetch;
  const paramsColecao = { params: Promise.resolve({ alimentoId: '7a1bb690-b95b-4c9f-b179-06fa8e8d5030' }) };
  const paramsItem = { params: Promise.resolve({ alimentoId: '7a1bb690-b95b-4c9f-b179-06fa8e8d5030', medidaId: '45c4bc05-7e40-4807-9b75-df8c2e97a70c' }) };
  const corpo = JSON.stringify({ chaveIdempotencia: '098ff2e3-0010-4ec3-a684-926450e047aa', nome: 'colher', quantidadeReferencia: 1, pesoReferenciaGramas: 25 });
  try {
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
    assert.equal((await criarMedidaCaseira(new Request('http://localhost/api/medidas', { method: 'POST', body: corpo }), paramsColecao)).status, 403);
    assert.equal((await editarMedidaCaseira(new Request('http://localhost/api/medidas', { method: 'PATCH', body: corpo }), paramsItem)).status, 403);
    assert.equal(chamadas.length, 0);
    __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
    const criada = await criarMedidaCaseira(new Request('http://localhost/api/medidas', { method: 'POST', body: corpo }), paramsColecao);
    assert.equal(criada.status, 200);
    assert.equal(criada.headers.get('Cache-Control'), 'private, no-store');
    const editada = await editarMedidaCaseira(new Request('http://localhost/api/medidas', { method: 'PATCH', body: corpo }), paramsItem);
    assert.equal(editada.status, 200);
    assert.deepEqual(chamadas, [
      { url: 'http://backend.octaclin.local/planos-alimentares/alimentos/7a1bb690-b95b-4c9f-b179-06fa8e8d5030/medidas-caseiras', method: 'POST', body: corpo },
      { url: 'http://backend.octaclin.local/planos-alimentares/alimentos/7a1bb690-b95b-4c9f-b179-06fa8e8d5030/medidas-caseiras/45c4bc05-7e40-4807-9b75-df8c2e97a70c', method: 'PATCH', body: corpo }
    ]);
    const grande = await criarMedidaCaseira(new Request('http://localhost/api/medidas', { method: 'POST', body: 'x'.repeat(4097) }), paramsColecao);
    assert.equal(grande.status, 413);
    const uuidInvalido = await editarMedidaCaseira(new Request('http://localhost/api/medidas', { method: 'PATCH', body: '{}' }), { params: Promise.resolve({ alimentoId: 'x', medidaId: 'y' }) });
    assert.equal(uuidInvalido.status, 400);
  } finally { restaurarFetch(original); __clearCookies(); }
});

test('FOOD01 BFF responde falha de backend sem detalhes e com no-store', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch;
  global.fetch = (async () => { throw new Error('erro interno sintético com detalhe privado'); }) as typeof global.fetch;
  try {
    const resposta = await listarMedidasCaseiras(new Request('http://localhost/api/medidas'), { params: Promise.resolve({ alimentoId: '7a1bb690-b95b-4c9f-b179-06fa8e8d5030' }) });
    assert.equal(resposta.status, 502);
    assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(await resposta.json(), { mensagem: 'Não foi possível conectar ao backend configurado para esta sessão.' });
  } finally { restaurarFetch(original); __clearCookies(); }
});

const idGrupoFood04='70000000-0000-4000-8000-000000000001';
const requestGrupoFood04=(body:unknown)=>new Request('http://localhost/api/grupos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
test('FOOD04 BFF nega sem sessão/capacidade administrativa antes de fetch',async()=>{
  const original=global.fetch;let calls=0;global.fetch=(async()=>{calls++;return Response.json({});})as typeof global.fetch;
  try{
    __clearCookies();assert.equal((await consultarGruposFood04(requestGrupoFood04({}))).status,401);
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));assert.equal((await consultarGruposAdminFood04(requestGrupoFood04({}))).status,403);
    assert.equal(calls,0);
  }finally{restaurarFetch(original);}
});
test('FOOD04 BFF admin usa capacidade própria e projeção sem campos internos',async()=>{
  __setCookies(cookiesSessaoValida(['grupos_substituicoes.administrar']));
  const original=global.fetch;let path='';
  global.fetch=(async(url:unknown)=>{path=String(url);return Response.json({itens:[{id:idGrupoFood04,nome:'Grupo sintético',escopo:'clinica',estado:'ativo',revisao:1,quantidadeEntradas:1,podeEditar:true,favorito:false,tenantId:'interno-nao-projetar',origemCopia:'interno-nao-projetar',conteudoCriptografado:'interno-nao-projetar'}],total:1,pagina:1,limite:25});})as typeof global.fetch;
  try{
    const r=await consultarGruposAdminFood04(requestGrupoFood04({}));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');
    assert.match(path,/grupos-substituicoes-administracao\/consulta$/);assert.doesNotMatch(JSON.stringify(await r.json()),/interno-nao-projetar/);
  }finally{restaurarFetch(original);}
});
test('FOOD04 BFF recusa propriedades de identidade, conteúdo excessivo e UUID inseguro',async()=>{
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));const original=global.fetch;let calls=0;global.fetch=(async()=>{calls++;return Response.json({});})as typeof global.fetch;
  try{
    assert.equal((await criarGrupoFood04(requestGrupoFood04({tenantId:idGrupoFood04}))).status,400);
    assert.equal((await criarGrupoFood04(requestGrupoFood04({nome:'x'.repeat(100000)}))).status,413);
    assert.equal((await editarGrupoFood04(requestGrupoFood04({revisaoEsperada:1,estado:'ativo'}),{params:Promise.resolve({grupoId:'../outro'})})).status,400);
    assert.equal(calls,0);
  }finally{restaurarFetch(original);}
});
test('FOOD04 BFF não repassa detalhes internos de falha do backend',async()=>{
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));const original=global.fetch;global.fetch=(async()=>Response.json({message:'interno-nao-projetar',stack:'interno-nao-projetar'},{status:500}))as typeof global.fetch;
  try{const r=await consultarGruposFood04(requestGrupoFood04({}));assert.equal(r.status,500);assert.doesNotMatch(JSON.stringify(await r.json()),/interno-nao-projetar/);}
  finally{restaurarFetch(original);}
});

test('FOOD04 BFF rejeita grupo pessoal na resposta administrativa e escalares adulterados',async()=>{
  __setCookies(cookiesSessaoValida(['grupos_substituicoes.administrar']));const original=global.fetch;
  try{
    for(const extra of [{escopo:'pessoal'},{descricao:{conteudo:'interno-nao-projetar'}}]){
      global.fetch=(async()=>Response.json({itens:[{id:idGrupoFood04,nome:'Grupo sintético',escopo:'clinica',estado:'ativo',revisao:1,quantidadeEntradas:1,podeEditar:true,favorito:false,...extra}],total:1,pagina:1,limite:25}))as typeof global.fetch;
      const r=await consultarGruposAdminFood04(requestGrupoFood04({}));assert.equal(r.status,503);assert.doesNotMatch(JSON.stringify(await r.json()),/interno-nao-projetar/);
    }
  }finally{restaurarFetch(original);}
});

test('FOOD04 BFF fonte administrativa não abre biblioteca pessoal e projeta composição mínima',async()=>{
  const original=global.fetch;let caminho='';
  global.fetch=(async(url:unknown)=>{caminho=String(url);return Response.json({itens:[{id:idGrupoFood04,origem:'custom',alimentoId:idGrupoFood04,revisao:1,nome:'Produto sintético',profissionalId:'interno-nao-projetar',composicao:{descricao:'Produto sintético',nutrientesPor100g:{energiaKcal:100,owner:'interno-nao-projetar'},composicaoCustom:'interno-nao-projetar'}}],total:1,pagina:1,limite:25});})as typeof global.fetch;
  try{
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));assert.equal((await consultarFontesGruposFood04(requestGrupoFood04({origem:'custom',busca:'produto'}))).status,403);
    __setCookies(cookiesSessaoValida(['grupos_substituicoes.administrar']));const r=await consultarFontesGruposFood04(requestGrupoFood04({origem:'custom',busca:'produto'}));
    assert.equal(r.status,200);assert.match(caminho,/administracao\/alimentos\/consulta$/);assert.doesNotMatch(JSON.stringify(await r.json()),/interno-nao-projetar/);
  }finally{restaurarFetch(original);}
});

test('FOOD05 BFF sessão/permissão, corpo limitado, cancelamento e erros sanitizados',async()=>{
 const original=global.fetch;const chamadas:Array<{url:string;init?:RequestInit}>=[];
 global.fetch=(async(url:string|URL|Request,init?:RequestInit)=>{chamadas.push({url:String(url),init});return Response.json({alternativas:[]});}) as typeof global.fetch;
 const parametros={params:Promise.resolve({id:'paciente/1',planoId:'plano/1'})};
 const req=(body='{}',signal?:AbortSignal)=>new Request('http://localhost/previa',{method:'POST',body,signal});
 try{
  __clearCookies();assert.equal((await preverFood05(req(),parametros)).status,401);
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));assert.equal((await preverFood05(req(),parametros)).status,403);assert.equal(chamadas.length,0);
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar','planos_alimentares.ler']));
  assert.equal((await preverFood05(req('x'.repeat(96*1024+1)),parametros)).status,413);assert.equal(chamadas.length,0);
  const ctrl=new AbortController(),request=req('{"sintetico":true}',ctrl.signal);const r=await preverFood05(request,parametros);
  assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(chamadas[0].url,'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/plano%2F1/equivalencias/previa');
  assert.equal(chamadas[0].init?.body,'{"sintetico":true}');assert.equal(chamadas[0].init?.cache,'no-store');assert.equal(chamadas[0].init?.signal,request.signal);
  await obterPreferenciasFood05(new Request('http://localhost/preferencias'));
  assert.equal(chamadas[1].url,'http://backend.octaclin.local/profissionais/me/preferencias-equivalencia');
  assert.equal((await salvarPreferenciasFood05(new Request('http://localhost/preferencias',{method:'PUT',body:'x'.repeat(4097)}))).status,413);
  global.fetch=(async()=>{throw new Error('CHAVE_E_DADO_PRIVADO');}) as typeof global.fetch;
  const erro=await preverFood05(req(),parametros);assert.equal(erro.status,502);assert.doesNotMatch(await erro.text(),/CHAVE_E_DADO_PRIVADO/);
 }finally{restaurarFetch(original);__clearCookies();}
});

test('FOOD05 cliente usa POST privado/cancelável e preferências me sem IDs no corpo',async()=>{
 const original=global.fetch,c=new AbortController();const chamadas:Array<{url:string;init?:RequestInit}>=[];
 global.fetch=(async(url:string|URL|Request,init?:RequestInit)=>{chamadas.push({url:String(url),init});return Response.json({});}) as typeof global.fetch;
 try{
  await preverEquivalenciasPlano('p/1','pl/1',{} as Parameters<typeof preverEquivalenciasPlano>[2],c.signal);await obterPreferenciasEquivalencia(c.signal);await salvarPreferenciasEquivalencia({revisaoEsperada:0,preferencias:{} as Parameters<typeof salvarPreferenciasEquivalencia>[0]['preferencias']},c.signal);
  assert.deepEqual(chamadas.map(x=>[x.url,x.init?.method,x.init?.cache]),[['/api/pacientes/p%2F1/planos-alimentares/pl%2F1/equivalencias/previa','POST','no-store'],['/api/profissionais/me/preferencias-equivalencia',undefined,'no-store'],['/api/profissionais/me/preferencias-equivalencia','PUT','no-store']]);assert.ok(chamadas.every(x=>x.init?.signal===c.signal));
  global.fetch=(async()=>new Response('<html>PRIVADO</html>',{status:500})) as typeof global.fetch;
  await assert.rejects(()=>preverEquivalenciasPlano('p','pl',{} as Parameters<typeof preverEquivalenciasPlano>[2]),e=>e instanceof Error&&!e.message.includes('PRIVADO'));
 }finally{restaurarFetch(original);}
});

test('FOOD07 BFF rejeita escopo/contexto injetado antes de encaminhar compartilhamento', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch; let chamadas = 0;
  global.fetch = (async () => { chamadas++; return Response.json({ quantidade: 1, agendadoPara: null, itens: [] }); }) as typeof fetch;
  try {
    const r = await compartilharReceitasFood07(new Request('http://localhost/api/receitas/compartilhamentos', { method: 'POST', body: JSON.stringify({ tenantId: 'injetado' }) }));
    assert.equal(r.status, 400); assert.equal(chamadas, 0);
  } finally { restaurarFetch(original); }
});
test('FOOD07 BFF limita compartilhamento mesmo sem content-length', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original = global.fetch; let chamadas = 0;
  global.fetch = (async () => { chamadas++; return Response.json({ quantidade: 0, agendadoPara: null, itens: [] }); }) as typeof fetch;
  try {
    const r = await compartilharReceitasFood07(new Request('http://localhost/api/receitas/compartilhamentos', { method: 'POST', body: 'x'.repeat(512 * 1024 + 1) }));
    assert.equal(r.status, 413); assert.equal(chamadas, 0); assert.equal(r.headers.get('cache-control'), 'private, no-store');
  } finally { restaurarFetch(original); }
});
test('FOOD07 cliente expõe consulta POST e prévia por body', () => {
  const api = receitasFood07Api as unknown as Record<string, unknown>;
  assert.equal(typeof api.consultarReceitasNutricionais, 'function');
  assert.equal(typeof api.preverPorcionamentoReceita, 'function');
});

const FOOD07_R = '10000000-0000-4000-8000-000000000001';
const FOOD07_P = '10000000-0000-4000-8000-000000000002';
const FOOD07_K = '10000000-0000-4000-8000-000000000003';
function pedidoFood07() { return { pacienteId: FOOD07_P, chaveIdempotencia: FOOD07_K, receitaIds: [FOOD07_R], versoesEsperadas: [{ receitaId: FOOD07_R, versao: 1 }], canais: ['portal'] }; }
function respostaPreviaFood07() { return {
  receitaId: FOOD07_R, versao: 1, fingerprint: 'a'.repeat(64), estado: 'calculavel', porcoesDesejadas: 1.5, baseQuantidades: 'receita_inteira', rendimentoOriginalPorcoes: 4,
  fatorExato: { numerador: '3', denominador: '8', contextoCompartilhamento: 'NAO_PUBLICO' },
  itens: [{ alimentoComposicaoId: FOOD07_R, descricao: 'Ingrediente sintético', quantidade: 1.5, unidade: 'colher', porcaoGramas: 37.5,
    nutrientesPor100g: { energiaKcal: 100 }, contextoCompartilhamento: 'NAO_PUBLICO', substituicoes: [] }], avisos: [],
  totais: { energiaKcal: { estado: 'conhecido', valor: 37.5, unidade: 'kcal' }, proteinasG: { estado: 'ausente', unidade: 'g' }, carboidratosG: { estado: 'ausente', unidade: 'g' }, gordurasG: { estado: 'ausente', unidade: 'g' } },
  denominador: { porcoes: 1.5, descricao: 'Total para as porções solicitadas' },
  fontes: [{ alimentoComposicaoId: FOOD07_R, descricao: 'Ingrediente sintético', preparacao: 'cozido', fonte: { codigo: 'SINTETICA', versao: '1', contextoCompartilhamento: 'NAO_PUBLICO' }, hashRegistro: 'NAO_PUBLICO' }],
  contextoCompartilhamento: 'NAO_PUBLICO'
}; }

test('FOOD07 BFF suporta lote máximo e instruções Unicode serializadas por escape JSON', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const ids = Array.from({ length: 10 }, (_, i) => `10000000-0000-4000-8000-${String(i + 10).padStart(12, '0')}`);
  const dados = { ...pedidoFood07(), receitaIds: ids, versoesEsperadas: ids.map(receitaId => ({ receitaId, versao: 1 })), porcionamentos: ids.map(receitaId => ({ receitaId, porcoesDesejadas: 1.5, fingerprintPrevia: 'a'.repeat(64), confirmacaoConferenciaInstrucoes: true, instrucoesPersonalizadas: '🍋'.repeat(4000) })) };
  const body = JSON.stringify(dados).replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  assert.ok(new TextEncoder().encode(body).byteLength > 256 * 1024);
  const original = global.fetch;
  global.fetch = (async () => Response.json({ quantidade: 10, agendadoPara: null, itens: ids.map(id => ({ id, receitaId: id, status: 'ativo' })) }, { status: 201 })) as typeof fetch;
  try { const r = await compartilharReceitasFood07(new Request('http://localhost/api/receitas/compartilhamentos', { method: 'POST', body })); assert.equal(r.status, 201); }
  finally { restaurarFetch(original); }
});
test('FOOD07 consulta/prévia exigem sessão e permissão antes de consumir body inválido', async () => {
  const original = global.fetch; let chamadas = 0;
  global.fetch = (async () => { chamadas++; return Response.json({}); }) as typeof fetch;
  try {
    for (const sessao of [false, true]) {
      if (sessao) __setCookies(cookiesSessaoValida([])); else __clearCookies();
      const r = await consultarReceitasFood07(new Request('http://localhost/api/receitas/consulta', { method: 'POST', body: 'não-json' }));
      const p = await preverReceitasFood07(new Request('http://localhost/api/receitas/previa', { method: 'POST', body: 'não-json' }), { params: Promise.resolve({ receitaId: FOOD07_R }) });
      assert.deepEqual([r.status, p.status], sessao ? [403, 403] : [401, 401]);
    }
    assert.equal(chamadas, 0);
  } finally { restaurarFetch(original); }
});
test('FOOD07 consulta leva etiqueta no body, limita metadados e não devolve entidade interna', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch; let caminho = '', corpo = '';
  global.fetch = (async (u, init) => { caminho = String(u); corpo = String(init?.body); return Response.json({ itens: [{ id: FOOD07_R, nome: 'Receita sintética', origem: 'clinica', tipo: 'receita', categoria: null, versaoAtual: 1, totalItens: 1, atualizadoEm: '2026-10-29T00:00:00Z', conteudoCriptografado: 'NAO_PUBLICO', metadados: { schemaVersao: 1, etiquetas: ['Etiqueta sintética'], contextoCompartilhamento: 'NAO_PUBLICO' } }], total: 1, pagina: 1, limite: 25, tenantId: 'NAO_PUBLICO' }); }) as typeof fetch;
  try {
    const r = await consultarReceitasFood07(new Request('http://localhost/api/receitas/consulta', { method: 'POST', body: JSON.stringify({ etiqueta: 'Etiqueta sintética' }) }));
    assert.equal(r.status, 200); assert.equal(caminho, 'http://backend.octaclin.local/planos-alimentares/receitas/consulta');
    assert.deepEqual(JSON.parse(corpo), { etiqueta: 'Etiqueta sintética' }); assert.equal(r.headers.get('cache-control'), 'private, no-store');
    assert.doesNotMatch(JSON.stringify(await r.json()), /NAO_PUBLICO|conteudoCriptografado|tenantId|contextoCompartilhamento/);
  } finally { restaurarFetch(original); }
});
test('FOOD07 prévia preserva indicador ausente e filtra contexto em todos os níveis', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch; global.fetch = (async () => Response.json(respostaPreviaFood07())) as typeof fetch;
  try {
    const r = await preverReceitasFood07(new Request('http://localhost/api/receitas/previa', { method: 'POST', body: JSON.stringify({ versaoEsperada: 1, porcoesDesejadas: 1.5 }) }), { params: Promise.resolve({ receitaId: FOOD07_R }) });
    assert.equal(r.status, 200); const p = await r.json(); assert.deepEqual(p.totais.proteinasG, { estado: 'ausente', unidade: 'g' });
    assert.equal(p.totais.energiaKcal.valor, 37.5); assert.doesNotMatch(JSON.stringify(p), /NAO_PUBLICO|contextoCompartilhamento|hashRegistro/);
  } finally { restaurarFetch(original); }
});
test('FOOD07 bodies inválidos, query arbitrária e limite8KiB não chegam ao backend', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original = global.fetch; let chamadas = 0; global.fetch = (async () => { chamadas++; return Response.json({}); }) as typeof fetch;
  try {
    for (const body of ['null', '[]', '{', '{"tenantId":"fora"}', '{"pagina":"1"}', '{"etiqueta":null}']) {
      assert.equal((await consultarReceitasFood07(new Request('http://localhost/api/receitas/consulta', { method: 'POST', body }))).status, 400);
    }
    assert.equal((await consultarReceitasFood07(new Request('http://localhost/api/receitas/consulta?etiqueta=fora', { method: 'POST', body: '{}' }))).status, 400);
    assert.equal((await consultarReceitasFood07(new Request('http://localhost/api/receitas/consulta', { method: 'POST', body: 'x'.repeat(8193) }))).status, 413);
    const props = { params: Promise.resolve({ receitaId: FOOD07_R }) };
    assert.equal((await preverReceitasFood07(new Request('http://localhost/api/receitas/previa', { method: 'POST', body: '{"versaoEsperada":1,"porcoesDesejadas":1.5,"fator":1}' }), props)).status, 400);
    assert.equal(chamadas, 0);
  } finally { restaurarFetch(original); }
});
test('FOOD07 resposta grande/inválida e erro backend não expõem conteúdo', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler'])); const original = global.fetch;
  try {
    for (const resposta of [new Response('x'.repeat(512 * 1024 + 1)), Response.json({ itens: 'NAO_PUBLICO' })]) {
      global.fetch = (async () => resposta) as typeof fetch;
      const r = await consultarReceitasFood07(new Request('http://localhost/api/receitas/consulta', { method: 'POST', body: '{}' }));
      assert.equal(r.status, 503); assert.doesNotMatch(await r.text(), /NAO_PUBLICO/);
    }
    global.fetch = (async () => Response.json({ message: 'NAO_PUBLICO' }, { status: 409 })) as typeof fetch;
    const r = await consultarReceitasFood07(new Request('http://localhost/api/receitas/consulta', { method: 'POST', body: '{}' }));
    assert.equal(r.status, 409); assert.doesNotMatch(await r.text(), /NAO_PUBLICO/);
  } finally { restaurarFetch(original); }
});
test('FOOD07 cliente usa POST sem etiqueta em URL e propaga AbortSignal/no-store', async () => {
  const original = global.fetch, chamadas: Array<{ url: string; init?: RequestInit }> = [], ctl = new AbortController();
  global.fetch = (async (u, init) => { chamadas.push({ url: String(u), init }); return Response.json({}); }) as typeof fetch;
  try {
    await receitasFood07Api.consultarReceitasNutricionais({ etiqueta: 'Etiqueta sintética' }, ctl.signal);
    await receitasFood07Api.preverPorcionamentoReceita(FOOD07_R, { versaoEsperada: 1, porcoesDesejadas: 1.5 }, ctl.signal);
    assert.deepEqual(chamadas.map(c => c.url), ['/api/planos-alimentares/receitas/consulta', `/api/planos-alimentares/receitas/${FOOD07_R}/previa-porcionamento`]);
    for (const c of chamadas) { assert.equal(c.init?.method, 'POST'); assert.equal(c.init?.cache, 'no-store'); assert.equal(c.init?.signal, ctl.signal); }
    assert.deepEqual(JSON.parse(String(chamadas[0].init?.body)), { etiqueta: 'Etiqueta sintética' });
  } finally { restaurarFetch(original); }
});

test('FOOD06 BFF encaminha análise factual protegida e mantém resposta sem cache', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original=global.fetch;
  let chamada: {url:string;body?:string}|undefined;
  const analise={schemaVersao:1,comparacoes:{estado:'indisponivel',motivo:'referencias_nao_habilitadas'}};
  global.fetch=(async(url:string|URL|Request,init?:RequestInit)=>{chamada={url:String(url),body:init?.body?.toString()};return Response.json(analise);}) as typeof global.fetch;
  try {
    const corpo=JSON.stringify({selecoes:[]});
    const r=await analisarMicronutrientesFood06(new Request('http://localhost/api/analise',{method:'POST',body:corpo}),{params:Promise.resolve({id:'paciente/1'})});
    assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
    assert.deepEqual(await r.json(),analise);
    assert.deepEqual(chamada,{url:'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/analise-micronutrientes',body:corpo});
  } finally {restaurarFetch(original);}
});

test('FOOD06 BFF nega sessão/permissão ausente e payload maior que 64KiB sem chamar backend', async () => {
  const original=global.fetch;let chamadas=0;
  global.fetch=(async()=>{chamadas++;return Response.json({});}) as typeof global.fetch;
  try {
    __setCookies({});
    const request=(body='{}')=>new Request('http://localhost/api/analise',{method:'POST',body});
    const props={params:Promise.resolve({id:'paciente-1'})};
    assert.equal((await analisarMicronutrientesFood06(request(),props)).status,401);
    __setCookies(cookiesSessaoValida(['pacientes.ler']));
    assert.equal((await analisarMicronutrientesFood06(request(),props)).status,403);
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
    const grande=await analisarMicronutrientesFood06(request('x'.repeat(65*1024)),props);
    assert.equal(grande.status,413);assert.equal(grande.headers.get('Cache-Control'),'private, no-store');
    assert.equal(chamadas,0);
  } finally {restaurarFetch(original);}
});

test('FOOD06 BFF preserva conflito sem retry automático', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original=global.fetch;let chamadas=0;
  global.fetch=(async()=>{chamadas++;return Response.json({message:'Seleção alterada.'},{status:409});}) as typeof global.fetch;
  try {
    const r=await analisarMicronutrientesFood06(new Request('http://localhost/api/analise',{method:'POST',body:'{"selecoes":[]}'}),{params:Promise.resolve({id:'paciente-1'})});
    assert.equal(r.status,409);assert.equal(chamadas,1);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
  } finally {restaurarFetch(original);}
});

test('FOOD06 detalhe BFF encaminha análise factual protegida e mantém resposta sem cache', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original=global.fetch;
  let chamada: {url:string;body?:string}|undefined;
  const analise={schemaVersao:1,comparacoes:{estado:'indisponivel',motivo:'referencias_nao_habilitadas'}};
  global.fetch=(async(url:string|URL|Request,init?:RequestInit)=>{chamada={url:String(url),body:init?.body?.toString()};return Response.json(analise);}) as typeof global.fetch;
  try {
    const corpo=JSON.stringify({selecoes:[],codigo:'calcioMg',pagina:1,limite:50,ordem:'contribuicao'});
    const r=await detalharMicronutrientesFood06(new Request('http://localhost/api/analise',{method:'POST',body:corpo}),{params:Promise.resolve({id:'paciente/1'})});
    assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
    assert.deepEqual(await r.json(),analise);
    assert.deepEqual(chamada,{url:'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/analise-micronutrientes/contribuicoes',body:corpo});
  } finally {restaurarFetch(original);}
});

test('FOOD06 detalhe BFF nega sessão/permissão ausente e payload maior que 64KiB sem chamar backend', async () => {
  const original=global.fetch;let chamadas=0;
  global.fetch=(async()=>{chamadas++;return Response.json({});}) as typeof global.fetch;
  try {
    __setCookies({});
    const request=(body='{}')=>new Request('http://localhost/api/analise',{method:'POST',body});
    const props={params:Promise.resolve({id:'paciente-1'})};
    assert.equal((await detalharMicronutrientesFood06(request(),props)).status,401);
    __setCookies(cookiesSessaoValida(['pacientes.ler']));
    assert.equal((await detalharMicronutrientesFood06(request(),props)).status,403);
    __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
    const grande=await detalharMicronutrientesFood06(request('x'.repeat(65*1024)),props);
    assert.equal(grande.status,413);assert.equal(grande.headers.get('Cache-Control'),'private, no-store');
    assert.equal(chamadas,0);
  } finally {restaurarFetch(original);}
});

test('FOOD06 detalhe BFF preserva conflito sem retry automático', async () => {
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  const original=global.fetch;let chamadas=0;
  global.fetch=(async()=>{chamadas++;return Response.json({message:'Seleção alterada.'},{status:409});}) as typeof global.fetch;
  try {
    const r=await detalharMicronutrientesFood06(new Request('http://localhost/api/analise',{method:'POST',body:'{"selecoes":[]}'}),{params:Promise.resolve({id:'paciente-1'})});
    assert.equal(r.status,409);assert.equal(chamadas,1);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
  } finally {restaurarFetch(original);}
});

test('FOOD06 M12-2 cenários: destino, encode, corpo, autorização, no-store e limite de corpo',async()=>{
 __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
 const original=global.fetch;let url='',corpo:unknown,cache:unknown,chamadas=0;
 global.fetch=(async(input,init)=>{chamadas++;url=String(input);corpo=init?.body;cache=init?.cache;return Response.json({schemaVersao:1});}) as typeof global.fetch;
 try{
  const r=await cenariosRascunho(new Request('http://localhost/api/cenarios',{method:'POST',body:'{"alternativas":"sintetica"}'}),{params:Promise.resolve({id:'paciente/1',planoId:'plano/2'})});
  assert.equal(r.status,200);assert.ok(url.endsWith('/pacientes/paciente%2F1/planos-alimentares/plano%2F2/rascunho/cenarios'));
  assert.equal(corpo,'{"alternativas":"sintetica"}');assert.equal(cache,'no-store');assert.match(r.headers.get('Cache-Control')??'',/no-store/);
  chamadas=0;
  const grande=await cenariosRascunho(new Request('http://localhost/api/cenarios',{method:'POST',body:'é'.repeat(8193)}),{params:Promise.resolve({id:'paciente',planoId:'plano'})});
  assert.equal(grande.status,413);assert.equal(chamadas,0);assert.match(grande.headers.get('Cache-Control')??'',/no-store/);
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  assert.equal((await cenariosRascunho(new Request('http://localhost/api/cenarios',{method:'POST',body:'{}'}),{params:Promise.resolve({id:'paciente',planoId:'plano'})})).status,403);
  __clearCookies();
  assert.equal((await cenariosRascunho(new Request('http://localhost/api/cenarios',{method:'POST',body:'{}'}),{params:Promise.resolve({id:'paciente',planoId:'plano'})})).status,401);
  assert.equal(chamadas,0);
 }finally{restaurarFetch(original);__clearCookies();}
});

test('FOOD06 M12-3 aplicar cenário: destino, encode, corpo, autorização, no-store e limite de corpo',async()=>{
 __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
 const original=global.fetch;let url='',corpo:unknown,cache:unknown,metodo:unknown,chamadas=0;
 global.fetch=(async(input,init)=>{chamadas++;url=String(input);corpo=init?.body;cache=init?.cache;metodo=init?.method;return Response.json({id:'draft-1'});}) as typeof global.fetch;
 const params=(id='paciente',planoId='plano')=>({params:Promise.resolve({id,planoId})});
 try{
  const r=await aplicarCenarioRascunho(new Request('http://localhost/api/aplicar',{method:'POST',body:'{"operacoes":"sintetica"}'}),params('paciente/1','plano/2'));
  assert.equal(r.status,200);assert.ok(url.endsWith('/pacientes/paciente%2F1/planos-alimentares/plano%2F2/rascunho/cenarios/aplicar'));
  assert.equal(metodo,'POST');assert.equal(corpo,'{"operacoes":"sintetica"}');assert.equal(cache,'no-store');assert.match(r.headers.get('Cache-Control')??'',/no-store/);
  global.fetch=(async()=>{chamadas++;return Response.json({message:'sintetico'},{status:409});}) as typeof global.fetch;
  const conflito=await aplicarCenarioRascunho(new Request('http://localhost/api/aplicar',{method:'POST',body:'{}'}),params());
  assert.equal(conflito.status,409);assert.match(conflito.headers.get('Cache-Control')??'',/no-store/);
  chamadas=0;
  const grande=await aplicarCenarioRascunho(new Request('http://localhost/api/aplicar',{method:'POST',body:'é'.repeat(8193)}),params());
  assert.equal(grande.status,413);assert.equal(chamadas,0);assert.match(grande.headers.get('Cache-Control')??'',/no-store/);
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
  assert.equal((await aplicarCenarioRascunho(new Request('http://localhost/api/aplicar',{method:'POST',body:'{}'}),params())).status,403);
  __clearCookies();
  assert.equal((await aplicarCenarioRascunho(new Request('http://localhost/api/aplicar',{method:'POST',body:'{}'}),params())).status,401);
  assert.equal(chamadas,0);
 }finally{restaurarFetch(original);__clearCookies();}
});

test('FOOD06 R4-F06-03 cenários: envelope com tenantId, pacienteId, não objeto ou JSON inválido dá 400 sem chamar o backend',async()=>{
 __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
 const original=global.fetch;let chamadas=0;
 global.fetch=(async()=>{chamadas++;return Response.json({schemaVersao:1});}) as typeof global.fetch;
 const params={params:Promise.resolve({id:'paciente',planoId:'plano'})};
 try{
  for(const rota of [cenariosRascunho,aplicarCenarioRascunho]){
   for(const body of ['{"tenantId":"tenant-sintetico","alternativas":[]}','{"pacienteId":"paciente-sintetico","operacoes":[]}','[]','null','"texto"','{nao-json']){
    const r=await rota(new Request('http://localhost/api/cenarios',{method:'POST',body}),params);
    assert.equal(r.status,400,body);assert.match(r.headers.get('Cache-Control')??'',/no-store/);
    assert.deepEqual(await r.json(),{mensagem:'Solicitação inválida.'});
   }
  }
  assert.equal(chamadas,0);
  assert.equal((await cenariosRascunho(new Request('http://localhost/api/cenarios',{method:'POST',body:'{"alternativas":[{"tenantIdSintetico":1}]}'}),params)).status,200);
  assert.equal(chamadas,1);
 }finally{restaurarFetch(original);__clearCookies();}
});

for (const [nome,rota,sufixo] of [['prévia',previaMicros,''],['confirmação',confirmarMicros,'/confirmar']] as const) {
 test(`FOOD06 ${nome}: destino, encode, corpo, autorização e no-store`,async()=>{
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original=global.fetch;
  let url='',corpo:unknown,cache:unknown;
  global.fetch=(async(input,init)=>{url=String(input);corpo=init?.body;cache=init?.cache;return Response.json({schemaVersao:1});}) as typeof global.fetch;
  try{
   const r=await rota(new Request('http://localhost/api/previa',{method:'POST',body:'{"operacao":"sintetica"}'}),{params:Promise.resolve({id:'paciente/1',planoId:'plano/2'})});
   assert.equal(r.status,200);assert.ok(url.endsWith('/pacientes/paciente%2F1/planos-alimentares/plano%2F2/rascunho/previa-micronutrientes'+sufixo));
   assert.equal(corpo,'{"operacao":"sintetica"}');assert.equal(cache,'no-store');assert.match(r.headers.get('Cache-Control')??'',/no-store/);
   url='';__setCookies(cookiesSessaoValida(['planos_alimentares.ler']));
   const negado=await rota(new Request('http://localhost/api/previa',{method:'POST',body:'{}'}),{params:Promise.resolve({id:'paciente',planoId:'plano'})});
   assert.equal(negado.status,403);assert.equal(url,'');
   __clearCookies();
   assert.equal((await rota(new Request('http://localhost/api/previa',{method:'POST',body:'{}'}),{params:Promise.resolve({id:'paciente',planoId:'plano'})})).status,401);
   assert.equal(url,'');
  }finally{restaurarFetch(original);__clearCookies();}
 });
 test(`FOOD06 ${nome}: limita corpo por bytes e não chama backend`,async()=>{
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));const original=global.fetch;let chamou=false;
  global.fetch=(async()=>{chamou=true;return Response.json({});}) as typeof global.fetch;
  try{
   const r=await rota(new Request('http://localhost/api/previa',{method:'POST',body:'é'.repeat(4097)}),{params:Promise.resolve({id:'paciente',planoId:'plano'})});
   assert.equal(r.status,413);assert.equal(chamou,false);assert.match(r.headers.get('Cache-Control')??'',/no-store/);
  }finally{restaurarFetch(original);__clearCookies();}
 });
}

for (const [nome,rota] of [['prévia',previaMicros],['confirmação',confirmarMicros]] as const) {
 test(`FOOD06 receita ${nome}: encaminha o comando e mantém conflito sem retry`,async()=>{
  __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));
  const original=global.fetch;let chamadas=0;
  const comando={rascunhoIdEsperado:'10000000-0000-4000-8000-000000000001',rascunhoRevisaoEsperada:3,ativacaoRevisaoEsperada:1,operacao:{tipo:'inserir_receita',refeicaoChave:'refeicao',receitaId:'10000000-0000-4000-8000-000000000002',receitaVersaoEsperada:4,porcoesDesejadas:1.5},...(nome==='confirmação'?{fingerprintEsperado:'a'.repeat(64)}:{})};
  global.fetch=(async(_input,init)=>{chamadas++;assert.deepEqual(JSON.parse(String(init?.body)),comando);assert.equal(init?.cache,'no-store');return Response.json({mensagem:'A receita mudou.'},{status:409});}) as typeof global.fetch;
  try{
   const r=await rota(new Request('http://localhost/api/previa',{method:'POST',body:JSON.stringify(comando)}),{params:Promise.resolve({id:'paciente',planoId:'plano'})});
   assert.equal(r.status,409);assert.equal(chamadas,1);assert.match(r.headers.get('Cache-Control')??'',/no-store/);
  }finally{restaurarFetch(original);__clearCookies();}
 });
}

for(const [nome,acao,fim,perm] of [['relatório',relatorioFactual,'/relatorio','planos_alimentares.gerenciar'],['registro',registrarFactual,'','planos_alimentares.gerenciar'],['listar',listarFactuais,'/listar','planos_alimentares.ler'],['histórico',historicoFactuais,'/historico','planos_alimentares.ler'],['consultar',consultarFactual,'/consultar','planos_alimentares.ler'],['comparar',compararFactuais,'/comparar','planos_alimentares.ler']] as const){
 test(`FOOD06 registros ${nome}: proxy autorizado, body privado e sem query`,async()=>{
  __setCookies(cookiesSessaoValida([perm]));const original=global.fetch;let chamadas=0;
  global.fetch=(async(entrada:string|URL|Request,init?:RequestInit)=>{chamadas++;assert.equal(String(entrada),'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/analises-factuais'+fim);assert.equal(init?.method,'POST');assert.equal(init?.body,'{"registroId":"sintetico"}');return Response.json({schemaVersao:1});}) as typeof fetch;
  try{const r=await acao(new Request('http://localhost/analise?tenantId=alheio',{method:'POST',body:'{"registroId":"sintetico"}'}),{params:Promise.resolve({id:'paciente/1'})});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(chamadas,1);}finally{restaurarFetch(original);__clearCookies();}
 });
 test(`FOOD06 registros ${nome}: sessão/permissão antes de ler corpo`,async()=>{
  const original=global.fetch;let chamadas=0;global.fetch=(async()=>{chamadas++;return Response.json({});}) as typeof fetch;
  const request=()=>new Request('http://localhost/analise',{method:'POST',body:'x'.repeat(17000)}),props={params:Promise.resolve({id:'paciente'})};
  try{__clearCookies();assert.equal((await acao(request(),props)).status,401);__setCookies(cookiesSessaoValida(['pacientes.ler']));assert.equal((await acao(request(),props)).status,403);assert.equal(chamadas,0);}finally{restaurarFetch(original);__clearCookies();}
 });
 test(`FOOD06 registros ${nome}: limita bytes reais sem executar backend`,async()=>{
  __setCookies(cookiesSessaoValida([perm]));const original=global.fetch;let chamadas=0;global.fetch=(async()=>{chamadas++;return Response.json({});}) as typeof fetch;
  try{const r=await acao(new Request('http://localhost/analise',{method:'POST',headers:{'content-length':'1'},body:'€'.repeat(6000)}),{params:Promise.resolve({id:'paciente'})});assert.equal(r.status,413);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(chamadas,0);}finally{restaurarFetch(original);__clearCookies();}
 });
 test(`FOOD06 registros ${nome}: preserva409 e sem retry de negócio`,async()=>{
  __setCookies(cookiesSessaoValida([perm]));const original=global.fetch;let chamadas=0;global.fetch=(async()=>{chamadas++;return Response.json({message:'Reconferir.'},{status:409});}) as typeof fetch;
  try{const r=await acao(new Request('http://localhost/analise',{method:'POST',body:'{}'}),{params:Promise.resolve({id:'paciente'})});assert.equal(r.status,409);assert.equal(chamadas,1);assert.equal(r.headers.get('cache-control'),'private, no-store');}finally{restaurarFetch(original);__clearCookies();}
 });
}
test('FOOD06 registros: erro de upstream não propaga corpo ou detalhes internos',async()=>{
 __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));const original=global.fetch;
 global.fetch=(async()=>new Response('CANARIO_SQL_TOKEN',{status:500,headers:{'content-type':'text/html'}})) as typeof fetch;
 try{const r=await consultarFactual(new Request('http://localhost/analise',{method:'POST',body:'{}'}),{params:Promise.resolve({id:'paciente'})});assert.equal(r.status,502);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.doesNotMatch(await r.text(),/CANARIO_SQL_TOKEN/);}finally{restaurarFetch(original);__clearCookies();}
});

test('FOOD06 registros: JSON de erro upstream preserva status e retira detalhes',async()=>{
 __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));const original=global.fetch;
 global.fetch=(async()=>Response.json({message:'CANARIO_SQL_TOKEN'},{status:500})) as typeof fetch;
 try{const r=await consultarFactual(new Request('http://localhost/analise',{method:'POST',body:'{}'}),{params:Promise.resolve({id:'paciente'})});assert.equal(r.status,500);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.doesNotMatch(await r.text(),/CANARIO_SQL_TOKEN/);}finally{restaurarFetch(original);__clearCookies();}
});
test('FOOD06 registros: leitura interrompida não chama backend nem revela erro',async()=>{
 __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));const original=global.fetch;let chamadas=0;
 global.fetch=(async()=>{chamadas++;return Response.json({});}) as typeof fetch;
 const stream=new ReadableStream<Uint8Array>({start(c){c.error(new Error('CANARIO_STREAM'));}});
 try{const r=await consultarFactual(new Request('http://localhost/analise',{method:'POST',body:stream,duplex:'half'} as RequestInit),{params:Promise.resolve({id:'paciente'})});assert.equal(r.status,400);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.doesNotMatch(await r.text(),/CANARIO_STREAM/);assert.equal(chamadas,0);}finally{restaurarFetch(original);__clearCookies();}
});

test('FOOD06 relatório: leitura isolada não concede exportação',async()=>{
 __setCookies(cookiesSessaoValida(['planos_alimentares.ler']));const original=global.fetch;let chamadas=0;global.fetch=(async()=>{chamadas++;return Response.json({});}) as typeof fetch;
 try{const r=await relatorioFactual(new Request('http://localhost/relatorio',{method:'POST',body:'{}'}),{params:Promise.resolve({id:'paciente'})});assert.equal(r.status,403);assert.equal(chamadas,0);}finally{restaurarFetch(original);__clearCookies();}
});

test('FOOD06 registro: confirmações explícitas permanecem somente no body do proxy autorizado',async()=>{
 __setCookies(cookiesSessaoValida(['planos_alimentares.gerenciar']));const original=global.fetch;
 const body={registro:{chaveIdempotencia:'00000000-0000-4000-8000-000000000001',origem:{planoId:'00000000-0000-4000-8000-000000000002',versaoId:'00000000-0000-4000-8000-000000000003',numero:1,status:'publicada'}},selecao:{ativacaoRevisaoEsperada:1,identidadesRefeicoes:[]},confirmacoes:{populacaoReferencia:'nao_informada',populacaoConfirmada:false,gestacao:'nao_informada',lactacao:'nao_informada',aplicabilidade:'nao_informada',mesmoDiaPlanejado:false,tabagismo:'nao_informado'}};
 let chamadas=0;global.fetch=(async(url:string|URL|Request,init?:RequestInit)=>{chamadas++;assert.equal(String(url),'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/analises-factuais');assert.equal(init?.method,'POST');assert.deepEqual(JSON.parse(String(init?.body)),body);return Response.json({schemaVersao:1});}) as typeof fetch;
 try{const r=await registrarFactual(new Request('http://localhost/analise',{method:'POST',body:JSON.stringify(body)}),{params:Promise.resolve({id:'paciente/1'})});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(chamadas,1);}finally{restaurarFetch(original);__clearCookies();}
});

for(const [nome,acao,body,permissao,fim] of [['relatório contextual',relatorioFactual,{registroId:'registro',versaoRelatorio:2},'planos_alimentares.gerenciar','/relatorio'],['relatório com origem',relatorioFactual,{registroId:'registro',versaoRelatorio:2,incluirOrigem:true},'planos_alimentares.gerenciar','/relatorio'],['histórico contextual',historicoFactuais,{limite:10,incluirContexto:true},'planos_alimentares.ler','/historico'],['histórico com origem',historicoFactuais,{limite:10,incluirOrigem:true},'planos_alimentares.ler','/historico']] as const)test(`FOOD06 ${nome}: negociação explícita fica no body privado`,async()=>{
 __setCookies(cookiesSessaoValida([permissao]));const original=global.fetch;let chamadas=0;
 global.fetch=(async(url:string|URL|Request,init?:RequestInit)=>{chamadas++;assert.equal(String(url),'http://backend.octaclin.local/pacientes/paciente%2F1/planos-alimentares/analises-factuais'+fim);assert.deepEqual(JSON.parse(String(init?.body)),body);return Response.json({schemaVersao:1});}) as typeof fetch;
 try{const r=await acao(new Request('http://localhost/analise',{method:'POST',body:JSON.stringify(body)}),{params:Promise.resolve({id:'paciente/1'})});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(chamadas,1);}finally{restaurarFetch(original);__clearCookies();}
});

const entradaTeorM11={codigo:'ferroMg',porcaoGramas:50,busca:'Arroz',pagina:1,limite:25};
function respostaTeorM11(){return {schemaVersao:1,motorVersao:'food06-consulta-teor-v1',codigo:'ferroMg',porcaoGramas:50,itens:[{alimento:{id:'30000000-0000-4000-8000-000000000001',nome:'Arroz sintético',privado:'CANARIO_INTERNO'},fonte:{id:'40000000-0000-4000-8000-000000000001',codigo:'taco_nepa_unicamp',versao:'synthetic-v1',baseCodigo:'TACO',esquemaVersao:'octaclin-composicao-v2-micros1',aprovador:'CANARIO_INTERNO'},baseGramas:100,porcaoGramas:50,nutriente:{codigo:'ferroMg',rotulo:'Ferro',unidade:'mg',estado:'conhecido',valorPor100g:4,valorPorcao:2,arredondadoParaZero:{por100g:false,porcao:false},privado:'CANARIO_INTERNO'},contextoCifrado:'CANARIO_INTERNO'}],cobertura:{recebidos:1,considerados:1,comValor:1,semValor:0},exclusoes:{fonteInativa:0,direitoNaoAprovado:0,dadosInvalidos:0},ordenacao:{escopo:'lote_consultado',criterio:'teor_apresentado_na_porcao_decrescente',precisaoDecimal:8,desempate:'identificador_ascendente',desconhecidos:'ao_final'},individualizacao:{estado:'bloqueada',motivo:'contrato_restricoes_nao_validado'},paginacao:{pagina:1,limite:25,temProxima:false,ordemSelecao:'nome_identificador',ordenacaoTeor:'somente_pagina',visao:'catalogo_atual_sem_snapshot'},privado:'CANARIO_INTERNO'};}
const pedidoTeor=(v:unknown=entradaTeorM11)=>new Request('http://localhost/api/consulta',{method:'POST',body:JSON.stringify(v)});
async function comTeorM11(resposta:()=>Response,executar:()=>Promise<void>){__setCookies(cookiesSessaoValida(['planos_alimentares.ler']));const original=global.fetch;global.fetch=(async()=>resposta()) as typeof fetch;try{await executar();}finally{restaurarFetch(original);__clearCookies();}}
test('M11 BFF exige sessão/permissão sem backend',async()=>{let n=0;await comTeorM11(()=>{n++;throw Error();},async()=>{__clearCookies();assert.equal((await consultarTeorM11(pedidoTeor())).status,401);__setCookies(cookiesSessaoValida(['pacientes.ler']));assert.equal((await consultarTeorM11(pedidoTeor())).status,403);assert.equal(n,0);});});
test('M11 BFF encaminha body privado e projeta allowlist em todos os níveis',async()=>{await comTeorM11(()=>Response.json(respostaTeorM11()),async()=>{let chamada:unknown;global.fetch=(async(url,init)=>{chamada={url:String(url),body:JSON.parse(String(init?.body)),cache:init?.cache};return Response.json(respostaTeorM11());}) as typeof fetch;const r=await consultarTeorM11(pedidoTeor());assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');const p=await r.json();assert.equal(p.itens[0].nutriente.valorPorcao,2);assert.doesNotMatch(JSON.stringify(p),/CANARIO|contextoCifrado|aprovador/);assert.deepEqual(chamada,{url:'http://backend.octaclin.local/planos-alimentares/catalogo/teor-micronutriente/consulta',body:entradaTeorM11,cache:'no-store'});});});
for(const delta of [{pacienteId:'CANARIO'},{tenantId:'CANARIO'},{porcaoGramas:'50'},{porcaoGramas:0},{porcaoGramas:1.2345},{codigo:'invalido'},{pagina:10001},{limite:101},{busca:' '},{fonteCodigo:null},{versao:''}])test('M11 BFF recusa pedido manipulado '+JSON.stringify(delta),async()=>{let n=0;await comTeorM11(()=>{n++;return Response.json(respostaTeorM11());},async()=>{assert.equal((await consultarTeorM11(pedidoTeor({...entradaTeorM11,...delta}))).status,400);assert.equal(n,0);});});
test('M11 BFF limita corpo e JSON inválido',async()=>{let n=0;await comTeorM11(()=>{n++;return Response.json({});},async()=>{assert.equal((await consultarTeorM11(new Request('http://localhost',{method:'POST',body:'x'.repeat(4097)}))).status,413);assert.equal((await consultarTeorM11(new Request('http://localhost',{method:'POST',body:'{'}))).status,400);assert.equal(n,0);});});
for(const status of [400,403,404,409,413,422,429,500])test('M11 BFF sanitiza erro '+status,async()=>{await comTeorM11(()=>new Response('CANARIO_INTERNO',{status}),async()=>{const r=await consultarTeorM11(pedidoTeor());assert.equal(r.status,status>=500?503:status);assert.doesNotMatch(await r.text(),/CANARIO/);assert.equal(r.headers.get('cache-control'),'private, no-store');});});
for(const tipo of ['codigo','porcaoGramas','paginacao','cobertura','individualizacao','unidade','negativo','ausenteComValor','excesso','duplicado','oversize'])test('M11 BFF recusa resposta inconsistente '+tipo,async()=>{const p=respostaTeorM11();if(tipo==='codigo')p.codigo='calcioMg';if(tipo==='porcaoGramas')p.porcaoGramas=60;if(tipo==='paginacao')p.paginacao.pagina=2;if(tipo==='cobertura')p.cobertura.comValor=2;if(tipo==='individualizacao')p.individualizacao.estado='liberada';if(tipo==='unidade')p.itens[0].nutriente.unidade='mcg';if(tipo==='negativo')p.itens[0].nutriente.valorPorcao=-1;if(tipo==='ausenteComValor')p.itens[0].nutriente.estado='ausente';if(tipo==='excesso')p.itens=Array(101).fill(p.itens[0]);if(tipo==='duplicado'){p.itens.push(p.itens[0]);p.cobertura={recebidos:2,considerados:2,comValor:2,semValor:0};}await comTeorM11(()=>tipo==='oversize'?new Response('x'.repeat(256*1024+1)):Response.json(p),async()=>{const r=await consultarTeorM11(pedidoTeor());assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/CANARIO|Arroz/);});});
test('M11 BFF preserva zero conhecido e desconhecido sem número',async()=>{const p=respostaTeorM11();p.itens[0].nutriente.valorPor100g=0;p.itens[0].nutriente.valorPorcao=0;await comTeorM11(()=>Response.json(p),async()=>{const r=await consultarTeorM11(pedidoTeor());assert.equal(r.status,200);assert.equal((await r.json()).itens[0].nutriente.valorPorcao,0);p.itens[0].nutriente.estado='ausente';for(const chave of ['valorPor100g','valorPorcao','arredondadoParaZero'])Reflect.deleteProperty(p.itens[0].nutriente,chave);p.cobertura.comValor=0;p.cobertura.semValor=1;const a=await consultarTeorM11(pedidoTeor());assert.equal(a.status,200);assert.equal((await a.json()).itens[0].nutriente.valorPorcao,undefined);});});
test('M11 BFF propaga cancelamento e não lê corpo sem autenticação',async()=>{await comTeorM11(()=>Response.json(respostaTeorM11()),async()=>{const req=pedidoTeor();let sinal:AbortSignal|null|undefined;global.fetch=(async(_url,init)=>{sinal=init?.signal;return Response.json(respostaTeorM11());}) as typeof fetch;assert.equal((await consultarTeorM11(req)).status,200);assert.equal(sinal,req.signal);__clearCookies();let leu=false;const semSessao=pedidoTeor();Object.defineProperty(semSessao,'body',{get(){leu=true;throw Error('CANARIO');}});assert.equal((await consultarTeorM11(semSessao)).status,401);assert.equal(leu,false);});});

// Revisão R4 (#455): permissão antes de ler o corpo e caminho sem segmentos de ponto.
const rotasCorpoFood06: Array<[string, (r: Request, p: { params: Promise<{ id: string; planoId: string }> }) => Promise<Response>, string]> = [
  ['prévia', previaMicros as never, 'planos_alimentares.gerenciar'],
  ['confirmação', confirmarMicros as never, 'planos_alimentares.gerenciar'],
  ['análise', analisarMicronutrientesFood06 as never, 'planos_alimentares.ler'],
  ['contribuições', detalharMicronutrientesFood06 as never, 'planos_alimentares.ler'],
  ['cálculo combinado', calcularPlanosCombinados as never, 'planos_alimentares.ler']
];
function corpoQueFalha() {
  return new Request('http://localhost/api/x', {
    method: 'POST',
    body: new ReadableStream({ pull(controle) { controle.error(new Error('leitura interrompida')); } }),
    duplex: 'half'
  } as RequestInit);
}
for (const [nome, rota, permissao] of rotasCorpoFood06) {
  test(`R4 ${nome}: sem permissão responde 403 sem ler o corpo nem chamar o backend`, async () => {
    const original = global.fetch;
    let chamadas = 0;
    global.fetch = (async () => { chamadas += 1; return Response.json({}); }) as typeof global.fetch;
    try {
      __setCookies(cookiesSessaoValida(['pacientes.ler']));
      const resposta = await rota(corpoQueFalha(), { params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1' }) });
      assert.equal(resposta.status, 403);
      assert.equal(chamadas, 0);
    } finally { restaurarFetch(original); }
  });
  test(`R4 ${nome}: falha de leitura do corpo vira 400 seguro, não 500`, async () => {
    const original = global.fetch;
    let chamadas = 0;
    global.fetch = (async () => { chamadas += 1; return Response.json({}); }) as typeof global.fetch;
    try {
      __setCookies(cookiesSessaoValida([permissao]));
      const resposta = await rota(corpoQueFalha(), { params: Promise.resolve({ id: 'paciente-1', planoId: 'plano-1' }) });
      assert.equal(resposta.status, 400);
      assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
      assert.equal(chamadas, 0);
    } finally { restaurarFetch(original); }
  });
}
for (const idForjado of ['..', '.']) {
  test(`R4 BFF recusa segmento de caminho "${idForjado}" antes de chamar o backend`, async () => {
    const original = global.fetch;
    const urls: string[] = [];
    global.fetch = (async (entrada: string | URL | Request) => { urls.push(String(entrada)); return Response.json({}); }) as typeof global.fetch;
    try {
      __setCookies(cookiesSessaoValida(['planos_alimentares.ler', 'planos_alimentares.gerenciar']));
      const calculo = await calcularPlanosCombinados(new Request('http://localhost/api/x', { method: 'POST', body: '{}' }), { params: Promise.resolve({ id: idForjado }) });
      assert.equal(calculo.status, 400);
      const detalhe = await obterPlano(new Request('http://localhost/api/x'), { params: Promise.resolve({ id: idForjado, planoId: 'plano-1' }) });
      assert.equal(detalhe.status, 400);
      assert.deepEqual(urls, []);
    } finally { restaurarFetch(original); }
  });
}


// Portal do paciente: listar, abrir e trocar não repassam o corpo de erro do backend (resíduo da L2).
test('portal de planos: erro do backend nunca chega ao paciente; mensagem própria por status e no-store', async () => {
  const { MENSAGENS_ERRO_PORTAL_PLANOS, MENSAGENS_ERRO_TROCA_PORTAL, MENSAGEM_TROCA_RESULTADO_INCERTO } = await import('../lib/server/erros-portal-planos');
  const original = global.fetch;
  const item = { params: Promise.resolve({ itemId: '7a1bb690-b95b-4c9f-b179-06fa8e8d5030' }) };
  const plano = { params: Promise.resolve({ planoId: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f' }) };
  const trocar = (body = '{}') => registrarEscolhaPortal(new Request('http://localhost/api/escolha', { method: 'POST', body }) as never, item);
  __setCookies(cookiesSessaoValida(['portal.acessar']));
  try {
    for (const status of [400, 403, 404, 409, 422, 429, 500]) {
      let chamadas = 0;
      global.fetch = (async () => { chamadas++; return Response.json({ message: 'CANARIO_PRIVADO', mensagem: 'CANARIO_PRIVADO', stack: 'CANARIO_PRIVADO' }, { status }); }) as typeof fetch;
      const respostas: Array<[string, Response, string]> = [
        ['listar', await listarPlanosPortal(new Request('http://localhost/portal')), MENSAGENS_ERRO_PORTAL_PLANOS[status] ?? MENSAGENS_ERRO_PORTAL_PLANOS.padrao],
        ['abrir', await obterPlanoPortal(new Request('http://localhost/portal'), plano), MENSAGENS_ERRO_PORTAL_PLANOS[status] ?? MENSAGENS_ERRO_PORTAL_PLANOS.padrao],
        // 5xx na troca: o pedido pode ter sido gravado, então o resultado é incerto (etapa A 2026-12-07).
        ['trocar', await trocar(), status >= 500 ? MENSAGEM_TROCA_RESULTADO_INCERTO : MENSAGENS_ERRO_TROCA_PORTAL[status] ?? MENSAGENS_ERRO_TROCA_PORTAL.padrao]
      ];
      assert.equal(chamadas, 3, `${status}: as três rotas precisam chegar ao backend`);
      for (const [nome, resposta, esperada] of respostas) {
        const texto = await resposta.text();
        assert.doesNotMatch(texto, /CANARIO_PRIVADO/, `${nome} ${status}`);
        assert.equal(resposta.status, status, `${nome} ${status}`);
        assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store', `${nome} ${status}`);
        assert.equal(resposta.headers.get('Vary'), 'Cookie', `${nome} ${status}`);
        assert.deepEqual(JSON.parse(texto), { mensagem: esperada }, `${nome} ${status}`);
      }
    }
    // Toda recusa (4xx) da troca diz que nada foi registrado (PUX-01); nenhuma fala em alimento removido (PUX-03).
    for (const texto of Object.values(MENSAGENS_ERRO_TROCA_PORTAL)) {
      assert.match(texto, /não foi registrada/);
      assert.doesNotMatch(texto, /alimento/i);
    }
    // Falha do servidor ou da conexão não afirma nada: manda conferir e diz o que fazer nos dois desfechos.
    assert.doesNotMatch(MENSAGEM_TROCA_RESULTADO_INCERTO, /não foi registrada/);
    assert.match(MENSAGEM_TROCA_RESULTADO_INCERTO, /Não conseguimos confirmar se sua troca foi registrada/);
    assert.match(MENSAGEM_TROCA_RESULTADO_INCERTO, /está tudo certo/);
    assert.match(MENSAGEM_TROCA_RESULTADO_INCERTO, /escolha de novo/);
    // Sucesso da troca também sai sem cache; corpo do pedido é limitado.
    let corpoRecebido = '';
    global.fetch = (async (_u: unknown, init?: RequestInit) => { corpoRecebido = String(init?.body); return Response.json({ id: 'escolha-sintetica' }); }) as typeof fetch;
    const ok = await trocar('{"substituicaoId":"1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f"}');
    assert.equal(ok.status, 200); assert.equal(ok.headers.get('Cache-Control'), 'private, no-store');
    assert.deepEqual(await ok.json(), { id: 'escolha-sintetica' });
    assert.equal(corpoRecebido, '{"substituicaoId":"1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f"}');
    let chamadas = 0;
    global.fetch = (async () => { chamadas++; return Response.json({}); }) as typeof fetch;
    const grande = await trocar('x'.repeat(2049));
    assert.equal(grande.status, 413); assert.equal(chamadas, 0);
    assert.equal(grande.headers.get('Cache-Control'), 'private, no-store');
    // Content-Length declarado acima do limite também barra antes do backend.
    const declarado = await registrarEscolhaPortal(new Request('http://localhost/api/escolha', { method: 'POST', body: '{}', headers: { 'content-length': '4096' } }) as never, item);
    assert.equal(declarado.status, 413); assert.equal(chamadas, 0);
    // Erros sintéticos do próprio BFF (HTML do backend, falha de conexão) também viram mensagem própria.
    for (const falha of [
      async () => new Response('<html>CANARIO_PRIVADO</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
      async () => { throw new Error('CANARIO_PRIVADO'); }
    ]) {
      global.fetch = falha as typeof fetch;
      const sintetica = await trocar();
      const texto = await sintetica.text();
      assert.ok(sintetica.status >= 500, `status ${sintetica.status}`);
      assert.doesNotMatch(texto, /CANARIO_PRIVADO/);
      assert.deepEqual(JSON.parse(texto), { mensagem: MENSAGEM_TROCA_RESULTADO_INCERTO });
    }
    global.fetch = (async () => { chamadas++; return Response.json({}); }) as typeof fetch;
    // Sem sessão: mensagem própria, sem chamar o backend.
    __clearCookies();
    const semSessao = await trocar();
    assert.equal(semSessao.status, 401); assert.equal(chamadas, 0);
    assert.deepEqual(await semSessao.json(), { mensagem: MENSAGENS_ERRO_TROCA_PORTAL[401] });
    assert.equal(semSessao.headers.get('Cache-Control'), 'private, no-store');
  } finally { restaurarFetch(original); __clearCookies(); }
});

// As rotas de planos do portal usam o helper compartilhado do portal: mesmos cabeçalhos, sucesso sem corpo
// em 204 e nenhuma exceção escapando como 500 do Next (sem no-store).
test('portal de planos usa o helper do portal: 204 sem corpo e falha inesperada vira 502 próprio', async () => {
  const { MENSAGENS_ERRO_PORTAL_PLANOS, MENSAGEM_TROCA_RESULTADO_INCERTO } = await import('../lib/server/erros-portal-planos');
  const { CABECALHOS_PORTAL } = await import('../lib/server/respostas-portal-bff');
  const original = global.fetch;
  const item = { params: Promise.resolve({ itemId: '7a1bb690-b95b-4c9f-b179-06fa8e8d5030' }) };
  const plano = { params: Promise.resolve({ planoId: '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f' }) };
  const rotas: Array<[string, () => Promise<Response>, string]> = [
    ['listar', () => listarPlanosPortal(new Request('http://localhost/portal')), MENSAGENS_ERRO_PORTAL_PLANOS.padrao],
    ['abrir', () => obterPlanoPortal(new Request('http://localhost/portal'), plano), MENSAGENS_ERRO_PORTAL_PLANOS.padrao],
    ['trocar', () => registrarEscolhaPortal(new Request('http://localhost/api/escolha', { method: 'POST', body: '{}' }) as never, item), MENSAGEM_TROCA_RESULTADO_INCERTO]
  ];
  __setCookies(cookiesSessaoValida(['portal.acessar']));
  try {
    for (const [nome, chamar, mensagemFalha] of rotas) {
      global.fetch = (async () => new Response(null, { status: 204 })) as typeof fetch;
      const vazia = await chamar();
      assert.equal(vazia.status, 204, `${nome} 204`);
      assert.equal(await vazia.text(), '', `${nome} 204`);
      for (const [cabecalho, valor] of Object.entries(CABECALHOS_PORTAL)) assert.equal(vazia.headers.get(cabecalho), valor, `${nome} 204 ${cabecalho}`);
      // Corpo de sucesso que falha no meio da leitura: antes escapava como exceção (500 do Next, sem no-store).
      global.fetch = (async () => new Response(new ReadableStream({ start(c) { c.error(new Error('CANARIO_PRIVADO')); } }), {
        status: 200, headers: { 'Content-Type': 'application/json' }
      })) as typeof fetch;
      const quebrada = await chamar();
      const texto = await quebrada.text();
      assert.equal(quebrada.status, 502, `${nome} stream`);
      assert.doesNotMatch(texto, /CANARIO_PRIVADO/, `${nome} stream`);
      assert.deepEqual(JSON.parse(texto), { mensagem: mensagemFalha }, `${nome} stream`);
      assert.equal(quebrada.headers.get('Cache-Control'), 'private, no-store', `${nome} stream`);
      assert.equal(quebrada.headers.get('Vary'), 'Cookie', `${nome} stream`);
    }
  } finally { restaurarFetch(original); __clearCookies(); }
});

// L2 (reauditoria FOOD06 2026-12-06): o proxy de planos não repassa o corpo de erro do backend.
test('L2 proxy de planos: erro do backend nunca chega ao navegador; só mensagem fixa ou do catálogo', async () => {
  const { projetarMensagemErroPlanos, MENSAGENS_FIXAS_ERRO_PLANOS } = await import('../lib/server/erros-backend-planos');
  const catalogada = 'Origem alterada. Confira novamente a versão.';
  // Projeção pura.
  assert.equal(projetarMensagemErroPlanos(409, JSON.stringify({ message: catalogada })), catalogada);
  assert.equal(projetarMensagemErroPlanos(400, JSON.stringify({ mensagem: 'Solicitação inválida.' })), 'Solicitação inválida.');
  assert.equal(projetarMensagemErroPlanos(422, JSON.stringify({ message: 'Limite técnico de precisão nutricional excedido.' })), 'Limite técnico de precisão nutricional excedido.');
  for (const [status, corpo] of [
    [409, JSON.stringify({ message: 'CANARIO_PRIVADO conflito' })],
    [400, JSON.stringify({ message: ['quantidade must be a number', 'CANARIO_PRIVADO'] })],
    [400, JSON.stringify({ message: `${catalogada} ` })],
    [404, JSON.stringify({ message: catalogada })],
    [500, JSON.stringify({ message: catalogada })],
    [409, '<html>CANARIO_PRIVADO</html>'],
    [409, ''],
    [409, 'null']
  ] as const) {
    const mensagem = projetarMensagemErroPlanos(status, corpo);
    assert.equal(mensagem, MENSAGENS_FIXAS_ERRO_PLANOS[status] ?? MENSAGENS_FIXAS_ERRO_PLANOS.padrao, `${status} ${corpo}`);
  }
  assert.equal(projetarMensagemErroPlanos(503, '{}'), MENSAGENS_FIXAS_ERRO_PLANOS.padrao);
  // Moldes de validação do plano: só índices, limites e campos do código; só em 400.
  for (const texto of ['Refeicao 2 precisa de ao menos um item.', 'Refeicao 1, item 3: quantidade invalida.', 'Item 4, substituicao 2: unidade e obrigatorio.',
    'Refeicao 12: nome excede 180 caracteres.', 'Nutriente sodioMg precisa ser um numero nao negativo.', 'Plano alimentar precisa de ao menos uma refeicao.']) {
    assert.equal(projetarMensagemErroPlanos(400, JSON.stringify({ message: texto })), texto, texto);
  }
  for (const texto of ['Refeicao CANARIO precisa de ao menos um item.', 'Refeicao 2 precisa de ao menos um item. CANARIO_PRIVADO', 'Nutriente CANARIOPRIVADO precisa ser um numero nao negativo.',
    'Refeicao 0 precisa de ao menos um item.', 'Refeicao 2, item 3: CANARIO e obrigatorio.']) {
    assert.equal(projetarMensagemErroPlanos(400, JSON.stringify({ message: texto })), MENSAGENS_FIXAS_ERRO_PLANOS[400], texto);
  }
  assert.equal(projetarMensagemErroPlanos(409, JSON.stringify({ message: 'Refeicao 2 precisa de ao menos um item.' })), MENSAGENS_FIXAS_ERRO_PLANOS[409]);
  // Mensagens fixas do próprio BFF (sem conexão, cold start) continuam chegando à tela.
  const { MENSAGEM_BFF_COLD_START, MENSAGEM_BFF_SEM_CONEXAO } = await import('../lib/server/sessao-bff');
  assert.equal(projetarMensagemErroPlanos(503, JSON.stringify({ mensagem: MENSAGEM_BFF_COLD_START })), MENSAGEM_BFF_COLD_START);
  assert.equal(projetarMensagemErroPlanos(502, JSON.stringify({ mensagem: MENSAGEM_BFF_SEM_CONEXAO })), MENSAGEM_BFF_SEM_CONEXAO);

  // Rotas reais do proxy compartilhado, com canário em todos os lugares do corpo.
  const idA = '7a1bb690-b95b-4c9f-b179-06fa8e8d5030', idB = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
  const props = { params: Promise.resolve({ id: idA, planoId: idB, numero: '1', modeloId: idA, alimentoId: idA, medidaId: idB, identidadeId: idB, receitaId: idA }) };
  const rotas: Array<[string, (r: Request, p: typeof props) => Promise<Response>, string]> = [
    ['listar planos', listarPlanos as never, 'GET'], ['criar plano', criarPlano as never, 'POST'], ['obter plano', obterPlano as never, 'GET'],
    ['salvar rascunho', salvarRascunho as never, 'PUT'], ['publicar', publicarPlano as never, 'POST'], ['revisar', revisarPlano as never, 'POST'],
    ['nova versão', criarNovaVersao as never, 'POST'], ['arquivar', arquivarPlano as never, 'POST'], ['obter versão', obterVersao as never, 'GET'],
    ['ativação plano', alterarAtivacaoPlano as never, 'PUT'], ['ativação refeição', alterarAtivacaoRefeicao as never, 'PUT'],
    ['comparar cenários', cenariosRascunho as never, 'POST'], ['aplicar cenário', aplicarCenarioRascunho as never, 'POST'],
    ['prévia micros', previaMicros as never, 'POST'], ['confirmar prévia', confirmarMicros as never, 'POST'],
    ['listar modelos', listarModelos as never, 'GET'], ['obter modelo', obterModelo as never, 'GET'],
    ['listar personalizados', listarPersonalizados as never, 'GET'], ['favoritar', favoritar as never, 'POST']
  ];
  const original = global.fetch;
  __setCookies(cookiesSessaoValida(['planos_alimentares.ler', 'planos_alimentares.gerenciar']));
  try {
    for (const status of [400, 404, 409, 422, 500]) {
      let chamadas = 0;
      global.fetch = (async () => { chamadas++; return Response.json({ message: 'CANARIO_PRIVADO', mensagem: 'CANARIO_PRIVADO', detalhe: { pacienteId: 'CANARIO_PRIVADO' }, stack: 'CANARIO_PRIVADO' }, { status }); }) as typeof fetch;
      for (const [nome, rota, metodo] of rotas) {
        const antes = chamadas;
        const resposta = await rota(new Request(`http://localhost/api/l2?pagina=1`, metodo === 'GET' ? { method: 'GET' } : { method: metodo, body: '{}' }), props);
        const texto = await resposta.text();
        assert.doesNotMatch(texto, /CANARIO_PRIVADO/, `${nome} ${status}`);
        assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store', `${nome} ${status}`);
        assert.equal(chamadas, antes + 1, `${nome} ${status}: a rota precisa chegar ao backend`);
        assert.equal(resposta.status, status, `${nome} ${status}`);
        assert.deepEqual(JSON.parse(texto), { mensagem: MENSAGENS_FIXAS_ERRO_PLANOS[status] ?? MENSAGENS_FIXAS_ERRO_PLANOS.padrao }, `${nome} ${status}`);
      }
    }
    // Mensagem do catálogo sobrevive em 409; corpo grande ou HTML viram a fixa.
    global.fetch = (async () => Response.json({ message: catalogada, extra: 'CANARIO_PRIVADO' }, { status: 409 })) as typeof fetch;
    let r = await publicarPlano(new Request('http://localhost/api/l2', { method: 'POST', body: '{}' }), props as never);
    assert.deepEqual(await r.json(), { mensagem: catalogada });
    global.fetch = (async () => new Response(`{"message":"${'x'.repeat(64 * 1024)}CANARIO_PRIVADO"}`, { status: 409 })) as typeof fetch;
    r = await publicarPlano(new Request('http://localhost/api/l2', { method: 'POST', body: '{}' }), props as never);
    assert.deepEqual(await r.json(), { mensagem: MENSAGENS_FIXAS_ERRO_PLANOS[409] });
    global.fetch = (async () => new Response('{"message":"CANARIO_PRIVADO"}', { status: 409, headers: { 'Content-Length': String(64 * 1024) } })) as typeof fetch;
    r = await publicarPlano(new Request('http://localhost/api/l2', { method: 'POST', body: '{}' }), props as never);
    assert.deepEqual(await r.json(), { mensagem: MENSAGENS_FIXAS_ERRO_PLANOS[409] });
    global.fetch = (async () => new Response('Error: CANARIO_PRIVADO at stack', { status: 500, headers: { 'Content-Type': 'text/plain' } })) as typeof fetch;
    r = await obterPlano(new Request('http://localhost/api/l2'), props as never);
    assert.equal(r.status, 500); assert.match(r.headers.get('Content-Type') ?? '', /application\/json/);
    assert.deepEqual(await r.json(), { mensagem: MENSAGENS_FIXAS_ERRO_PLANOS.padrao });
    // Sucesso continua passando intacto.
    global.fetch = (async () => Response.json({ id: idB, nome: 'Plano sintético' })) as typeof fetch;
    r = await obterPlano(new Request('http://localhost/api/l2'), props as never);
    assert.equal(r.status, 200); assert.deepEqual(await r.json(), { id: idB, nome: 'Plano sintético' });
  } finally { restaurarFetch(original); __clearCookies(); }
});
