import { expect, test } from '@playwright/test';
import { instante, pacienteId, preparar } from './fixtures-console-sintetico.mjs';

// Todo documento que sai no papel passa pela mesma conferência: só a folha, sem botão, sem corte na largura do A4 e sem página em branco no fim.
// O relatório factual tem prova própria com PDF real em food06-tabela-factual.spec.mjs. Tudo aqui é sintético.

/** Largura útil do A4 com a margem de 20 mm do sistema, a 96 pontos por polegada. */
const LARGURA_PAPEL = Math.round((210 - 40) / 25.4 * 96);

/** Troca a impressão do navegador por uma conferência feita enquanto a folha ainda existe. */
async function conferirPapel(page) {
  const papeis = [];
  await page.exposeFunction('__conferirPapel', async () => {
    const tela = page.viewportSize();
    await page.emulateMedia({ media: 'print' });
    await page.setViewportSize({ width: LARGURA_PAPEL, height: 971 });
    const folha = await page.evaluate(() => {
      const visiveis = [...document.querySelectorAll('.folha-documento')].filter((elemento) => elemento.checkVisibility({ visibilityProperty: true }) && elemento.getBoundingClientRect().height > 0);
      const alvo = visiveis[0];
      const aparece = (elemento) => elemento.checkVisibility({ visibilityProperty: true }) && elemento.getClientRects().length > 0;
      const limite = alvo?.getBoundingClientRect();
      return {
        folhas: visiveis.length,
        texto: alvo?.innerText ?? '',
        controles: [...(alvo?.querySelectorAll('button, input, select, textarea, a[href]') ?? [])].filter(aparece).map((elemento) => elemento.textContent),
        fora: [...document.body.querySelectorAll('*')].filter((elemento) => !elemento.closest('.folha-documento') && aparece(elemento) && !elemento.querySelector('.folha-documento')
          && [...elemento.childNodes].some((no) => no.nodeType === 3 && no.textContent.trim())).map((elemento) => elemento.textContent.trim().slice(0, 40)),
        cortados: [...(alvo?.querySelectorAll('*') ?? [])].filter((elemento) => aparece(elemento) && elemento.getBoundingClientRect().right > limite.right + 1).map((elemento) => elemento.textContent.trim().slice(0, 40)),
        altura: limite?.height ?? 0
      };
    });
    const pdf = (await page.pdf({ format: 'A4', preferCSSPageSize: false })).toString('latin1');
    papeis.push({ ...folha, paginas: pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0 });
    await page.emulateMedia({ media: null });
    if (tela) await page.setViewportSize(tela);
  });
  await page.addInitScript(() => {
    window.print = () => { void window.__conferirPapel().then(() => window.dispatchEvent(new Event('afterprint'))); };
  });
  return async (contem, naoContem) => {
    await expect.poll(() => papeis.length, { timeout: 20_000 }).toBe(1);
    const [papel] = papeis.splice(0);
    expect(papel.folhas, 'uma folha por impressão').toBe(1);
    expect(papel.controles, 'nenhum botão ou campo no papel').toEqual([]);
    expect(papel.fora, 'nada da tela fora da folha').toEqual([]);
    expect(papel.cortados, 'nada passa da largura do papel').toEqual([]);
    for (const texto of contem) expect(papel.texto).toContain(texto);
    for (const texto of naoContem) expect(papel.texto).not.toContain(texto);
    expect(papel.paginas, 'sem página em branco sobrando').toBeLessThanOrEqual(Math.ceil(papel.altura / 900) + 1);
    expect(papel.paginas).toBeGreaterThan(0);
  };
}

const item = (numero) => ({
  id: `item-${numero}`, descricao: `Alimento sintético ${numero} com nome bem comprido para ocupar a linha`, quantidade: 1, unidade: 'porção', porcaoGramas: 100, nutrientes: {},
  orientacoes: 'Preparo sintético', substituicoes: [{ id: `troca-${numero}`, descricao: `Troca sintética ${numero}`, quantidade: 1, unidade: 'porção', porcaoGramas: 90 }]
});
const plano = {
  id: 'plano-papel', titulo: 'Plano sintético', numeroVersao: 1, publicadoEm: instante, orientacoes: 'Orientação geral sintética', metas: {},
  totais: {}, refeicoes: Array.from({ length: 6 }, (_, indice) => ({ id: `r-${indice}`, nome: `Refeição sintética ${indice + 1}`, horario: `${String(7 + indice * 2).padStart(2, '0')}:00`, orientacoes: 'Coma devagar', itens: [item(indice * 2 + 1), item(indice * 2 + 2)] }))
};
const portal = {
  paciente: { id: pacienteId, nome: 'Paciente Um Sintético', statusAdesao: 'aderente' }, perfil: { profissionalResponsavelId: 'cdn-prof-a', preferenciasContato: {} },
  resumo: { consultasProximas: 0, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0 }, consultasProximas: [], formulariosPendentes: [], formulariosRespondidos: [],
  mensagensRecentes: [], notificacoesPaciente: [], planoAlimentar: null, linhaDoTempo: [], lgpd: { versaoAtual: '1', documentosLegais: [], consentimentos: [], solicitacoes: [] }
};

test.describe('Papel: documentos do paciente', () => {
  const abrirPlano = async ({ context, page }) => {
    const papel = await conferirPapel(page);
    await preparar(context, { papel: 'Patient', respostas: {
      'GET /api/portal/paciente': portal,
      'GET /api/portal/paciente/planos-alimentares': { itens: [{ id: plano.id, titulo: plano.titulo, numeroVersao: 1, publicadoEm: instante }], total: 1, pagina: 1, limite: 10 },
      [`GET /api/portal/paciente/planos-alimentares/${plano.id}`]: plano
    } });
    await page.goto('/portal/plano');
    return papel;
  };

  test('plano completo', async ({ context, page }) => {
    const papel = await abrirPlano({ context, page });
    await page.getByRole('button', { name: 'Imprimir ou salvar PDF' }).click();
    await papel(['Plano sintético', 'Refeição sintética 1', 'Refeição sintética 6', 'Orientação geral sintética', 'Troca sintética 12'], ['Lista de compras', 'Atualizar']);
  });

  test('plano resumido', async ({ context, page }) => {
    const papel = await abrirPlano({ context, page });
    await page.getByRole('button', { name: 'Imprimir resumido' }).click();
    await papel(['Refeição sintética 1', 'Refeição sintética 6'], ['Orientação geral sintética', 'Troca sintética']);
  });

  test('lista de compras', async ({ context, page }) => {
    const papel = await abrirPlano({ context, page });
    await page.getByRole('button', { name: 'Lista de compras' }).click();
    await page.getByRole('dialog', { name: 'Lista de compras' }).getByRole('button', { name: 'Imprimir lista' }).click();
    await papel(['Lista de compras para', 'Alimento sintético 12'], ['Plano sintético', 'Comprar para']);
  });
});

test.describe('Papel: documentos da clínica', () => {
  test('agenda do dia', async ({ context, page }) => {
    const papel = await conferirPapel(page);
    const hoje = new Date();
    const consultas = Array.from({ length: 12 }, (_, indice) => ({
      id: `papel-${indice}`, tenantId: 'cdn-tenant', pacienteId, pacienteNome: `Paciente ${indice + 1} Sintético`, profissionalId: 'cdn-prof-a', profissionalNome: 'Profissional A Sintético',
      titulo: 'Consulta', status: 'agendada', modalidade: 'presencial', inicioEm: new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 8 + indice).toISOString(),
      fimEm: new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 8 + indice, 50).toISOString(), timezone: 'America/Sao_Paulo', observacoes: 'Anotação interna sintética',
      notificacoes: {}, statusPagamento: 'pendente', criadoEm: instante
    }));
    await preparar(context, { respostas: { 'GET /api/agenda/consultas': consultas, 'GET /api/agenda/feed': consultas.map((consulta) => ({ ...consulta, tipo: 'consulta' })) } });
    await page.goto('/agenda');
    await page.getByRole('region', { name: 'Resumo do dia' }).getByRole('button', { name: 'Imprimir o dia' }).click();
    await page.getByRole('dialog', { name: 'Imprimir a agenda do dia' }).getByRole('button', { name: 'Imprimir', exact: true }).click();
    await papel(['Paciente 1 Sintético', 'Paciente 12 Sintético'], ['Anotação interna', 'Próximo horário livre']);
  });

  test('documento emitido no prontuário', async ({ context, page }) => {
    const papel = await conferirPapel(page);
    const documento = {
      id: 'doc-sintetico', pacienteId, tipo: 'encaminhamento', titulo: 'Encaminhamento sintético', emitidoEm: instante, variaveisVazias: [],
      cabecalho: { clinicaNome: 'Clínica Sintética', clinicaEndereco: 'Endereço sintético' }, paragrafos: ['Primeiro parágrafo sintético.', 'Último parágrafo sintético.']
    };
    await preparar(context, { respostas: { [`GET /api/pacientes/${pacienteId}/documentos`]: [documento] } });
    await page.goto(`/pacientes/${pacienteId}?aba=documentos`);
    await page.getByRole('button', { name: 'Ver', exact: true }).click();
    await page.getByRole('button', { name: 'Imprimir / salvar PDF' }).click();
    await papel(['Clínica Sintética', 'Último parágrafo sintético.'], ['Cancelar documento', 'Paciente Um Sintético']);
  });

  test('respostas de um formulário', async ({ context, page }) => {
    const papel = await conferirPapel(page);
    const resposta = {
      respostaId: 'resposta-1', envioId: 'envio-1', pacienteId, questionarioId: 'q-1', finalizadoEm: instante, totalRespostas: 30,
      respostas: Array.from({ length: 30 }, (_, indice) => ({ perguntaId: `p-${indice}`, tipo: 'texto', enunciado: `Pergunta sintética ${indice + 1}?`, valor: `Resposta sintética ${indice + 1}` }))
    };
    const leitura = {
      questionarioId: 'q-1', pacientes: [], perguntas: [], filtros: { tamanho: 25 }, timezone: 'America/Sao_Paulo', totalConsulta: 1, proximoCursor: null,
      resumo: { totalRespostas: 1, totalPacientes: 1, totalPerguntas: 30, mediaRespostasPorEnvio: 30 }, respostas: [resposta]
    };
    await preparar(context, { respostas: {
      'GET /api/auth/session': { autenticado: true, tenantSlug: 'cdn-sintetico', email: 'sintetico@example.test', papel: 'Professional', permissoes: ['console.acessar', 'questionarios.ler', 'questionarios.gerenciar'], destinoInicial: '/questionarios', expiraEm: '2099-12-31T12:00:00.000Z' },
      'GET /api/questionarios': { itens: [{ id: 'q-1', titulo: 'Formulário sintético', status: 'publicado', versao: 1 }], total: 1 },
      'GET /api/categorias-pergunta': [], 'GET /api/biblioteca-perguntas': [], 'GET /api/questionarios/modelos': [], 'GET /api/questionarios/q-1/perguntas': [],
      'GET /api/questionarios/q-1/respostas/leitura-clinica': leitura,
      'GET /api/questionarios/q-1/respostas/pagina': leitura
    } });
    await page.goto('/questionarios?aba=respostas');
    await page.getByRole('tab', { name: 'Respostas', exact: true }).click();
    await page.getByRole('button', { name: 'Ler envio' }).click();
    await page.getByRole('button', { name: 'Imprimir respostas' }).click();
    await papel(['Formulário sintético', 'Paciente Um Sintético', 'Pergunta sintética 30?', 'Resposta sintética 30', 'Guarde em local seguro'], ['Voltar à lista', 'Comparar este envio']);
  });
});
