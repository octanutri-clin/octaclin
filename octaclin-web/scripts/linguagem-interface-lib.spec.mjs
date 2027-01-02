import assert from 'node:assert/strict';
import test from 'node:test';
import { auditarCodigoInterface, corrigirCodigoInterface } from './linguagem-interface-lib.mjs';

test('corrige apenas textos que podem ser apresentados na interface', () => {
  const codigo = `
    const status = 'nao_alterar_contrato';
    const item = { status: 'pendente', titulo: 'Formulario clinico' };
    export function Tela() {
      return <button aria-label="Proxima acao">Nao foi possivel carregar o Dashboard</button>;
    }
  `;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.tsx');

  assert.match(corrigido, /const status = 'nao_alterar_contrato'/);
  assert.match(corrigido, /status: 'pendente'/);
  assert.match(corrigido, /titulo: 'Formulário clínico'/);
  assert.match(corrigido, /aria-label="Próxima ação"/);
  assert.match(corrigido, />Não foi possível carregar o painel clínico</);
  assert.equal(auditarCodigoInterface(corrigido, 'teste.tsx').length, 0);
});

test('preserva caixa ao aplicar acentos', () => {
  const codigo = `export const Tela = () => <p>NAO ha FORMULARIOS; Proximos horarios.</p>`;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.tsx');
  assert.match(corrigido, /NÃO há FORMULÁRIOS; Próximos horários/);
});

test('nao corrige parcialmente palavras derivadas com caracteres Unicode', () => {
  const codigo = `export const Tela = () => <nav aria-label="Paginação de pacientes">Página atual</nav>`;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.tsx');
  assert.match(corrigido, /Paginação de pacientes/);
  assert.doesNotMatch(corrigido, /Páginação/);
  assert.equal(auditarCodigoInterface(corrigido, 'teste.tsx').length, 0);
});

test('corrige textos em expressoes condicionais renderizadas no JSX', () => {
  const codigo = `export const Tela = ({ salvando }) => <button>{salvando ? 'Enviando solicitacao' : 'Confirmar solicitacao'}</button>`;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.tsx');
  assert.match(corrigido, /'Enviando solicitação' : 'Confirmar solicitação'/);
  assert.equal(auditarCodigoInterface(corrigido, 'teste.tsx').length, 0);
});

test('corrige seletores Playwright sem alterar papeis ou rotas', () => {
  const codigo = `
    await page.getByRole('button', { name: 'Confirmar solicitacao' }).click();
    await expect(page.getByText('Nao foi possivel carregar')).toBeVisible();
    await page.goto('/nao-alterar-rota');
  `;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.spec.mjs');
  assert.match(corrigido, /getByRole\('button', \{ name: 'Confirmar solicitação' \}\)/);
  assert.match(corrigido, /getByText\('Não foi possível carregar'\)/);
  assert.match(corrigido, /goto\('\/nao-alterar-rota'\)/);
});

test('corrige alternativas condicionais enviadas para feedback visivel', () => {
  const codigo = `setSucesso(ok ? 'Simulacao concluida' : 'Nao foi possivel concluir')`;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.tsx');
  assert.match(corrigido, /'Simulação concluída' : 'Não foi possível concluir'/);
});

test('preserva identificadores comparados dentro do JSX', () => {
  const codigo = `export const Tela = ({ area }) => <>{area === 'integracoes' ? <p>Configuracoes</p> : null}</>`;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.tsx');
  assert.match(corrigido, /area === 'integracoes'/);
  assert.match(corrigido, />Configurações</);
});

test('corrige alternativas de atributos visiveis sem tocar a condicao', () => {
  const codigo = `export const Tela = ({ visao }) => <button aria-label={visao === 'semana' ? 'Proxima semana' : 'Proximo periodo'} />`;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.tsx');
  assert.match(corrigido, /visao === 'semana'/);
  assert.match(corrigido, /'Próxima semana' : 'Próximo período'/);
});

test('acentua parametro e parametros em rotulos visiveis', () => {
  const codigo = `export const Tela = () => <label htmlFor="template-parametros">Parametros do corpo</label>`;
  assert.equal(auditarCodigoInterface(codigo, 'teste.tsx').length, 1);
  const corrigido = corrigirCodigoInterface(codigo, 'teste.tsx');
  assert.match(corrigido, />Parâmetros do corpo</);
  assert.match(corrigido, /htmlFor="template-parametros"/);
  assert.match(corrigirCodigoInterface(`setErro('Parametro ausente')`, 'teste.tsx'), /'Parâmetro ausente'/);
});

test('encontra frases em mapas de rotulos, avisos lancados e textos com variaveis', () => {
  const codigo = `
    const ROTULO = { alta: 'Relatorio de alta' };
    function falhar(n) { throw new Error(\`Nao foi possivel ler \${n} sessoes do paciente\`); }
  `;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.ts');
  assert.match(corrigido, /'Relatório de alta'/);
  assert.match(corrigido, /`Não foi possível ler \$\{n\} sessões do paciente`/);
  assert.equal(auditarCodigoInterface(corrigido, 'teste.ts').length, 0);
});

test('nao altera identificador, chave nem comparacao com a mensagem do servidor', () => {
  const codigo = `
    import x from './nao mexer';
    const classe = 'sm:p-cartao text-padrao';
    const regras = new Map(); regras.set('operacao Data invalida.', 1);
    const mapa = { 'Sessao nao encontrada.': 1 };
    const igual = mensagem === 'Sessao nao encontrada.' || mensagem.includes('nao encontrada aqui');
    await fetch('/api/sessao?area=secao&x=ultimo');
  `;
  assert.equal(corrigirCodigoInterface(codigo, 'teste.ts'), codigo);
});

test('acentua finais que o português nunca escreve sem acento e atributos próprios dos componentes', () => {
  const corrigir = (codigo) => corrigirCodigoInterface(codigo, 'x.tsx');
  assert.equal(corrigir(`<Casca navLabel="Navegacao do portal" />`), `<Casca navLabel="Navegação do portal" />`);
  assert.equal(corrigir(`<p>Frustracao, REQUISICOES, confusoes e pressao</p>`), `<p>Frustração, REQUISIÇÕES, confusões e pressão</p>`);
  for (const intacto of [`<p className="grid navegacao gap-2" />`, `<p>/api/navegacao</p>`, `const a = navegacao.map(() => 1);`, `<p>Separação, São Paulo e cão</p>`]) {
    assert.equal(corrigir(intacto), intacto);
  }
});

test('nos testes, titulo usado como filtro e resposta simulada do servidor ficam como estao', () => {
  const codigo = `test('area de operacoes', () => { const corpo = { message: 'Nao foi possivel concluir.' }; page.getByText('Nao foi possivel'); });`;
  const corrigido = corrigirCodigoInterface(codigo, 'teste.spec.mjs', { frases: false });
  assert.match(corrigido, /'area de operacoes'/);
  assert.match(corrigido, /message: 'Nao foi possivel concluir\.'/);
  assert.match(corrigido, /getByText\('Não foi possível'\)/);
});

test('encontra o rotulo de uma palavra so em mapa de rotulos, sem mexer em codigo', () => {
  const codigo = `const ROTULO = { media: 'Media', enviado: 'Disponivel', evento: 'media', Referencia: chave };`;
  assert.equal(corrigirCodigoInterface(codigo, 'teste.ts'), `const ROTULO = { media: 'Média', enviado: 'Disponível', evento: 'media', Referencia: chave };`);
});
