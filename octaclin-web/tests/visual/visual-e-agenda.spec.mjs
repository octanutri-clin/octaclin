import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { instante, pacienteId, pacientes, preparar } from './fixtures-console-sintetico.mjs';

// Segunda-feira, 4 de janeiro de 2027, 10h. Tudo aqui é sintético.
const AGORA = new Date(2027, 0, 4, 10, 0);
const em = (dia, hora, minuto = 0) => new Date(2027, 0, dia, hora, minuto).toISOString();
const semResumos = (gravacoes) => gravacoes.filter(({ caminho }) => caminho !== '/api/notificacoes/resumos/gerar');

async function semViolacoesAxe(page, seletor) {
  const resultado = await new AxeBuilder({ page }).include(seletor).analyze();
  expect(resultado.violations.map((violacao) => `${violacao.id}: ${violacao.nodes.map((no) => `${no.html.slice(0, 160)} ${no.any[0]?.message ?? ''}`).join('\n')}`)).toEqual([]);
}
const semRolagemLateral = (page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

test.describe('Agenda', () => {
  const consulta = (id, inicioEm, fimEm, extra = {}) => ({
    id, tenantId: 'cdn-tenant', pacienteId, pacienteNome: 'Ana Um Sintética', profissionalId: 'cdn-prof-a', profissionalNome: 'Profissional A Sintético',
    titulo: 'Consulta - Ana Um Sintética', status: 'agendada', modalidade: 'presencial', local: 'Sala 2', inicioEm, fimEm,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, observacoes: 'Anotação sintética', notificacoes: {}, payload: {}, statusPagamento: 'pendente', criadoEm: instante, atualizadoEm: instante, ...extra
  });
  const abrir = async ({ context, page }, consultas, respostas = {}) => {
    const preparo = await preparar(context, { respostas: {
      'GET /api/agenda/consultas': consultas, 'GET /api/agenda/feed': consultas.map((item) => ({ ...item, tipo: 'consulta' })), ...respostas
    } });
    await page.clock.setFixedTime(AGORA);
    await page.goto('/agenda');
    await page.waitForLoadState('networkidle');
    return preparo;
  };
  const arrastar = async (page, minutos) => {
    const bloco = page.getByLabel(/^Horário ocupado: Ana Um Sintética/).first();
    await bloco.scrollIntoViewIfNeeded();
    const caixa = await bloco.boundingBox();
    const coluna = bloco.locator('..');
    const origem = await coluna.boundingBox();
    // 64 px por hora na grade.
    await bloco.dragTo(coluna, { sourcePosition: { x: 20, y: 10 }, targetPosition: { x: 20, y: caixa.y - origem.y + 10 + (minutos / 60) * 64 } });
  };

  test('arrastar pede confirmação, muda só o horário e não grava se a pessoa desiste', async ({ context, page, isMobile }) => {
    test.skip(isMobile, 'No celular a remarcação é pelos detalhes da consulta; o toque não arrasta.');
    const original = consulta('va-1', em(5, 14), em(5, 14, 50));
    const { gravacoes } = await abrir({ context, page }, [original], {
      'PATCH /api/agenda/consultas/va-1': { ...original, status: 'reagendada', inicioEm: em(5, 15, 30), fimEm: em(5, 16, 20) }
    });
    await expect(page.getByText('Para remarcar, arraste a consulta')).toBeVisible();
    await arrastar(page, 92);
    const dialogo = page.getByRole('alertdialog', { name: 'Remarcar esta consulta?' });
    await expect(dialogo).toContainText('Ana Um Sintética: de 05/01/2027, 14:00 para 05/01/2027, 15:30.');
    await semViolacoesAxe(page, '[role="alertdialog"]');
    await dialogo.getByRole('button', { name: 'Manter o horário' }).click();
    await expect(dialogo).toBeHidden();
    expect(semResumos(gravacoes)).toEqual([]);

    await arrastar(page, 90);
    await dialogo.getByRole('button', { name: 'Remarcar', exact: true }).click();
    await expect(page.getByText(/^Consulta remarcada/)).toBeVisible();
    expect(semResumos(gravacoes)).toEqual([{ metodo: 'PATCH', caminho: '/api/agenda/consultas/va-1', corpo: { inicioEm: em(5, 15, 30), duracaoMinutos: 50, modalidade: 'presencial', local: 'Sala 2', observacoes: 'Anotação sintética' } }]);
  });

  test('não arrasta consulta que já começou nem aceita horário que passou', async ({ context, page, isMobile }) => {
    test.skip(isMobile, 'No celular a remarcação é pelos detalhes da consulta.');
    const { gravacoes } = await abrir({ context, page }, [consulta('va-2', em(4, 9, 30), em(4, 10, 20), { pacienteNome: 'Bia Dois Sintética' }), consulta('va-3', em(4, 11), em(4, 11, 50))]);
    await expect(page.getByLabel(/^Horário ocupado: Bia Dois/).first()).toHaveAttribute('draggable', 'false');
    await arrastar(page, -120);
    await expect(page.getByText('Esse horário já passou. Solte a consulta em um horário futuro.')).toBeVisible();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect(semResumos(gravacoes)).toEqual([]);
  });

  test('feriado nacional aparece na semana e no mês, sem bloquear o dia', async ({ context, page }) => {
    await abrir({ context, page }, [consulta('va-4', new Date(2027, 2, 26, 9).toISOString(), new Date(2027, 2, 26, 10).toISOString())]);
    await expect(page.getByText('Feriado: Sexta-feira Santa')).toBeVisible();
    await expect(page.getByLabel(/^Horário ocupado: Ana Um/).first()).toBeVisible();
    await semViolacoesAxe(page, 'section[aria-label="Agenda interna semanal"]');
    await page.getByRole('button', { name: 'mês', exact: true }).click();
    await expect(page.getByText('Sexta-feira Santa', { exact: true })).toBeVisible();
    await semRolagemLateral(page);
  });
});

test.describe('Prontuário', () => {
  const evolucao = (id, criadoEm, conteudo, extra = {}) => ({ id, tenantId: 'cdn-tenant', pacienteId, autorUsuarioId: 'cdn-u-a', titulo: `Evolução ${id} sintética`, conteudo, tipo: 'retorno', visibilidade: 'privada', criadoEm, atualizadoEm: criadoEm, ...extra });
  const evolucoes = [evolucao('antiga', em(1, 9), 'Texto antigo sintético'), evolucao('nova', em(2, 9), 'Texto recente sintético\nSegunda linha', { consultaId: 'cons-1' })];
  const respostas = { [`GET /api/pacientes/${pacienteId}/evolucoes`]: evolucoes };

  test('a última evolução serve de ponto de partida sem apagar o que já foi escrito', async ({ context, page }) => {
    const { gravacoes } = await preparar(context, { respostas });
    await page.goto(`/pacientes/${pacienteId}?aba=evolucoes`);
    const conteudo = page.getByRole('textbox', { name: 'Conteúdo da evolução' });
    const partir = page.getByRole('button', { name: 'Partir da última evolução' });
    await conteudo.fill('Meu texto');
    await partir.click();
    await page.getByRole('button', { name: 'Manter o meu texto' }).click();
    await expect(conteudo).toHaveValue('Meu texto');
    await partir.click();
    await page.getByRole('button', { name: 'Trocar texto' }).click();
    await expect(conteudo).toHaveValue(evolucoes[1].conteudo);
    await expect(page.getByLabel('Tipo da evolução')).toHaveValue('retorno');
    await expect(page.getByText(/^Texto copiado da evolução de 02\/01\/2027/)).toBeVisible();
    await expect(partir).toBeDisabled();
    await semViolacoesAxe(page, '#prontuario-subarea-evolucoes-painel');
    await conteudo.fill(`${evolucoes[1].conteudo} e a novidade`);
    await expect(page.getByText(/^Texto copiado/)).toHaveCount(0);
    expect(semResumos(gravacoes)).toEqual([]);
  });

  test('imprime uma evolução com as medidas da mesma consulta e nada das outras', async ({ context, page }) => {
    await page.addInitScript(() => {
      window.__folhas = [];
      window.print = () => {
        window.__folhas.push([...document.querySelectorAll('[data-food06-exportacao]')].map((folha) => folha.innerText || folha.textContent));
        window.dispatchEvent(new Event('afterprint'));
      };
    });
    await preparar(context, { respostas: {
      ...respostas,
      [`GET /api/pacientes/${pacienteId}/avaliacoes-antropometricas`]: { avaliacoes: [{ id: 'av-1', consultaId: 'cons-1', avaliadoEm: em(2, 9), medidas: { pesoKg: 70 }, resultado: { imc: 22.86 } }], deltaUltimas: [] }
    } });
    await page.goto(`/pacientes/${pacienteId}?aba=evolucoes`);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Imprimir resumo de Evolução nova sintética' }).click();
    await expect.poll(() => page.evaluate(() => window.__folhas.length)).toBe(1);
    const [[folha]] = await page.evaluate(() => window.__folhas);
    for (const trecho of ['Resumo do atendimento', 'Uso interno da clínica', 'Paciente Um Sintético', 'Retorno', 'Profissional A Sintético', 'Peso 70,0 kg · IMC 22,86', 'Texto recente sintético']) expect(folha).toContain(trecho);
    expect(folha).not.toContain('Texto antigo');
    await expect(page.locator('[data-food06-exportacao]')).toHaveCount(0);
  });

  test('o nome continua à vista ao rolar, e o menu lateral também', async ({ context, page, isMobile }) => {
    await preparar(context, { respostas });
    await page.goto(`/pacientes/${pacienteId}?aba=evolucoes`);
    await expect(page.getByRole('button', { name: 'Registrar evolução' })).toBeVisible();
    const faixa = page.getByTestId('barra-paciente');
    await expect(faixa).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(faixa).toBeInViewport({ ratio: 1 });
    await expect(faixa).toContainText('Paciente Um Sintético');
    await semViolacoesAxe(page, '[data-testid="barra-paciente"]');
    if (!isMobile) expect(Math.abs(await page.locator('aside').first().evaluate((menu) => menu.getBoundingClientRect().top))).toBeLessThan(1);
    await faixa.getByRole('button', { name: 'Ir ao início da ficha' }).click();
    await expect(faixa).toHaveCount(0);
    await semRolagemLateral(page);
  });

  test('vai à próxima ficha na ordem da lista, e pergunta antes se há texto por salvar', async ({ context, page }) => {
    const prontuario = (paciente) => ({ paciente, resumo: { consultas: 0, formulariosPendentes: 0, respostas: 0, checkinsRapidos: 0, mensagens: 0, evolucoes: 0, tarefasPendentes: 0, indicadoresRecentes: [], leituraClinica: { deltaUltimaAvaliacao: [], deltaDesdeInicio: [], condutasVencendo: [] } }, linhaDoTempo: [] });
    await preparar(context, { respostas: Object.fromEntries(pacientes.map((paciente) => [`GET /api/pacientes/${paciente.id}/prontuario`, prontuario(paciente)])) });
    await page.goto('/pacientes');
    await page.waitForLoadState('networkidle');
    await page.locator(`a[href="/pacientes/${pacienteId}"]:visible`).first().click();
    const fichas = page.getByRole('navigation', { name: 'Fichas da lista' });
    await expect(fichas).toContainText('Ficha 1 de 2 da lista');
    await expect(fichas.getByRole('link', { name: 'Ficha anterior' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Nova evolução' }).click();
    await page.getByRole('textbox', { name: 'Conteúdo da evolução' }).fill('Rascunho do paciente um');
    await fichas.getByRole('link', { name: 'Próxima ficha' }).click();
    await page.getByRole('button', { name: /^(Sair|Descartar)/ }).click();
    await expect(page.getByRole('heading', { name: 'Paciente Dois Sintético' })).toBeVisible();
    await expect(fichas).toContainText('Ficha 2 de 2 da lista');
    await page.getByRole('button', { name: 'Nova evolução' }).click();
    await expect(page.getByRole('textbox', { name: 'Conteúdo da evolução' })).toHaveValue('');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Paciente Dois Sintético' })).toBeVisible();
    await expect(fichas).toHaveCount(0);
  });

  test('calculadoras: mostram a conta, não classificam e não gravam', async ({ context, page }) => {
    const { gravacoes } = await preparar(context);
    await page.goto(`/pacientes/${pacienteId}`);
    await page.getByRole('button', { name: 'Calculadoras' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Calculadoras rápidas' });
    await expect(dialogo.getByText('Preencha os campos')).toHaveCount(3);
    await dialogo.getByLabel('Peso (kg)').fill('70');
    await dialogo.getByLabel('Altura (cm)').fill('175');
    await dialogo.getByLabel('Água (ml por kg)').fill('35');
    await dialogo.getByLabel('Calorias (kcal)').fill('100');
    for (const texto of ['IMC 22,9 kg/m²', '2.450 ml por dia', '15 ml', '418 kJ']) await expect(dialogo.getByText(texto, { exact: true })).toBeVisible();
    await expect(dialogo).not.toContainText(/normal|sobrepeso|obesidade/i);
    await semViolacoesAxe(page, '[role="dialog"]');
    expect(semResumos(gravacoes)).toEqual([]);
  });
});

test.describe('Aparência do portal', () => {
  const consultaPortal = { id: 'c1', titulo: 'Consulta sintética', inicioEm: em(5, 9), fimEm: em(5, 10), status: 'agendada', modalidade: 'presencial', local: 'Rua Sintética, 1' };
  const plano = {
    id: 'plano-va', titulo: 'Plano sintético', numeroVersao: 1, publicadoEm: instante, orientacoes: 'Orientação sintética',
    refeicoes: [{ id: 'r1', nome: 'Almoço sintético', horarioLocal: '12:00', itens: [{ id: 'i1', descricao: 'Arroz', quantidade: 4, unidade: 'colher', porcaoGramas: 100, nutrientes: {}, substituicoes: [{ id: 's1', descricao: 'Batata', quantidade: 1, unidade: 'unidade', porcaoGramas: 140, nutrientes: {} }] }] }]
  };
  const respostas = {
    'GET /api/portal/paciente': {
      paciente: { id: pacienteId, nome: 'Paciente Um Sintético', statusAdesao: 'risco' }, perfil: { profissionalResponsavelId: 'cdn-prof-a', preferenciasContato: {} },
      resumo: { consultasProximas: 1, formulariosPendentes: 1, formulariosRespondidos: 1, mensagensRecentes: 1 }, consultasProximas: [consultaPortal],
      formulariosPendentes: [{ envioId: 'f1', titulo: 'Formulário sintético', status: 'enviado', expiraEm: em(9, 9), linkFormulario: '/formularios/sintetico' }],
      formulariosRespondidos: [{ respostaId: 'f2r', envioId: 'f2', titulo: 'Formulário respondido', status: 'respondido', respondidoEm: instante }],
      mensagensRecentes: [{ id: 'm1', canal: 'email', status: 'enviado', criadoEm: instante, conteudo: 'Mensagem sintética' }], notificacoesPaciente: [], planoAlimentar: null,
      linhaDoTempo: [{ id: 'l1', tipo: 'consulta', titulo: 'Consulta sintética', descricao: 'Descrição sintética', data: instante }],
      lgpd: { versaoAtual: '1', documentosLegais: [], consentimentos: [], solicitacoes: [] }
    },
    'GET /api/portal/paciente/conversa': { status: 'sem_conversa', mensagens: [] },
    'GET /api/portal/paciente/planos-alimentares': { itens: [{ id: plano.id, titulo: plano.titulo, numeroVersao: 1, publicadoEm: instante }], total: 1, pagina: 1, limite: 10 },
    [`GET /api/portal/paciente/planos-alimentares/${plano.id}`]: plano,
    'GET /api/portal/paciente/receitas': [{ id: 'envio-va', nome: 'Bolo sintético', enviadoEm: instante }]
  };
  const ROTAS = ['/portal', '/portal/agenda', '/portal/checkins', '/portal/formularios', '/portal/gamificacao', '/portal/mais', '/portal/mensagens', '/portal/perfil', '/portal/plano', '/portal/privacidade', '/portal/receitas'];
  const fundo = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  test('a escolha vale na hora, continua ao voltar, não muda o papel e some fora do portal', async ({ context, page }) => {
    await preparar(context, { papel: 'Patient', respostas });
    await page.goto('/portal/mais');
    await expect(page.getByRole('radio', { name: 'Claro' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Normal' })).toBeChecked();
    const claro = await fundo(page);
    await page.getByRole('radio', { name: 'Escuro' }).check();
    await page.getByRole('radio', { name: 'Maior' }).check();
    expect(await fundo(page)).not.toBe(claro);
    await page.reload();
    await expect(page.getByRole('radio', { name: 'Escuro' })).toBeChecked();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('20px');
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    await page.emulateMedia({ media: 'screen' });
    await page.goto('/conta/ajuda');
    await expect(page.getByRole('heading', { name: 'Guia rápido do paciente' })).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-tema', 'escuro');
    expect(await fundo(page)).toBe(claro);
  });

  test('igual ao aparelho acompanha a mudança do sistema', async ({ context, page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await preparar(context, { papel: 'Patient', respostas });
    await page.goto('/portal/mais');
    await page.getByRole('radio', { name: 'Igual ao aparelho' }).check();
    await expect(page.locator('html')).not.toHaveAttribute('data-tema', 'escuro');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro');
  });

  test('todas as telas do portal passam no contraste escuro e cabem com a letra maior', async ({ context, page }) => {
    test.setTimeout(240_000);
    await page.addInitScript(() => localStorage.setItem('octaclin:portal:aparencia', JSON.stringify({ letra: 'maior', tema: 'escuro' })));
    await preparar(context, { papel: 'Patient', respostas });
    await page.clock.setFixedTime(AGORA);
    for (const rota of ROTAS) {
      await test.step(rota, async () => {
        await page.goto(rota);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro');
        await expect(page.locator('main').first()).toBeVisible();
        await expect(page.getByText('Algo deu errado')).toHaveCount(0);
        await semViolacoesAxe(page, 'body');
        const tamanho = page.viewportSize();
        await page.setViewportSize({ width: 320, height: 800 });
        await semRolagemLateral(page);
        await page.setViewportSize(tamanho);
      });
    }
  });
});
