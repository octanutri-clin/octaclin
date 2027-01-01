import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { PACIENTE, prepararAbaRestricoes } from './fixtures/food06-restricoes-prontuario.mjs';
import { planoIds } from './fixtures/console-pa06.mjs';

// FOOD06 P4-2b: conferência das restrições ao publicar o plano. Dados sintéticos e BFF simulado. Escopo, carteira, concessão e a
// recusa (409) da impressão antiga são do backend (P4-2a); aqui se prova o diálogo: o que mostra, quando deixa publicar, o que
// envia, o destaque do que mudou e os estados de falha e bloqueio.

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const PERMISSOES = ['pacientes.ler', 'pacientes.gerenciar', 'planos_alimentares.ler', 'planos_alimentares.gerenciar'];
const PLANO = planoIds[0];
const ISO = '2026-12-01T12:00:00.000Z';
const A = '0000000a-0000-4000-8000-000000000001';
const B = '0000000a-0000-4000-8000-000000000002';
const E = '0000000a-0000-4000-8000-000000000003';
const N = '0000000a-0000-4000-8000-000000000004';
const IMP1 = '1'.repeat(64);
const IMP2 = '2'.repeat(64);

const conferenciaPadrao = (extra = {}) => ({
  escopo: 'completo', exigeConferencia: true, registrosNaoVisiveis: false,
  clinicas: [
    { id: A, estado: 'ativa', alvoDeclarado: 'Amendoim', subtipoClinico: 'alergia_alimentar', gravidade: 'grave' },
    { id: B, estado: 'em_reavaliacao', alvoDeclarado: 'Leite', classificacaoPeloPaciente: 'nao_sabe' }
  ],
  escolhas: [{ id: E, estado: 'ativa', alvoDeclarado: 'Carne vermelha' }], paraConferir: 2, impressao: IMP1, ...extra
});

async function preparar(page, { disponivel = true, conferencia = () => conferenciaPadrao(), publicar = () => 200 } = {}) {
  const contexto = await prepararAbaRestricoes(page, { permissoes: PERMISSOES, disponivel });
  const publicacoes = [];
  const conferencias = [];
  const versao = { id: 'versao-rascunho-p42b', numero: 2, status: 'rascunho', criadoEm: ISO, atualizadoEm: ISO, rascunhoRevisao: 3,
    revisadaEm: ISO, revisadaPorUsuarioId: 'profissional-sintetico', objetivos: 'Objetivo sintético', observacoes: '',
    apresentacaoEstado: 'configurada', preferenciasApresentacao: { schemaVersao: 1, profissional: {}, paciente: {} },
    ativoParaPaciente: true, ativacaoRevisao: 1, ativacaoEdicao: [], ativacaoRefeicoes: [],
    refeicoes: [{ id: 'refeicao-p42b', ordem: 0, nome: 'Café da manhã sintético', orientacoes: '', itens: [] }] };
  const plano = { id: PLANO, pacienteId: PACIENTE, profissionalId: 'profissional-sintetico', titulo: 'Plano A sintético', ativoParaPaciente: true,
    ativacaoRevisao: 1, criadoEm: ISO, atualizadoEm: ISO, draft: versao,
    current: { ...versao, id: 'versao-publicada-p42b', numero: 1, status: 'publicada', publicadoEm: ISO }, historico: [] };
  await page.route((url) => url.pathname === `/api/pacientes/${PACIENTE}/planos-alimentares/${PLANO}`,
    (route) => route.fulfill({ status: 200, json: plano }));
  await page.route((url) => url.pathname === `/api/pacientes/${PACIENTE}/planos-alimentares/${PLANO}/publicacao`, (route) => {
    const corpo = route.request().postDataJSON();
    publicacoes.push(corpo);
    const status = publicar(corpo, publicacoes.length);
    return status === 200 ? route.fulfill({ status: 200, json: plano })
      : route.fulfill({ status, json: { mensagem: 'As restrições do paciente mudaram ou não foram conferidas. Confira a lista atual antes de publicar.' } });
  });
  await page.route((url) => url.pathname === `/api/pacientes/${PACIENTE}/restricoes/conferencia-publicacao`, (route) => {
    conferencias.push(route.request().postDataJSON());
    const r = conferencia(conferencias.length);
    return typeof r === 'number' ? route.fulfill({ status: r, json: { mensagem: 'CANARIO_PRIVADO' } }) : route.fulfill({ status: 200, json: r });
  });
  await page.goto(`/pacientes/${PACIENTE}`);
  await page.getByRole('tab', { name: 'Plano', exact: true }).click();
  await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
  const botao = page.getByRole('button', { name: 'Publicar', exact: true });
  await expect(botao).toBeEnabled();
  return { ...contexto, publicacoes, conferencias, botao };
}

const dialogo = (page) => page.getByRole('dialog', { name: 'Conferir restrições antes de publicar' });

async function semViolacoes(page) {
  const { violations } = await new AxeBuilder({ page }).include('[role$="dialog"]').withTags(TAGS).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((no) => no.target).join(',')}`)).toEqual([]);
}

async function semVazamento(regiao) {
  const texto = await regiao.innerText();
  for (const proibido of [/CANARIO|nao_catalogado|nao_sabe|alergia_alimentar|em_reavaliacao|[0-9a-f]{8}-[0-9a-f]{4}-|[0-9a-f]{64}/, /segur|liberad|compatív|aprovad/i])
    expect(texto).not.toMatch(proibido);
}

test.describe('FOOD06 P4-2b — conferência das restrições na publicação', () => {
  test('área de restrições desligada: publica como antes, sem diálogo e sem ler restrições', async ({ page }) => {
    const { botao, publicacoes, conferencias } = await preparar(page, { disponivel: false });
    await botao.click();
    await expect.poll(() => publicacoes.length).toBe(1);
    expect(publicacoes[0]).not.toHaveProperty('restricoesConferidas');
    expect(conferencias).toEqual([]);
    await expect(dialogo(page)).toHaveCount(0);
  });

  test('lista graves primeiro, escolhas como informação, pendentes fora; só publica marcando, e envia a impressão', async ({ page }) => {
    const { botao, publicacoes, conferencias } = await preparar(page);
    await botao.click();
    const d = dialogo(page);
    await expect(d).toBeVisible();
    await expect(d.getByText('O sistema não comparou este plano com as restrições abaixo. A conferência é sua.')).toBeVisible();
    const clinicas = d.getByRole('region', { name: 'Restrições clínicas confirmadas' }).getByRole('listitem');
    await expect(clinicas).toHaveText([
      'Amendoim — Alergia alimentar · Gravidade: Grave · Confirmada',
      'Leite — Tipo não informado pelo paciente · Em reavaliação'
    ]);
    await expect(d.getByRole('region', { name: 'Escolhas alimentares registradas (informativo)' }).getByRole('listitem'))
      .toHaveText(['Carne vermelha — Escolha alimentar · Confirmada']);
    await expect(d.getByText('2 informações aguardam conferência na aba Restrições. Elas não aparecem nesta lista e não entram nesta marcação.')).toBeVisible();
    const publicar = d.getByRole('button', { name: 'Publicar plano' });
    await expect(publicar).toBeDisabled();
    await expect(publicar).toHaveAccessibleDescription('Marque a conferência para publicar.');
    await semVazamento(d);
    await semViolacoes(page);
    expect(publicacoes).toEqual([]);
    await d.getByRole('checkbox', { name: 'Conferi este plano em relação às 2 restrições clínicas acima' }).check();
    await expect(publicar).toBeEnabled();
    await publicar.click();
    await expect.poll(() => publicacoes.length).toBe(1);
    expect(publicacoes[0]).toMatchObject({ restricoesConferidas: IMP1 });
    expect(conferencias).toEqual([{}]);
    await expect(d).toHaveCount(0);
    await expect(page.getByText('Plano publicado para o paciente.')).toBeVisible();
  });

  test('voltar ao plano não publica; Esc também fecha', async ({ page }) => {
    const { botao, publicacoes } = await preparar(page);
    await botao.click();
    await dialogo(page).getByRole('button', { name: 'Voltar ao plano' }).click();
    await expect(dialogo(page)).toHaveCount(0);
    await botao.click();
    await expect(dialogo(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialogo(page)).toHaveCount(0);
    expect(publicacoes).toEqual([]);
  });

  test('a lista mudou (409): reabre com o que mudou destacado, desmarcado, e publica com a impressão nova (NUX-A3)', async ({ page }) => {
    const nova = { id: N, estado: 'ativa', alvoDeclarado: 'Camarão', subtipoClinico: 'alergia_alimentar', gravidade: 'grave' };
    const { botao, publicacoes } = await preparar(page, {
      // Depois da conferência: Camarão entrou, Amendoim passou de grave para moderada e Leite saiu.
      conferencia: (n) => (n === 1 ? conferenciaPadrao() : conferenciaPadrao({ impressao: IMP2,
        clinicas: [nova, { ...conferenciaPadrao().clinicas[0], gravidade: 'moderada' }] })),
      publicar: (_c, n) => (n === 1 ? 409 : 200)
    });
    await botao.click();
    const d = dialogo(page);
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Publicar plano' }).click();
    const aviso = d.getByText('O plano não foi publicado: as restrições do paciente mudaram desde a sua conferência. Confira a lista atual; o que mudou está destacado.');
    await expect(aviso).toBeVisible();
    await expect(aviso).toBeFocused();
    await expect(d.getByText('1 restrição deixou de valer desde a sua conferência: Leite.')).toBeVisible();
    const amendoim = d.getByRole('listitem').filter({ hasText: 'Amendoim' });
    await expect(amendoim).toContainText('Alterada desde a última conferência');
    await expect(amendoim).toContainText('Antes: Alergia alimentar · Gravidade: Grave · Confirmada');
    await expect(d.getByRole('checkbox', { name: 'Conferi este plano em relação às 2 restrições clínicas acima' })).toBeVisible();
    const primeira = d.getByRole('region', { name: 'Restrições clínicas confirmadas' }).getByRole('listitem').first();
    await expect(primeira).toContainText('Camarão');
    await expect(primeira).toContainText('Nova desde a última conferência');
    await expect(d.getByText('Nova desde a última conferência')).toHaveCount(1);
    await expect(d.getByRole('checkbox')).not.toBeChecked();
    await expect(d.getByRole('button', { name: 'Publicar plano' })).toBeDisabled();
    await semViolacoes(page);
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Publicar plano' }).click();
    await expect.poll(() => publicacoes.length).toBe(2);
    expect(publicacoes.map((p) => p.restricoesConferidas)).toEqual([IMP1, IMP2]);
    await expect(d).toHaveCount(0);
  });

  test('restrições que o usuário não vê: bloqueia sem revelar conteúdo, sem botão de publicar (NUX-A1)', async ({ page }) => {
    const { botao, publicacoes } = await preparar(page, {
      conferencia: () => ({ ...conferenciaPadrao(), escopo: 'autoria', registrosNaoVisiveis: true, clinicas: [], escolhas: [], paraConferir: 0 })
    });
    await botao.click();
    const d = dialogo(page);
    await expect(d.getByText('Há restrições registradas que você não vê. O rascunho continua salvo; peça a quem tem a permissão clínica para conferir e publicar este plano.')).toBeVisible();
    await expect(d.getByRole('button', { name: 'Publicar plano' })).toHaveCount(0);
    await expect(d.getByRole('checkbox')).toHaveCount(0);
    await semViolacoes(page);
    await d.getByRole('button', { name: 'Voltar ao plano' }).click();
    await expect(d).toHaveCount(0);
    expect(publicacoes).toEqual([]);
  });

  test('falha ao carregar: não publica; "Tentar de novo" relê só as restrições', async ({ page }) => {
    const { botao, publicacoes, conferencias } = await preparar(page, { conferencia: (n) => (n === 1 ? 500 : conferenciaPadrao()) });
    await botao.click();
    const d = dialogo(page);
    await expect(d.getByText('Não foi possível carregar as restrições agora. O plano não foi publicado.')).toBeVisible();
    await expect(d.getByRole('button', { name: 'Publicar plano' })).toHaveCount(0);
    await expect(d).not.toContainText('CANARIO');
    await semViolacoes(page);
    await d.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(d.getByText('Amendoim')).toBeVisible();
    expect(conferencias).toHaveLength(2);
    expect(publicacoes).toEqual([]);
  });

  test('sem restrição clínica: publica sem marcação, mostrando escolhas como informação', async ({ page }) => {
    const { botao, publicacoes } = await preparar(page, {
      conferencia: () => conferenciaPadrao({ exigeConferencia: false, clinicas: [], paraConferir: 0 })
    });
    await botao.click();
    const d = dialogo(page);
    await expect(d.getByText('Não há restrições clínicas confirmadas para conferir. Confira também a aba Restrições se tiver dúvida.')).toBeVisible();
    await expect(d.getByText(/aguarda/)).toHaveCount(0);
    await expect(d.getByText('Carne vermelha')).toBeVisible();
    await expect(d.getByRole('checkbox')).toHaveCount(0);
    await d.getByRole('button', { name: 'Publicar plano' }).click();
    await expect.poll(() => publicacoes.length).toBe(1);
    expect(publicacoes[0]).toMatchObject({ restricoesConferidas: IMP1 });
  });

  test('sem restrição clínica confirmada mas com pendência: a contagem aparece e o texto não é o genérico (NUX-B1)', async ({ page }) => {
    const { botao } = await preparar(page, {
      conferencia: () => conferenciaPadrao({ exigeConferencia: false, clinicas: [], escolhas: [], paraConferir: 1 })
    });
    await botao.click();
    const d = dialogo(page);
    await expect(d.getByText('Não há restrições clínicas confirmadas para conferir.', { exact: true })).toBeVisible();
    await expect(d.getByText('1 informação aguarda conferência na aba Restrições. Ela não aparece nesta lista e não entra nesta marcação.')).toBeVisible();
    await expect(d).not.toContainText('se tiver dúvida');
    await semViolacoes(page);
  });

  test('409 com a mesma lista é conflito do rascunho: fecha o diálogo sem reabrir e relê só uma vez (R4)', async ({ page }) => {
    const { botao, publicacoes, conferencias } = await preparar(page, { publicar: () => 409 });
    await botao.click();
    const d = dialogo(page);
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Publicar plano' }).click();
    await expect(d).toHaveCount(0);
    expect(publicacoes).toHaveLength(1);
    expect(conferencias).toHaveLength(2);
    await expect(page.getByText('O plano não foi publicado: as restrições')).toHaveCount(0);
  });

  test('409 e a releitura falha: trata como conflito, não reabre nem publica de novo (R4)', async ({ page }) => {
    const { botao, publicacoes, conferencias } = await preparar(page, { conferencia: (n) => (n === 1 ? conferenciaPadrao() : 500), publicar: () => 409 });
    await botao.click();
    const d = dialogo(page);
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Publicar plano' }).click();
    await expect(d).toHaveCount(0);
    expect(publicacoes).toHaveLength(1);
    expect(conferencias).toHaveLength(2);
    await expect(page.locator('body')).not.toContainText('CANARIO');
  });

  test('409 e a permissão clínica foi revogada no meio: reabre bloqueado, sem botão de publicar (R4)', async ({ page }) => {
    const { botao, publicacoes } = await preparar(page, {
      conferencia: (n) => (n === 1 ? conferenciaPadrao()
        : { ...conferenciaPadrao(), escopo: 'autoria', registrosNaoVisiveis: true, clinicas: [], escolhas: [], paraConferir: 0, impressao: IMP2 }),
      publicar: () => 409
    });
    await botao.click();
    const d = dialogo(page);
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Publicar plano' }).click();
    await expect(d.getByText(/Há restrições registradas que você não vê/)).toBeVisible();
    await expect(d.getByRole('button', { name: 'Publicar plano' })).toHaveCount(0);
    expect(publicacoes).toHaveLength(1);
  });

  test('reabrir depois de voltar ao plano: caixa desmarcada e publicar desabilitado desde o primeiro quadro (R4)', async ({ page }) => {
    let liberar;
    const segunda = new Promise((r) => { liberar = r; });
    const { botao } = await preparar(page);
    await botao.click();
    const d = dialogo(page);
    await d.getByRole('checkbox').check();
    await d.getByRole('button', { name: 'Voltar ao plano' }).click();
    await page.route((url) => url.pathname.endsWith('/restricoes/conferencia-publicacao'), async (route) => { await segunda; await route.fallback(); });
    await botao.click();
    await expect(d.getByRole('button', { name: 'Publicar plano' })).toHaveCount(0);
    await expect(d.getByRole('checkbox')).toHaveCount(0);
    liberar();
    await expect(d.getByRole('checkbox')).not.toBeChecked();
    await expect(d.getByRole('button', { name: 'Publicar plano' })).toBeDisabled();
  });
});
