import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { PACIENTE, R_CONFIRMADA, listaExemplo, prepararAbaRestricoes } from './fixtures/food06-restricoes-prontuario.mjs';

// FOOD06 P4-1 (NUX-C6): restrições só de leitura no topo da aba "Plano alimentar". Dados sintéticos e BFF simulado. Escopo,
// carteira e concessão são do backend (P3-0a, PostgreSQL); aqui se prova o que o bloco mostra, conta, esconde e para onde leva.

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const PERMISSOES = ['pacientes.ler', 'pacientes.gerenciar', 'planos_alimentares.ler', 'planos_alimentares.gerenciar'];
const AVISO = 'Estes registros ainda não geram alerta automático no plano alimentar. Confira antes de prescrever.';
const bloco = (page) => page.getByRole('region', { name: 'Restrições alimentares' });
const ISO = '2026-11-10T10:00:00.000Z';
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const clinica = (nome, gravidade, sobre = {}) => ({ id: uuid(), revisao: 1, origem: 'profissional', estado: 'ativa', confirmacao: 'confirmada', criadoEm: ISO,
  conteudo: { natureza: 'clinica', subtipoClinico: 'alergia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: nome, gravidade,
    observacao: 'CANARIO observação interna' }, ...sobre });

async function abrirPlano(page) {
  await page.goto(`/pacientes/${PACIENTE}`);
  await page.getByRole('tab', { name: 'Plano', exact: true }).click();
  await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
  await expect(bloco(page).getByRole('heading', { name: 'Restrições alimentares' })).toBeVisible();
}

async function semViolacoes(page) {
  const { violations } = await new AxeBuilder({ page }).include('section.nao-imprimir').withTags(TAGS).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((no) => no.target).join(',')}`)).toEqual([]);
}

async function textoSemVazamento(regiao) {
  const texto = await regiao.innerText();
  for (const proibido of [/CANARIO|nao_catalogado|declaracao_paciente|alergia_alimentar|[0-9a-f]{8}-[0-9a-f]{4}-/, /compat[ií]vel|\bok\b|verificad|liberad/i])
    expect(texto).not.toMatch(proibido);
}

test.describe('FOOD06 P4-1 — restrições no editor do plano', () => {
  test('área desligada: nenhum bloco e nenhuma leitura de restrições', async ({ page }) => {
    const { pedidos } = await prepararAbaRestricoes(page, { disponivel: false, permissoes: PERMISSOES });
    await page.goto(`/pacientes/${PACIENTE}`);
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await page.waitForTimeout(300);
    await expect(bloco(page)).toHaveCount(0);
    expect(pedidos).toEqual([]);
  });

  test('lista, situação em texto, contagem igual à aba, aviso fixo, sem ações nem observação; abre a aba em um clique', async ({ page }) => {
    await prepararAbaRestricoes(page, { permissoes: PERMISSOES });
    await abrirPlano(page);
    // Regressão: o bloco e o editor são irmãos; com a mesma `key`, o bloco aparecia duas vezes e uma cópia ficava velha.
    await expect(bloco(page)).toHaveCount(1);
    const regiao = bloco(page);
    await expect(regiao.getByRole('note')).toHaveText(AVISO);
    await expect(regiao.getByRole('listitem')).toHaveCount(1);
    await expect(regiao.getByRole('listitem')).toHaveText('Carne vermelha — Escolha alimentar · Confirmada');
    await expect(regiao.getByText('2 informações para conferir. Elas não aparecem nesta lista.')).toBeVisible();
    // Pendentes e inativas não aparecem como linha; nada de observação, ids ou palavras de compatibilidade.
    await expect(regiao.getByText('Amendoim')).toHaveCount(0);
    await expect(regiao.getByText('Lactose')).toHaveCount(0);
    await expect(regiao.getByRole('button')).toHaveText(['Abrir restrições', 'Ver o que falta conferir']);
    await textoSemVazamento(regiao);
    await semViolacoes(page);
    await regiao.getByRole('button', { name: 'Abrir restrições' }).click();
    const aba = page.getByRole('region', { name: 'Restrições alimentares' });
    await expect(aba.getByRole('heading', { name: 'Para conferir (2)' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Restrições', exact: true })).toHaveAttribute('aria-selected', 'true');
  });

  test('gravidade antes da situação; grave em reavaliação nunca fica de fora; "E mais N, nenhuma grave" (NUX-B1, NUX-B2)', async ({ page }) => {
    const escolha = (nome) => clinica(nome, undefined, { conteudo: { natureza: 'escolha', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: nome } });
    const itens = [escolha('Escolha A'), escolha('Escolha B'), escolha('Escolha C'), clinica('Leve A', 'leve', { conteudo: { natureza: 'clinica',
      subtipoClinico: 'intolerancia_alimentar', alvo: { tipo: 'nao_catalogado' }, alvoDeclarado: 'Leve A', gravidade: 'leve' } }),
    clinica('Moderada A', 'moderada'), clinica('Camarão', 'grave', { estado: 'em_reavaliacao' })];
    await prepararAbaRestricoes(page, { permissoes: PERMISSOES, lista: () => ({ escopo: 'completo', itens }) });
    await abrirPlano(page);
    const linhas = bloco(page).getByRole('listitem');
    await expect(linhas).toHaveText([
      'Camarão — Alergia alimentar · Gravidade: Grave · Em reavaliação',
      'Moderada A — Alergia alimentar · Gravidade: Moderada · Confirmada',
      'Leve A — Intolerância alimentar · Gravidade: Leve · Confirmada',
      'Escolha A — Escolha alimentar · Confirmada',
      'Escolha B — Escolha alimentar · Confirmada'
    ]);
    await expect(bloco(page).getByText('E mais 1 restrição, não grave.')).toBeVisible();
    // A lista inteira cabe aqui mesmo, sem trocar de aba, e volta ao resumo com o mesmo botão.
    await bloco(page).getByRole('button', { name: 'Mostrar todas' }).click();
    await expect(linhas).toHaveCount(6);
    await expect(bloco(page).getByText(/E mais/)).toHaveCount(0);
    await expect(bloco(page).getByRole('button', { name: 'Mostrar menos' })).toBeFocused();
    await bloco(page).getByRole('button', { name: 'Mostrar menos' }).click();
    await expect(linhas).toHaveCount(5);
    await expect(bloco(page).getByText(/para conferir/)).toHaveCount(0);
    await textoSemVazamento(bloco(page));
  });

  test('estados que não podem parecer "sem restrições" (NUX-A1, NUX-A2)', async ({ page }) => {
    let lista = () => ({ escopo: 'completo', itens: [] });
    await prepararAbaRestricoes(page, { permissoes: PERMISSOES, lista: () => lista() });
    await abrirPlano(page);
    const regiao = bloco(page);
    await expect(regiao.getByText('Nenhuma restrição registrada. Ausência de registro não significa ausência de restrição.')).toBeVisible();

    // Só "para conferir": sem o texto de ausência.
    lista = () => ({ escopo: 'completo', itens: [listaExemplo().itens[0]] });
    await page.getByRole('tab', { name: 'Acompanhamento', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await expect(regiao.getByText('Ainda não há restrições confirmadas ou em reavaliação.')).toBeVisible();
    await expect(regiao.getByText('1 informação para conferir. Ela não aparece nesta lista.')).toBeVisible();
    await expect(regiao).not.toContainText(/Ausência de registro|Nenhuma restrição/);
    // NUX-B3: depois do aviso fixo, a primeira linha é a contagem.
    const linhasTexto = (await regiao.innerText()).split('\n').map((l) => l.trim()).filter(Boolean);
    expect(linhasTexto.slice(linhasTexto.indexOf(AVISO) + 1)[0]).toBe('1 informação para conferir. Ela não aparece nesta lista.');

    // Sem a permissão clínica (escopo "autoria") e nada próprio: texto de escopo limitado, nunca o de ausência.
    lista = () => ({ escopo: 'autoria', itens: [] });
    await page.getByRole('tab', { name: 'Acompanhamento', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await expect(regiao.getByText('Você vê só os registros que fez. Confirmar ou rejeitar restrições exige profissional com permissão clínica.')).toBeVisible();
    await expect(regiao.getByText('Você não registrou restrições para este paciente. Pode haver registros de outros profissionais que você não vê.')).toBeVisible();
    await expect(regiao).not.toContainText('Nenhuma restrição registrada');
    await expect(regiao.getByRole('note')).toHaveText(AVISO);

    // Falha: aviso, mensagem, tentar de novo e link; nada de texto de ausência. Depois de tentar, carrega.
    lista = () => 500;
    await page.getByRole('tab', { name: 'Acompanhamento', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await expect(regiao.getByText('Não foi possível carregar as restrições agora. Confira a aba Restrições antes de prescrever.')).toBeVisible();
    await expect(regiao.getByRole('note')).toHaveText(AVISO);
    await expect(regiao.getByRole('button', { name: 'Abrir restrições' })).toBeVisible();
    await expect(regiao).not.toContainText(/Nenhuma restrição|CANARIO/);
    await semViolacoes(page);
    lista = listaExemplo;
    await regiao.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(regiao.getByText('2 informações para conferir. Elas não aparecem nesta lista.')).toBeVisible();
  });

  test('carregando devagar: nunca mostra ausência nem "nenhuma" antes da resposta (NUX-B4)', async ({ page }) => {
    let liberar;
    const espera = new Promise((r) => { liberar = r; });
    await prepararAbaRestricoes(page, { permissoes: PERMISSOES, lista: () => ({ escopo: 'completo', itens: [] }) });
    await page.route((url) => url.pathname.endsWith(`/pacientes/${PACIENTE}/restricoes/listar`), async (route) => { await espera; await route.fallback(); });
    await page.goto(`/pacientes/${PACIENTE}`);
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    const regiao = bloco(page);
    await expect(regiao.locator('[aria-busy="true"]')).toBeVisible();
    await expect(regiao.getByRole('note')).toHaveText(AVISO);
    await expect(regiao).toContainText('Carregando restrições…');
    await expect(regiao).not.toContainText(/Nenhuma|Ainda não há|Ausência/);
    liberar();
    await expect(regiao.getByText('Nenhuma restrição registrada. Ausência de registro não significa ausência de restrição.')).toBeVisible();
  });

  test('ida e volta: o bloco relê a lista depois de confirmar na aba (NUX-A7); nada guardado no navegador', async ({ page }) => {
    let lista = listaExemplo();
    const { pedidos } = await prepararAbaRestricoes(page, {
      permissoes: PERMISSOES,
      lista: () => lista,
      confirmar: (corpo, id) => {
        lista = { ...lista, itens: lista.itens.map((i) => (i.id === id ? { ...i, confirmacao: 'confirmada', revisao: i.revisao + 1 } : i)) };
        return { id, revisao: corpo.revisao + 1, confirmacao: 'confirmada' };
      }
    });
    await abrirPlano(page);
    await bloco(page).getByRole('button', { name: 'Abrir restrições' }).click();
    const aba = page.getByRole('region', { name: 'Restrições alimentares' });
    await aba.getByRole('button', { name: 'Confirmar: alergia alimentar: Amendoim' }).click();
    await page.locator('[role$="dialog"]').getByRole('button', { name: 'Confirmar' }).click();
    await expect(aba.getByRole('heading', { name: 'Para conferir (1)' })).toBeVisible();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await expect(bloco(page).getByText('1 informação para conferir. Ela não aparece nesta lista.')).toBeVisible();
    await expect(bloco(page).getByRole('listitem').first()).toHaveText('Amendoim — Alergia alimentar · Gravidade: Grave · Confirmada');
    expect(pedidos.filter((p) => p.caminho.endsWith('/listar') && !p.caminho.includes('solicitacoes')).length).toBeGreaterThanOrEqual(3);
    expect(pedidos.some((p) => p.caminho.endsWith(`/${R_CONFIRMADA}/confirmar`))).toBe(false);
    const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(guardado).not.toMatch(/Amendoim|Carne vermelha|restric/i);
  });

  test('vai direto ao que falta conferir e volta ao plano sem perder o lugar', async ({ page }) => {
    await prepararAbaRestricoes(page, { permissoes: PERMISSOES });
    await abrirPlano(page);
    await bloco(page).getByRole('button', { name: 'Ver o que falta conferir' }).click();
    await expect(page.getByRole('heading', { name: 'Para conferir (2)' })).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Para conferir (2)' })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Voltar ao plano alimentar' })).toBeInViewport();
    await page.getByRole('button', { name: 'Voltar ao plano alimentar' }).click();
    await expect(page.getByRole('tab', { name: 'Plano alimentar', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(bloco(page).getByRole('heading', { name: 'Restrições alimentares' })).toBeFocused();

    // Quem entra pela própria aba não veio do plano: sem botão de volta.
    await page.getByRole('tab', { name: 'Restrições', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Para conferir (2)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Voltar ao plano alimentar' })).toHaveCount(0);
  });

  test('impressão: o bloco não aparece (NUX-A9)', async ({ page }) => {
    await prepararAbaRestricoes(page, { permissoes: PERMISSOES });
    await abrirPlano(page);
    await page.emulateMedia({ media: 'print' });
    await expect(bloco(page)).toBeHidden();
    await page.emulateMedia({ media: 'screen' });
    await expect(bloco(page)).toBeVisible();
  });

  test('celular: sem rolagem horizontal e sem violações', async ({ page }, info) => {
    test.skip(!info.project.name.includes('mobile'), 'só no projeto de celular');
    await prepararAbaRestricoes(page, { permissoes: PERMISSOES });
    await abrirPlano(page);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await semViolacoes(page);
  });
});
