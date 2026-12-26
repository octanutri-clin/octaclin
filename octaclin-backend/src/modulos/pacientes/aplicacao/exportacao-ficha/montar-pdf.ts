import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setImmediate as darVez } from 'node:timers/promises';
import PDFDocument from 'pdfkit';
import { abrirWoff } from './abrir-woff';
import { chaveDe, FichaColetada, Registro } from './coletar-ficha';
import { colunasDe, SECOES, TabelaExportada } from './catalogo';

/** IBM Plex Sans, a mesma do site. As fontes padrão do PDF não têm "≥", "→" nem "β". */
const abrir = (arquivo: string) => abrirWoff(readFileSync(join(__dirname, 'fontes', arquivo)));
let fontes: { texto: Buffer; forte: Buffer } | undefined;

/** As chaves gravadas não têm acento; o rótulo do PDF tem. */
const ACENTOS: Record<string, string> = {
  observacoes: 'observações', observacao: 'observação', avaliacao: 'avaliação', formula: 'fórmula', laboratorio: 'laboratório',
  conteudo: 'conteúdo', identificacao: 'identificação', operacao: 'operação', titulo: 'título', orientacoes: 'orientações',
  descricao: 'descrição', situacao: 'situação', explicacao: 'explicação', circunferencia: 'circunferência', circunferencias: 'circunferências',
  numero: 'número', codigo: 'código', endereco: 'endereço', profissao: 'profissão', genero: 'gênero', responsavel: 'responsável',
  cabecalho: 'cabeçalho', sessoes: 'sessões', revogacao: 'revogação', confirmacao: 'confirmação', evidencia: 'evidência', criacao: 'criação',
  referencia: 'referência', referencias: 'referências', inicio: 'início', tecnico: 'técnico', clinica: 'clínica', clinico: 'clínico',
  classificacao: 'classificação', nao: 'não', concluida: 'concluída', biceps: 'bíceps', triceps: 'tríceps', torax: 'tórax', abdomen: 'abdômen',
  gluteo: 'glúteo', liquido: 'líquido', calorico: 'calórico', proteinas: 'proteínas', proteina: 'proteína', lipidios: 'lipídios', sodio: 'sódio',
  calcio: 'cálcio', refeicao: 'refeição', refeicoes: 'refeições', substituicoes: 'substituições', valida: 'válida', critica: 'crítica',
  historico: 'histórico', id: 'código', retencao: 'retenção', versao: 'versão', versoes: 'versões', agua: 'água', evolucao: 'evolução',
  pais: 'país', cartao: 'cartão', credito: 'crédito', debito: 'débito', sessao: 'sessão', eletronico: 'eletrônico', imc: 'IMC', cpf: 'CPF',
  cnpj: 'CNPJ', cep: 'CEP', rg: 'RG', uf: 'UF', email: 'e-mail', nutricao: 'nutrição', medico: 'médico', alimentacao: 'alimentação',
  familia: 'família', gestacao: 'gestação', concluido: 'concluído', publica: 'pública', publico: 'público', maxima: 'máxima', minima: 'mínima',
  media: 'média', indice: 'índice', relacao: 'relação', diastolica: 'diastólica', sistolica: 'sistólica', pressao: 'pressão', metodo: 'método',
  cronica: 'crônica'
};

/** `circunferenciaCintura` e `status_pagamento` viram texto de gente. */
export function rotular(chave: string): string {
  const palavras = chave.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[_\s-]+/).filter((p) => p && p !== 'centavos').map((p) => (Object.hasOwn(ACENTOS, p) ? ACENTOS[p] : p));
  const unidade = palavras.length > 1 && /^(kg|g|mg|cm|mm|ml|kcal|anos|minutos)$/.test(palavras[palavras.length - 1]) ? palavras.pop() : undefined;
  const texto = palavras.join(' ') + (unidade ? ` (${unidade})` : '');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
const CODIGO = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/;

export function formatar(chave: string, valor: unknown, timezone: string): string {
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (typeof valor === 'number' && /centavos$/i.test(chave)) return (valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  if (typeof valor === 'number') return valor.toLocaleString('pt-BR', { maximumFractionDigits: 6, useGrouping: false });
  const texto = String(valor);
  // `numeric` chega como "100.000", que em português se lê "cem mil".
  if (/^(quantidade|score_final)$/.test(chave) && /^-?\d+(\.\d+)?$/.test(texto)) return formatar(chave, Number(texto), timezone);
  const instante = valor instanceof Date ? valor : INSTANTE.test(texto) ? new Date(texto) : null;
  if (instante && !Number.isNaN(instante.getTime())) return instante.toLocaleString('pt-BR', { timeZone: timezone, dateStyle: 'short', timeStyle: 'short' });
  const data = DATA.exec(texto);
  if (data) return `${data[3]}/${data[2]}/${data[1]}`;
  return CODIGO.test(texto) ? rotular(texto) : Object.hasOwn(ACENTOS, texto) ? ACENTOS[texto] : texto;
}

const vazio = (v: unknown): boolean => v === null || v === undefined || v === ''
  || (Array.isArray(v) ? v.length === 0 : typeof v === 'object' && !(v instanceof Date) && Object.values(v as object).every(vazio));
/** Id interno não diz nada a quem lê; ele fica no arquivo de dados. Código de catálogo (como o de um alérgeno) aparece. */
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const interno = (v: unknown): boolean => typeof v === 'string' && UUID.test(v);

export async function montarPdf(ficha: FichaColetada, opcoes: { geradoEm: Date; timezone: string; nomePaciente: string; sinal?: AbortSignal }): Promise<Buffer> {
  const { timezone } = opcoes;
  fontes ??= { texto: abrir('IBMPlexSans-Regular.woff'), forte: abrir('IBMPlexSans-SemiBold.woff') };
  const doc = new PDFDocument({
    size: 'A4', margins: { top: 50, bottom: 60, left: 50, right: 50 }, bufferPages: true, font: fontes.texto as unknown as string, lang: 'pt-BR',
    info: { Title: 'Ficha do paciente', Author: ficha.clinica, CreationDate: opcoes.geradoEm }
  });
  doc.registerFont('texto', fontes.texto).registerFont('forte', fontes.forte);
  const partes: Buffer[] = [];
  const pronto = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (parte: Buffer) => partes.push(parte)).on('end', () => resolve(Buffer.concat(partes))).on('error', reject);
  });

  // Símbolo sem desenho na fonte vira "[?]": melhor visível do que trocado por outro. O original está no arquivo de dados.
  const fonte = (doc as unknown as { _font: { font: { hasGlyphForCodePoint(ponto: number): boolean } } })._font.font;
  let trocados = false;
  const seguro = (texto: string) => Array.from(texto.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/[\uFE0E\uFE0F\u200D]/g, '')).map((c) => {
    const ponto = c.codePointAt(0) as number;
    if (c === '\n') return c;
    if (ponto >= 32 && fonte.hasGlyphForCodePoint(ponto)) return c;
    trocados = true;
    return '[?]';
  }).join('');

  const margem = (nivel: number) => 50 + nivel * 14;
  const largura = (nivel: number) => doc.page.width - 50 - margem(nivel);
  /** Título nunca fica sozinho no pé da página. */
  const reservar = (altura: number) => { if (doc.y + altura > doc.page.height - 60) doc.addPage(); };
  const titulo = (texto: string, tamanho: number, nivel = 0, respiro = 0.4) => {
    reservar(tamanho * 3);
    doc.moveDown(respiro).font('forte').fontSize(tamanho).fillColor('#1F2937').text(seguro(texto), margem(nivel), doc.y, { width: largura(nivel) });
  };
  const campo = (rotulo: string, valor: string, nivel: number) => {
    reservar(14);
    doc.font('forte').fontSize(9.5).fillColor('#374151').text(`${seguro(rotulo)}: `, margem(nivel), doc.y, { width: largura(nivel), continued: true })
      .font('texto').fillColor('#111827').text(seguro(valor));
  };

  const escrever = (chave: string, valor: unknown, nivel: number): void => {
    if (Array.isArray(valor)) valor = valor.filter((v) => !interno(v));
    if (vazio(valor) || interno(valor)) return;
    const recuo = Math.min(nivel, 8);
    if (Array.isArray(valor)) {
      if (valor.every((v) => typeof v !== 'object' || v === null)) return campo(rotular(chave), valor.map((v) => formatar(chave, v, timezone)).join(', '), recuo);
      titulo(rotular(chave), 10, recuo, 0.2);
      valor.forEach((item, i) => {
        if (i) doc.moveDown(0.3);
        if (item && typeof item === 'object') objeto(item as Registro, recuo + 1); else campo(`${i + 1}`, formatar(chave, item, timezone), recuo + 1);
      });
      return;
    }
    if (typeof valor === 'object' && !(valor instanceof Date)) { titulo(rotular(chave), 10, recuo, 0.2); return objeto(valor as Registro, recuo + 1); }
    campo(rotular(chave), formatar(chave, valor, timezone), recuo);
  };
  const objeto = (registro: Registro, nivel: number) => { for (const [k, v] of Object.entries(registro)) escrever(k, v, nivel); };

  const registros = async (secao: TabelaExportada, linhas: Registro[], nivel: number): Promise<void> => {
    for (const [i, linha] of linhas.entries()) {
      // Ficha longa leva segundos de cálculo: entre um registro e outro, o servidor atende os demais pedidos.
      await darVez();
      opcoes.sinal?.throwIfAborted();
      if (i) doc.moveDown(0.7);
      for (const chave of new Set(colunasDe(secao.pdf).map(chaveDe))) {
        const coluna = colunasDe(secao.pdf).find((c) => chaveDe(c) === chave && /_centavos$/.test(c)) ?? chave;
        escrever(coluna, linha[chave], nivel);
      }
      for (const [chave, filha] of Object.entries(secao.filhas ?? {})) {
        const lista = linha[chave] as Registro[] | undefined;
        if (!lista?.length || !filha.pdf) continue;
        titulo(filha.titulo, 10, nivel, 0.2);
        await registros(filha, lista, nivel + 1);
      }
    }
  };

  titulo('Ficha do paciente', 18, 0, 0);
  campo('Paciente', opcoes.nomePaciente, 0);
  campo('Clínica', ficha.clinica, 0);
  campo('Gerado em', formatar('', opcoes.geradoEm, timezone), 0);
  campo('Horários', `fuso ${timezone}`, 0);

  for (const [chave, secao] of Object.entries(SECOES)) {
    if (!secao.pdf || !ficha.secoes[chave]?.length) continue;
    titulo(secao.titulo, 14, 0, 1.2);
    doc.moveDown(0.3);
    await registros(secao, ficha.secoes[chave], 0);
  }
  if (ficha.pendencias.length) {
    titulo('O que não pôde ser incluído', 14, 0, 1.2);
    for (const p of new Set(ficha.pendencias)) campo('Aviso', p, 0);
  }
  if (trocados) campo('Aviso', 'símbolos sem desenho nesta fonte aparecem como [?]. O texto original está em dados.json.', 0);

  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i += 1) {
    doc.switchToPage(i);
    // Sem isto, escrever abaixo da margem abriria outra página.
    doc.page.margins.bottom = 0;
    doc.font('texto').fontSize(8).fillColor('#6B7280').text(`Página ${i + 1} de ${count}`, 50, doc.page.height - 40, { width: doc.page.width - 100, align: 'right', lineBreak: false });
  }
  doc.end();
  return pronto;
}
