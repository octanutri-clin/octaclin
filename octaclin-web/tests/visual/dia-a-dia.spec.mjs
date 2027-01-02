import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { instante, pacienteId, preparar } from './fixtures-console-sintetico.mjs';

// Segunda-feira, 4 de janeiro de 2027, 10h no relógio do aparelho. Tudo aqui é sintético.
const AGORA = new Date(2027, 0, 4, 10, 0);
const em = (dia, hora, minuto = 0) => new Date(2027, 0, dia, hora, minuto).toISOString();

/** O sino pede os resumos sozinho em toda tela: não é gravação desta jornada. */
const semResumos = (gravacoes) => gravacoes.filter(({ caminho }) => caminho !== '/api/notificacoes/resumos/gerar');

async function semViolacoesAxe(page, seletor) {
  const resultado = await new AxeBuilder({ page }).include(seletor).analyze();
  expect(resultado.violations.map((violacao) => violacao.id)).toEqual([]);
}

/** Troca a impressão do navegador por um registro do que apareceria no papel. */
async function registrarImpressao(page) {
  await page.addInitScript(() => {
    window.__impressoes = [];
    window.print = () => {
      window.__impressoes.push([...document.querySelectorAll('.folha-documento')]
        .filter((folha) => !document.body.hasAttribute('data-food06-imprimindo') || folha.hasAttribute('data-food06-exportacao'))
        .map((folha) => folha.textContent));
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  return () => page.evaluate(() => window.__impressoes);
}

const consulta = (id, hora, nome, extra = {}) => ({
  id, tenantId: 'cdn-tenant', pacienteId, pacienteNome: nome, profissionalId: 'cdn-prof-a', profissionalNome: 'Profissional A Sintético',
  titulo: `Consulta - ${nome}`, status: 'agendada', modalidade: 'presencial', local: 'Sala 2', inicioEm: em(4, hora), fimEm: em(4, hora + 1),
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, observacoes: 'Anotação interna sintética', notificacoes: {}, statusPagamento: 'pendente', criadoEm: instante, atualizadoEm: instante, ...extra
});

test.describe('Agenda do dia', () => {
  const consultas = [consulta('dd-1', 9, 'Ana Um Sintética'), consulta('dd-2', 11, 'Bia Dois Sintética')];
  const faixas = [{ id: 'f1', diaSemana: 1, horaInicio: '08:00', horaFim: '13:00' }];
  const abrir = async ({ context, page }, respostas = {}) => {
    const preparo = await preparar(context, {
      respostas: {
        'GET /api/agenda/consultas': consultas,
        'GET /api/agenda/feed': consultas.map((item) => ({ ...item, tipo: 'consulta' })),
        'GET /api/agenda/expediente': faixas,
        ...respostas
      }
    });
    await page.clock.setFixedTime(AGORA);
    await page.goto('/agenda');
    return preparo;
  };
  const resumo = (page) => page.getByRole('region', { name: 'Resumo do dia' });

  test('mostra consultas, vagas que ainda cabem e a próxima', async ({ context, page }) => {
    await abrir({ context, page });
    // 10h às 11h e 12h às 13h: uma vaga de 50 minutos em cada.
    await expect(resumo(page)).toContainText('2 consultas marcadas · 2 vagas livres de 50 min · próxima às 11:00');
    await semViolacoesAxe(page, 'section[aria-label="Resumo do dia"]');
  });

  test('sem horário de atendimento ou sem leitura da agenda, não inventa vaga', async ({ context, page }) => {
    const { falhas } = await abrir({ context, page }, { 'GET /api/agenda/expediente': [] });
    await expect(resumo(page)).toContainText('cadastre os horários de atendimento');
    await expect(resumo(page)).not.toContainText('vaga livre');
    await resumo(page).getByRole('button', { name: 'Próximo horário livre' }).click();
    await expect(resumo(page).getByRole('status')).toContainText('Cadastre os horários de atendimento');

    falhas.add('/api/agenda/feed');
    await page.reload();
    await expect(page.getByText('Não foi possível atualizar a agenda visual')).toBeVisible();
    await expect(resumo(page).getByRole('button', { name: 'Imprimir o dia' })).toBeDisabled();
  });

  test('o próximo horário livre leva ao agendamento já preenchido, sem marcar nada', async ({ context, page }) => {
    const { gravacoes } = await abrir({ context, page });
    await resumo(page).getByRole('button', { name: 'Próximo horário livre' }).click();
    await expect(resumo(page).getByRole('status')).toContainText('segunda-feira, 04 de janeiro, às 10:00');
    await resumo(page).getByRole('button', { name: 'Agendar neste horário' }).click();
    await expect(page.getByRole('dialog').getByLabel('Data e hora')).toHaveValue('2027-01-04T10:00');
    expect(semResumos(gravacoes)).toEqual([]);
  });

  test('imprime o dia com nomes ou só com iniciais, sem observação', async ({ context, page }) => {
    const impressoes = await registrarImpressao(page);
    await abrir({ context, page });
    for (const iniciais of [false, true]) {
      await resumo(page).getByRole('button', { name: 'Imprimir o dia' }).click();
      const dialogo = page.getByRole('dialog', { name: 'Imprimir a agenda do dia' });
      if (iniciais) await dialogo.getByLabel('Mostrar só as iniciais dos pacientes').check();
      await dialogo.getByRole('button', { name: 'Imprimir', exact: true }).click();
      await expect.poll(async () => (await impressoes()).length).toBe(iniciais ? 2 : 1);
    }
    const [[comNomes], [soIniciais]] = await impressoes();
    expect(comNomes).toContain('Ana Um Sintética');
    expect(comNomes).toContain('09:00 - 10:00');
    expect(soIniciais).toContain('A. U. S.');
    expect(soIniciais).not.toMatch(/Ana|Bia/);
    expect(comNomes + soIniciais).not.toContain('Anotação interna');
    await expect(page.locator('.folha-documento')).toHaveCount(0);
  });

  test('a mensagem de confirmação aparece só para consulta futura e vai sem dado interno', async ({ context, page }, testInfo) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await abrir({ context, page });
    await page.getByRole('region', { name: 'Agenda interna semanal' }).getByRole('button', { name: /Bia Dois Sintética/ }).first().click();
    const dialogo = page.getByRole('dialog', { name: 'Detalhes da consulta' });
    await dialogo.getByRole('button', { name: 'Copiar mensagem' }).click();
    await expect(dialogo.getByText('Mensagem copiada. Cole na conversa com o paciente.')).toBeVisible();
    const texto = await page.evaluate(() => navigator.clipboard.readText());
    expect(texto).toBe('Olá, Bia!\nSua consulta com Profissional A Sintético é segunda-feira, 04/01, às 11:00.\nLocal: Sala 2.\nVocê confirma a presença?');
    await dialogo.getByRole('button', { name: 'Fechar' }).click();
    await page.getByRole('region', { name: 'Agenda interna semanal' }).getByRole('button', { name: /Ana Um Sintética/ }).first().click();
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Copiar mensagem' })).toHaveCount(0);
    expect(testInfo.errors).toEqual([]);
  });
});

test.describe('Prontuário', () => {
  test('a busca na linha do tempo ignora acento e avisa que há eventos não carregados', async ({ context, page }) => {
    const evento = (id, titulo, descricao) => ({ id, tipo: 'evolucao_clinica', titulo, descricao, data: instante });
    await preparar(context, {
      respostas: {
        [`GET /api/pacientes/${pacienteId}/prontuario/timeline`]: {
          itens: [evento('e1', 'Evolução sintética', 'Hidratação combinada'), evento('e2', 'Retorno sintético', 'Sono regular')], proximoCursor: 'mais'
        }
      }
    });
    await page.goto(`/pacientes/${pacienteId}?aba=historico`);
    const busca = page.getByRole('searchbox', { name: 'Buscar nos eventos carregados' });
    await busca.fill('hidratacao');
    await expect(page.getByText('1 de 2 eventos carregados. Há eventos mais antigos ainda não carregados.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Evolução sintética' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Retorno sintético' })).toHaveCount(0);
    await busca.fill('inexistente');
    await expect(page.getByText('Nenhum evento encontrado')).toBeVisible();
  });

  test('o gráfico do exame usa só números da mesma unidade e diz o que ficou de fora', async ({ context, page }) => {
    const coleta = (id, coletadaEm, valor, unidade = 'mg/dL') => ({
      id, pacienteId, coletadaEm, criadoEm: instante, marcadores: [{ id: `m-${id}`, catalogoMarcadorId: 'glicose', nome: 'Glicose sintética', valor, unidade }]
    });
    await preparar(context, {
      respostas: { [`GET /api/pacientes/${pacienteId}/exames-laboratoriais`]: [coleta('c1', '2026-03-01', '92,5'), coleta('c2', '2026-06-01', '101'), coleta('c3', '2026-07-01', '<5')] }
    });
    await page.goto(`/pacientes/${pacienteId}?aba=exames_laboratoriais`);
    const serie = page.getByRole('region', { name: 'Série por marcador' });
    await expect(serie.getByRole('img', { name: /Evolução de Glicose sintética em mg\/dL/ })).toBeVisible();
    await expect(serie).toContainText('1 resultado ficou fora do gráfico');
    await expect(serie.getByRole('table', { name: 'Série de Glicose sintética' }).getByRole('row')).toHaveCount(4);
    await semViolacoesAxe(page, 'section[aria-label="Série por marcador"]');
  });
});

test.describe('Portal do paciente', () => {
  const item = (id, descricao, quantidade, unidade, porcaoGramas) => ({ id, descricao, quantidade, unidade, porcaoGramas, nutrientes: {}, substituicoes: [] });
  const plano = {
    id: 'plano-dd', titulo: 'Plano sintético', numeroVersao: 1, publicadoEm: instante,
    refeicoes: [
      { id: 'r1', nome: 'Café sintético', horarioLocal: '07:00', itens: [item('i1', 'Ovo cozido', 1, 'unidade', 50)] },
      { id: 'r2', nome: 'Almoço sintético', horarioLocal: '12:00', itens: [item('i2', 'Ovo cozido', 2, 'unidade', 100), item('i3', 'Arroz', 4, 'colher', 100)] }
    ]
  };
  const abrir = async ({ context, page }, endereco, consultasProximas = []) => {
    await page.clock.setFixedTime(AGORA);
    const preparo = await preparar(context, {
      papel: 'Patient',
      respostas: {
        'GET /api/portal/paciente': {
          paciente: { id: pacienteId, nome: 'Paciente Um Sintético', statusAdesao: 'aderente' }, perfil: { profissionalResponsavelId: 'cdn-prof-a', preferenciasContato: {} },
          resumo: { consultasProximas: consultasProximas.length, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0 }, consultasProximas, formulariosPendentes: [], formulariosRespondidos: [],
          mensagensRecentes: [], notificacoesPaciente: [], planoAlimentar: null, linhaDoTempo: [], lgpd: { versaoAtual: '1', documentosLegais: [], consentimentos: [], solicitacoes: [] }
        },
        'GET /api/portal/paciente/planos-alimentares': { itens: [{ id: plano.id, titulo: plano.titulo, numeroVersao: 1, publicadoEm: instante }], total: 1, pagina: 1, limite: 10 },
        [`GET /api/portal/paciente/planos-alimentares/${plano.id}`]: plano
      }
    });
    await page.goto(endereco);
    return preparo;
  };

  test('destaca a próxima refeição e troca quando chega a hora', async ({ context, page }) => {
    await abrir({ context, page }, '/portal/plano');
    await expect(page.locator('article').filter({ hasText: 'Almoço sintético' })).toContainText('Próxima refeição');
    await expect(page.locator('article').filter({ hasText: 'Café sintético' })).not.toContainText('refeição');
    await page.clock.setFixedTime(new Date(2027, 0, 4, 11, 30));
    await page.reload();
    await expect(page.locator('article').filter({ hasText: 'Almoço sintético' })).toContainText('Refeição de agora');
  });

  test('a lista de compras soma, marca, imprime e não grava nada no aparelho', async ({ context, page }) => {
    const impressoes = await registrarImpressao(page);
    await abrir({ context, page }, '/portal/plano');
    await page.getByRole('button', { name: 'Lista de compras' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Lista de compras' });
    await expect(dialogo).toContainText('21 unidade (1,05 kg)');
    await dialogo.getByLabel('Comprar para').selectOption('1');
    await expect(dialogo).toContainText('3 unidade (150 g)');
    await dialogo.getByRole('checkbox', { name: /Ovo cozido/ }).check();
    await expect(dialogo.getByRole('status')).toHaveText('1 de 2 marcados');
    await semViolacoesAxe(page, '[role="dialog"]');
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/Ovo|Arroz/);
    await dialogo.getByRole('button', { name: 'Imprimir lista' }).click();
    await expect.poll(async () => (await impressoes()).length).toBe(1);
    const [folhas] = await impressoes();
    expect(folhas).toHaveLength(1);
    expect(folhas[0]).toContain('Lista de compras para 1 dia');
    expect(folhas[0]).not.toContain('Plano sintético');
  });

  test('a consulta vai para o calendário só com o horário', async ({ context, page }) => {
    await abrir({ context, page }, '/portal/agenda', [
      { id: 'c1', titulo: 'Consulta nutricional sintética', inicioEm: '2027-01-05T17:00:00.000Z', fimEm: '2027-01-05T17:50:00.000Z', status: 'agendada', modalidade: 'presencial', local: 'Rua Sintética, 1' }
    ]);
    const baixado = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Adicionar ao calendário' }).click();
    const arquivo = await baixado;
    expect(arquivo.suggestedFilename()).toBe('consulta.ics');
    const conteudo = await readFile(await arquivo.path(), 'utf8');
    expect(conteudo).toContain('DTSTART:20270105T170000Z');
    expect(conteudo).toContain('SUMMARY:Consulta\r\n');
    expect(conteudo).not.toMatch(/nutricional|Rua/);
  });
});

test('a resposta pronta entra no campo para revisar e não é enviada sozinha', async ({ context, page }) => {
  const conversa = { id: 'conv-1', pacienteId, pacienteNome: 'Paciente Um Sintético', status: 'aguardando_clinica', prazoRespostaEm: instante, atrasada: false, mensagens: [{ id: 'm1', autor: 'paciente', texto: 'Dúvida sintética', criadoEm: instante }] };
  const { gravacoes } = await preparar(context, {
    respostas: { 'GET /api/comunicacoes/portal-paciente': { itens: [conversa], pagina: 0, temMais: false }, 'GET /api/comunicacoes/portal-paciente/conv-1': conversa }
  });
  await page.goto('/comunicacoes');
  await page.getByRole('button', { name: /Paciente Um Sintético/ }).click();
  const campo = page.getByLabel('Responder pelo portal');
  await campo.fill('Oi!');
  await page.getByLabel('Usar uma resposta pronta').selectOption({ label: 'Levar para a consulta' });
  await expect(campo).toHaveValue('Oi!\n\nOlá! Anotamos sua dúvida para conversar com você na próxima consulta.');
  await expect(page.getByLabel('Usar uma resposta pronta')).toHaveValue('');
  expect(semResumos(gravacoes)).toEqual([]);
});
