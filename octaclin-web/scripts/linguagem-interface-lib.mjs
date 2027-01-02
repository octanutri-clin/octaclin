import ts from 'typescript';

export const termosInterface = new Map([
  ['acao', 'ação'],
  ['media', 'média'],
  ['acoes', 'ações'],
  ['adesao', 'adesão'],
  ['alteracao', 'alteração'],
  ['alteracoes', 'alterações'],
  ['aparecerao', 'aparecerão'],
  ['apos', 'após'],
  ['ate', 'até'],
  ['area', 'área'],
  ['areas', 'áreas'],
  ['aprovacao', 'aprovação'],
  ['atencao', 'atenção'],
  ['atualizacao', 'atualização'],
  ['ativacao', 'ativação'],
  ['automatico', 'automático'],
  ['automacoes', 'automações'],
  ['antropometrica', 'antropométrica'],
  ['antropometricas', 'antropométricas'],
  ['avaliacao', 'avaliação'],
  ['avaliacoes', 'avaliações'],
  ['analise', 'análise'],
  ['cabecalho', 'cabeçalho'],
  ['calculo', 'cálculo'],
  ['calculos', 'cálculos'],
  ['catalogo', 'catálogo'],
  ['classificacao', 'classificação'],
  ['codigo', 'código'],
  ['clinica', 'clínica'],
  ['clinicas', 'clínicas'],
  ['clinico', 'clínico'],
  ['comunicacao', 'comunicação'],
  ['comunicacoes', 'comunicações'],
  ['composicao', 'composição'],
  ['concluida', 'concluída'],
  ['conclusao', 'conclusão'],
  ['confirmacao', 'confirmação'],
  ['conexao', 'conexão'],
  ['configuracao', 'configuração'],
  ['configuracoes', 'configurações'],
  ['conteudo', 'conteúdo'],
  ['copia', 'cópia'],
  ['criterio', 'critério'],
  ['condicoes', 'condições'],
  ['descricao', 'descrição'],
  ['declaracao', 'declaração'],
  ['diagnostico', 'diagnóstico'],
  ['diretorio', 'diretório'],
  ['diaria', 'diária'],
  ['diarias', 'diárias'],
  ['disponivel', 'disponível'],
  ['disponiveis', 'disponíveis'],
  ['distribuicao', 'distribuição'],
  ['edicao', 'edição'],
  ['endereco', 'endereço'],
  ['energetica', 'energética'],
  ['equacoes', 'equações'],
  ['evidencia', 'evidência'],
  ['evolucao', 'evolução'],
  ['evolucoes', 'evoluções'],
  ['execucao', 'execução'],
  ['expiracao', 'expiração'],
  ['exibicao', 'exibição'],
  ['formulario', 'formulário'],
  ['formularios', 'formulários'],
  ['formula', 'fórmula'],
  ['fotografica', 'fotográfica'],
  ['fotograficas', 'fotográficas'],
  ['historico', 'histórico'],
  ['grafico', 'gráfico'],
  ['ha', 'há'],
  ['horario', 'horário'],
  ['horarios', 'horários'],
  ['indisponivel', 'indisponível'],
  ['identificacao', 'identificação'],
  ['informacao', 'informação'],
  ['informacoes', 'informações'],
  ['impressao', 'impressão'],
  ['integracao', 'integração'],
  ['integracoes', 'integrações'],
  ['interpretacao', 'interpretação'],
  ['inicio', 'início'],
  ['ja', 'já'],
  ['metodo', 'método'],
  ['mes', 'mês'],
  ['modulo', 'módulo'],
  ['modulos', 'módulos'],
  ['nao', 'não'],
  ['necessario', 'necessário'],
  ['necessarios', 'necessários'],
  ['nivel', 'nível'],
  ['nutricao', 'nutrição'],
  ['numero', 'número'],
  ['obrigatoria', 'obrigatória'],
  ['observacao', 'observação'],
  ['observacoes', 'observações'],
  ['opcao', 'opção'],
  ['opcoes', 'opções'],
  ['operacao', 'operação'],
  ['operacoes', 'operações'],
  ['orientacao', 'orientação'],
  ['orientacoes', 'orientações'],
  ['pagina', 'página'],
  ['parametro', 'parâmetro'],
  ['parametros', 'parâmetros'],
  ['pendencia', 'pendência'],
  ['pendencias', 'pendências'],
  ['permissao', 'permissão'],
  ['permissoes', 'permissões'],
  ['periodo', 'período'],
  ['periodos', 'períodos'],
  ['politica', 'política'],
  ['podera', 'poderá'],
  ['posicao', 'posição'],
  ['possivel', 'possível'],
  ['prioritarios', 'prioritários'],
  ['preferencia', 'preferência'],
  ['preferencias', 'preferências'],
  ['prescricao', 'prescrição'],
  ['protecao', 'proteção'],
  ['proteinas', 'proteínas'],
  ['proxima', 'próxima'],
  ['proximas', 'próximas'],
  ['proximo', 'próximo'],
  ['proximos', 'próximos'],
  ['prontuario', 'prontuário'],
  ['publicacao', 'publicação'],
  ['publica', 'pública'],
  ['publicas', 'públicas'],
  ['publico', 'público'],
  ['questionario', 'questionário'],
  ['questionarios', 'questionários'],
  ['rapida', 'rápida'],
  ['rapidas', 'rápidas'],
  ['receituario', 'receituário'],
  ['refeicao', 'refeição'],
  ['refeicoes', 'refeições'],
  ['relatorio', 'relatório'],
  ['responsavel', 'responsável'],
  ['retencao', 'retenção'],
  ['revisao', 'revisão'],
  ['rotulo', 'rótulo'],
  ['rotacao', 'rotação'],
  ['selecao', 'seleção'],
  ['secao', 'seção'],
  ['seguranca', 'segurança'],
  ['subareas', 'subáreas'],
  ['sessao', 'sessão'],
  ['sensivel', 'sensível'],
  ['serie', 'série'],
  ['sera', 'será'],
  ['serao', 'serão'],
  ['situacao', 'situação'],
  ['simulacao', 'simulação'],
  ['dependera', 'dependerá'],
  ['solicitacao', 'solicitação'],
  ['solicitacoes', 'solicitações'],
  ['so', 'só'],
  ['sugestao', 'sugestão'],
  ['sugestoes', 'sugestões'],
  ['tambem', 'também'],
  ['terapeutica', 'terapêutica'],
  ['terapeuticas', 'terapêuticas'],
  ['titulo', 'título'],
  ['transicao', 'transição'],
  ['ultima', 'última'],
  ['ultimo', 'último'],
  ['unica', 'única'],
  ['unico', 'único'],
  ['usuario', 'usuário'],
  ['usuarios', 'usuários'],
  ['validacao', 'validação'],
  ['valido', 'válido'],
  ['versao', 'versão'],
  ['versoes', 'versões'],
  ['visao', 'visão'],
  ['visualizacao', 'visualização'],
  ['vinculo', 'vínculo'],
  ['voce', 'você'],
  ['alguem', 'alguém'],
  ['almoco', 'almoço'],
  ['aparecera', 'aparecerá'],
  ['aplicaveis', 'aplicáveis'],
  ['ativacoes', 'ativações'],
  ['audio', 'áudio'],
  ['automacao', 'automação'],
  ['automatica', 'automática'],
  ['biologica', 'biológica'],
  ['calendario', 'calendário'],
  ['cartao', 'cartão'],
  ['circulo', 'círculo'],
  ['circulos', 'círculos'],
  ['clinicos', 'clínicos'],
  ['comparacao', 'comparação'],
  ['concluidas', 'concluídas'],
  ['concluido', 'concluído'],
  ['concluidos', 'concluídos'],
  ['condicao', 'condição'],
  ['confirmara', 'confirmará'],
  ['credito', 'crédito'],
  ['cronologica', 'cronológica'],
  ['debito', 'débito'],
  ['decisao', 'decisão'],
  ['deixara', 'deixará'],
  ['diario', 'diário'],
  ['diarios', 'diários'],
  ['divergencia', 'divergência'],
  ['divergencias', 'divergências'],
  ['duracao', 'duração'],
  ['edicoes', 'edições'],
  ['emissao', 'emissão'],
  ['energetico', 'energético'],
  ['entao', 'então'],
  ['equacao', 'equação'],
  ['especifica', 'específica'],
  ['especifico', 'específico'],
  ['estao', 'estão'],
  ['excluido', 'excluído'],
  ['execucoes', 'execuções'],
  ['exclusao', 'exclusão'],
  ['explicita', 'explícita'],
  ['explicito', 'explícito'],
  ['exportacao', 'exportação'],
  ['fotografico', 'fotográfico'],
  ['fotograficos', 'fotográficos'],
  ['gamificacao', 'gamificação'],
  ['gestacao', 'gestação'],
  ['gestacoes', 'gestações'],
  ['habitos', 'hábitos'],
  ['historicos', 'históricos'],
  ['importacao', 'importação'],
  ['instrucoes', 'instruções'],
  ['invalido', 'inválido'],
  ['invalidos', 'inválidos'],
  ['irreversiveis', 'irreversíveis'],
  ['irreversivel', 'irreversível'],
  ['liberacao', 'liberação'],
  ['mantem', 'mantém'],
  ['maximo', 'máximo'],
  ['metrica', 'métrica'],
  ['midia', 'mídia'],
  ['minimo', 'mínimo'],
  ['navegacao', 'navegação'],
  ['ninguem', 'ninguém'],
  ['notificacao', 'notificação'],
  ['notificacoes', 'notificações'],
  ['numeros', 'números'],
  ['obrigatorias', 'obrigatórias'],
  ['obrigatorio', 'obrigatório'],
  ['obrigatorios', 'obrigatórios'],
  ['ola', 'olá'],
  ['padrao', 'padrão'],
  ['paginacao', 'paginação'],
  ['peca', 'peça'],
  ['porcao', 'porção'],
  ['porcoes', 'porções'],
  ['previa', 'prévia'],
  ['propria', 'própria'],
  ['proprio', 'próprio'],
  ['proprietario', 'proprietário'],
  ['receberao', 'receberão'],
  ['recalculo', 'recálculo'],
  ['recomendacao', 'recomendação'],
  ['redefinicao', 'redefinição'],
  ['responsaveis', 'responsáveis'],
  ['retificacao', 'retificação'],
  ['reutilizaveis', 'reutilizáveis'],
  ['revogacao', 'revogação'],
  ['revogara', 'revogará'],
  ['revogavel', 'revogável'],
  ['saida', 'saída'],
  ['sairam', 'saíram'],
  ['sao', 'são'],
  ['saude', 'saúde'],
  ['series', 'séries'],
  ['servico', 'serviço'],
  ['servicos', 'serviços'],
  ['sessoes', 'sessões'],
  ['simulacoes', 'simulações'],
  ['sincronizacao', 'sincronização'],
  ['sodio', 'sódio'],
  ['substituida', 'substituída'],
  ['substituidas', 'substituídas'],
  ['substituicao', 'substituição'],
  ['substituicoes', 'substituições'],
  ['tecnica', 'técnica'],
  ['tecnico', 'técnico'],
  ['temporario', 'temporário'],
  ['ultimas', 'últimas'],
  ['ultimos', 'últimos'],
  ['unicas', 'únicas'],
  ['variacao', 'variação'],
  ['variaveis', 'variáveis'],
  ['visivel', 'visível'],
  ['visiveis', 'visíveis']
]);

const substituicoesExatas = new Map([
  ['Seu acesso e individual e protegido.', 'Seu acesso é individual e protegido.'],
  ['Dashboard', 'painel clínico'],
  ['Status', 'Situação'],
  ['ID recurso', 'Identificador do recurso'],
  ['Traces sanitizados', 'Rastreamentos sanitizados'],
  // Palavras que também existem sem acento só entram com o contexto que tira a dúvida.
  ['Data invalida', 'Data inválida'],
  ['Referencia: ', 'Referência: '],
  ['Referencia comercial', 'Referência comercial'],
  ['mesma referencia', 'mesma referência'],
  ['Você esta ', 'Você está '],
  ['não esta disponível', 'não está disponível'],
  ['já esta ', 'já está '],
  [' esta disponível', ' está disponível']
]);

const propriedadesVisiveis = new Set([
  'aria-label', 'ariaLabel', 'confirmar', 'descricao', 'detalhe', 'grupo', 'label', 'mensagem',
  'placeholder', 'rotulo', 'rotuloConfirmar', 'rotuloCancelar', 'subtitulo', 'texto', 'title', 'titulo'
]);

const funcoesVisiveis = new Set([
  'setErro', 'setSucesso', 'setAviso', 'setMensagem', 'classificarFalhaInterface',
  'executar', 'executarAcao', 'getByText', 'getByLabel', 'getByPlaceholder', 'toContainText', 'toHaveText'
]);

function nomeNo(no) {
  if (ts.isIdentifier(no) || ts.isStringLiteral(no)) return no.text;
  if (ts.isPropertyAccessExpression(no)) return no.name.text;
  return '';
}

function ehArgumentoVisivel(no, chamada) {
  const nome = nomeNo(chamada.expression);
  const indice = chamada.arguments.indexOf(no);
  if (nome === 'executar') return indice === 1 || indice === 3;
  if (nome === 'executarAcao') return indice === 1;
  if (/^set(Erro|Sucesso|Aviso|Mensagem)/.test(nome)) return indice === 0;
  return funcoesVisiveis.has(nome) && indice === 0;
}

function ehExpressaoTransparente(no) {
  if (ts.isConditionalExpression(no) || ts.isParenthesizedExpression(no)) return true;
  if (!ts.isBinaryExpression(no)) return false;
  return [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.PlusToken]
    .includes(no.operatorToken.kind);
}

function estaEmExpressaoJsx(no) {
  let atual = no.parent;
  while (atual && ehExpressaoTransparente(atual)) atual = atual.parent;
  return Boolean(atual && ts.isJsxExpression(atual) && (ts.isJsxElement(atual.parent) || ts.isJsxFragment(atual.parent)));
}

function estaEmArgumentoVisivel(no) {
  let atual = no;
  while (atual.parent && ehExpressaoTransparente(atual.parent)) atual = atual.parent;
  return Boolean(atual.parent && ts.isCallExpression(atual.parent) && ehArgumentoVisivel(atual, atual.parent));
}

function estaEmAtributoJsxVisivel(no) {
  let atual = no;
  while (atual.parent && ehExpressaoTransparente(atual.parent)) atual = atual.parent;
  const expressao = atual.parent;
  const atributo = expressao?.parent;
  return Boolean(expressao && ts.isJsxExpression(expressao)
    && atributo && ts.isJsxAttribute(atributo)
    && propriedadesVisiveis.has(nomeNo(atributo.name)));
}

function ehNomeAcessivelPlaywright(no) {
  const propriedade = no.parent;
  if (!ts.isPropertyAssignment(propriedade) || nomeNo(propriedade.name) !== 'name') return false;
  const objeto = propriedade.parent;
  const chamada = objeto.parent;
  return ts.isObjectLiteralExpression(objeto)
    && ts.isCallExpression(chamada)
    && nomeNo(chamada.expression) === 'getByRole'
    && chamada.arguments[1] === objeto;
}

/** Comparar com a mensagem do servidor, ou usá-la como chave, exige o texto exato dele, com ou sem acento. */
function ehComparacao(no) {
  const pai = no.parent;
  if (ts.isPropertyAssignment(pai) && pai.name === no) return true;
  if (ts.isCallExpression(pai) && ['get', 'set', 'has'].includes(nomeNo(pai.expression)) && pai.arguments[0] === no) return true;
  if (ts.isBinaryExpression(pai)) {
    return [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(pai.operatorToken.kind);
  }
  if (ts.isCaseClause(pai)) return true;
  return ts.isCallExpression(pai) && ['includes', 'startsWith', 'endsWith', 'indexOf'].includes(nomeNo(pai.expression));
}

/** Uma frase, em qualquer lugar do código: mapas de rótulos, avisos lançados e pedaços de texto com variáveis. */
function ehFrase(no) {
  if (!/\S\s+\S|^\s\S|\S\s$/.test(no.text)) return false;
  const pai = no.parent;
  if (ts.isImportDeclaration(pai) || ts.isExternalModuleReference(pai) || ts.isLiteralTypeNode(pai)) return false;
  return !ehComparacao(no);
}

/** Rótulo de uma palavra só em mapa de rótulos, como `media: 'Media'`. A maiúscula inicial separa rótulo de código, e `nome` costuma ser chave. */
function ehRotuloDeMapa(no) {
  return ts.isPropertyAssignment(no.parent) && no.parent.initializer === no && nomeNo(no.parent.name) !== 'nome' && /^\p{Lu}\p{Ll}+$/u.test(no.text);
}

function ehPedacoDeModelo(no) {
  return ts.isTemplateHead(no) || ts.isTemplateMiddle(no) || ts.isTemplateTail(no);
}

function ehTextoVisivel(no, frases) {
  const pai = no.parent;
  if (ts.isJsxText(no)) return true;
  if (ehPedacoDeModelo(no)) return frases && ehFrase(no);
  if (!ts.isStringLiteralLike(no)) return false;
  if (ts.isJsxAttribute(pai)) {
    // `navLabel` e outros atributos dos nossos componentes também chegam à tela.
    return propriedadesVisiveis.has(nomeNo(pai.name)) || (frases && nomeNo(pai.name) !== 'className' && ehFrase(no));
  }
  if (estaEmExpressaoJsx(no)) return true;
  if (estaEmAtributoJsxVisivel(no)) return true;
  if (ehNomeAcessivelPlaywright(no)) return true;
  if (ts.isPropertyAssignment(pai) && propriedadesVisiveis.has(nomeNo(pai.name))) return true;
  if (estaEmArgumentoVisivel(no)) return true;
  return frases && (ehFrase(no) || ehRotuloDeMapa(no));
}

const FINAIS = new Map([['cao', 'ção'], ['coes', 'ções'], ['sao', 'são'], ['soes', 'sões']]);
const FINAL_SEM_ACENTO = /(?<![\p{L}\p{M}\d\-_/.:#@{$])([\p{L}\p{M}]{2,})(cao|coes|sao|soes)(?![\p{L}\p{M}\d\-_/=}(]|\.[\p{L}])/giu;

function preservarCaixa(original, corrigido) {
  if (original === original.toUpperCase()) return corrigido.toUpperCase();
  if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(original)) return corrigido[0].toUpperCase() + corrigido.slice(1);
  return corrigido;
}

export function corrigirTextoInterface(texto) {
  let resultado = texto;
  for (const [origem, destino] of substituicoesExatas) resultado = resultado.replaceAll(origem, destino);
  for (const [origem, destino] of termosInterface) {
    // Hífen, sublinhado, barra e ponto colados indicam identificador, classe ou caminho, e não texto.
    const palavraIsolada = new RegExp(`(?<![\\p{L}\\p{M}\\d\\-_/.:#@{$])${origem}(?![\\p{L}\\p{M}\\d\\-_/=}]|\\.[\\p{L}])`, 'giu');
    resultado = resultado.replace(palavraIsolada, (termo) => preservarCaixa(termo, destino));
  }
  // Nenhuma palavra do português termina em "cao", "coes", "sao" ou "soes" sem acento: a lista acima não precisa prever todas.
  resultado = resultado.replace(FINAL_SEM_ACENTO, (palavra, inicio, final) =>
    inicio + preservarCaixa(final, FINAIS.get(final.toLowerCase())));
  return resultado;
}

/** `frases: false` olha só os lugares que sempre aparecem na tela. É o caso dos testes, que citam o servidor e têm títulos usados como filtro. */
export function extrairTextosInterface(codigo, arquivo = 'interface.tsx', { frases = true } = {}) {
  const fonte = ts.createSourceFile(arquivo, codigo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const textos = [];
  function visitar(no) {
    if (ehTextoVisivel(no, frases)) {
      const inicio = ts.isJsxText(no) ? no.getStart(fonte) : no.getStart(fonte) + 1;
      const fim = ts.isJsxText(no) ? no.getEnd() : no.getEnd() - 1;
      textos.push({ inicio, fim, texto: codigo.slice(inicio, fim), linha: fonte.getLineAndCharacterOfPosition(inicio).line + 1 });
    }
    ts.forEachChild(no, visitar);
  }
  visitar(fonte);
  return textos;
}

export function auditarCodigoInterface(codigo, arquivo, opcoes) {
  return extrairTextosInterface(codigo, arquivo, opcoes).flatMap((item) => {
    const corrigido = corrigirTextoInterface(item.texto);
    return corrigido === item.texto ? [] : [{ ...item, corrigido }];
  });
}

export function corrigirCodigoInterface(codigo, arquivo, opcoes) {
  const alteracoes = auditarCodigoInterface(codigo, arquivo, opcoes).sort((a, b) => b.inicio - a.inicio);
  return alteracoes.reduce(
    (resultado, item) => resultado.slice(0, item.inicio) + item.corrigido + resultado.slice(item.fim),
    codigo
  );
}
