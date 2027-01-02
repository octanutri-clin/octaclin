/** Formulário do plano: modelo, conversões entre versão, modelo e documento de edição, e textos. Sem tela. */
import type {
  FormulaEnergeticaApi,
  ItemPlanoAlimentarEntrada,
  MetodoMacrosManualApi,
  NutrientesPor100gApi,
  RefeicaoPlanoAlimentarEntrada,
  SubstituicaoPlanoAlimentarEntrada,
  VersaoPlanoAlimentarApi
} from '@/lib/plano-alimentar-api';
import type { MedidaCaseiraAplicadaApi, MedidaCaseiraReferenciaApi } from '@/lib/medidas-caseiras-plano';
import { calcularSubtotalRefeicao } from '@/lib/nutricao-plano';
import type { EstadoSalvamentoPlano } from '@/lib/coordenador-edicao-plano';
import {
  campoNumeroEdicao as valorNumericoEdicao,
  interpretarNumeroEdicao,
  micronutrientesNumericosEdicao,
  nutrientesNumericosEdicao,
  serializarAlimentoPersonalizadoEdicao,
  validarMicronutrientesEdicao,
  type DocumentoEdicaoPlano,
  type MicronutrientesEdicao,
  type NutrientesEdicao
} from '@/lib/edicao-plano';
import type { IntencaoEquivalenciaEdicao } from '@/lib/equivalencias-plano-api';
import type { IntencaoGrupoSubstituicoesEdicao } from '@/lib/grupos-substituicoes-tipos';
import { novasPreferenciasApresentacaoPlano, type PreferenciasApresentacaoPlanoApi } from '@/lib/preferencias-apresentacao-plano';

export const nutrientesVazios: NutrientesPor100gApi = {
  energiaKcal: 0,
  proteinasG: 0,
  carboidratosG: 0,
  gordurasG: 0
};

export const LIMITE_PLANOS_LISTA = 25;

export type NumeroFormulario = number | string;

export interface OrigemComposicaoPersonalizadaFormulario {
  baseOrigem?: { tipo: 'por100g' | 'porcao'; pesoGramas: number };
  composicaoOrigem?: { nutrientes: Partial<NutrientesPor100gApi>; micronutrientes: Record<string, number> };
  baseGramas?: number;
  nutrientes?: Partial<NutrientesPor100gApi>;
  micronutrientes?: Record<string, number>;
  normalizacaoVersao?: string;
  referencia?: string;
}

export interface AlimentoFormulario extends Omit<SubstituicaoPlanoAlimentarEntrada, 'nutrientesPor100g' | 'micronutrientesPor100g' | 'quantidade' | 'porcaoGramas'> {
  quantidade: NumeroFormulario;
  porcaoGramas: NumeroFormulario;
  chaveCliente: string;
  descricao: string;
  nutrientesPor100g: NutrientesEdicao;
  micronutrientesPor100g?: MicronutrientesEdicao;
  fonteRotulo?: string;
  medidaCaseira?: MedidaCaseiraAplicadaApi | null;
  referenciaMedidaCaseira?: MedidaCaseiraReferenciaApi;
  alimentoPersonalizado?: DocumentoEdicaoPlano['refeicoes'][number]['itens'][number]['alimentoPersonalizado'];
  origemComposicaoPersonalizada?: OrigemComposicaoPersonalizadaFormulario;
  origemGrupo?: IntencaoGrupoSubstituicoesEdicao | null;
}

export interface AlternativaFormulario extends AlimentoFormulario {
  liberadaParaPaciente: boolean;
  preferida: boolean;
  origemGrupo?: IntencaoGrupoSubstituicoesEdicao | null;
  equivalencia?: IntencaoEquivalenciaEdicao;
  provenienciaEquivalencia?: true;
  origemCopiaEquivalencia?: NonNullable<import('@/lib/copia-refeicoes-plano').AlternativaFormularioCopia['origemCopiaEquivalencia']>;
}

export interface ItemFormulario extends AlimentoFormulario {
  substituicoes: AlternativaFormulario[];
  substituicoesVisiveisInicialmente?: NumeroFormulario;
}

export interface RefeicaoFormulario extends Omit<RefeicaoPlanoAlimentarEntrada, 'itens'> {
  chaveCliente: string;
  itens: ItemFormulario[];
}

export interface FormularioPlano {
  avaliacaoAntropometricaId: string;
  formula: FormulaEnergeticaApi | '';
  fatorAtividade: NumeroFormulario;
  ajusteEnergeticoKcal: NumeroFormulario;
  carboidratosBasisPoints: NumeroFormulario;
  proteinasBasisPoints: NumeroFormulario;
  gordurasBasisPoints: NumeroFormulario;
  percentuaisMacrosEdicao?: DocumentoEdicaoPlano['percentuaisMacrosEdicao'];
  possuiCondicaoEspecial: boolean;
  aplicabilidadeFormulaConfirmada: boolean;
  justificativaCondicaoEspecial: string;
  metodoMacrosManual: MetodoMacrosManualApi | '';
  metaEnergeticaManualKcal: NumeroFormulario;
  carboidratosGPorKg: NumeroFormulario;
  proteinasGPorKg: NumeroFormulario;
  gordurasGPorKg: NumeroFormulario;
  justificativaDivergenciaClinica: string;
  objetivos: string;
  observacoes: string;
  preferenciasApresentacao: PreferenciasApresentacaoPlanoApi;
  refeicoes: RefeicaoFormulario[];
}

export function novaChaveCliente(prefixo: string) {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid ? `${prefixo}-${uuid}` : `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function novoAlimento(): AlimentoFormulario {
  return {
    chaveCliente: novaChaveCliente('alimento'),
    descricao: '',
    quantidade: 1,
    unidade: 'porcao',
    porcaoGramas: 100,
    nutrientesPor100g: { ...nutrientesVazios },
    micronutrientesPor100g: {}
  };
}

// Alternativa nova nasce fechada: liberar ao paciente e decisao explicita, e
// nao um efeito colateral de adicionar uma linha.
export function novaAlternativa(): AlternativaFormulario {
  return { ...novoAlimento(), liberadaParaPaciente: false, preferida: false };
}

export function novoItem(): ItemFormulario {
  return { ...novoAlimento(), substituicoes: [] };
}

export function novaRefeicao(): RefeicaoFormulario {
  return {
    chaveCliente: novaChaveCliente('refeicao'),
    nome: '',
    horarioLocal: '',
    orientacoes: '',
    itens: [novoItem()]
  };
}

export function formularioInicial(avaliacaoId = ''): FormularioPlano {
  return {
    avaliacaoAntropometricaId: avaliacaoId,
    formula: 'mifflin_st_jeor_1990',
    fatorAtividade: 1.4,
    ajusteEnergeticoKcal: 0,
    carboidratosBasisPoints: 5000,
    proteinasBasisPoints: 2000,
    gordurasBasisPoints: 3000,
    possuiCondicaoEspecial: false,
    aplicabilidadeFormulaConfirmada: false,
    justificativaCondicaoEspecial: '',
    metodoMacrosManual: 'percentual',
    metaEnergeticaManualKcal: 2000,
    carboidratosGPorKg: 3,
    proteinasGPorKg: 1.2,
    gordurasGPorKg: 1,
    justificativaDivergenciaClinica: '',
    objetivos: '',
    observacoes: '',
    preferenciasApresentacao: novasPreferenciasApresentacaoPlano(),
    refeicoes: [novaRefeicao()]
  };
}

export function alimentoDaVersao(
  alimento: VersaoPlanoAlimentarApi['refeicoes'][number]['itens'][number]
): ItemFormulario;

export function alimentoDaVersao(
  alimento: VersaoPlanoAlimentarApi['refeicoes'][number]['itens'][number]['substituicoes'][number]
): AlimentoFormulario;

export function alimentoDaVersao(
  alimento:
    | VersaoPlanoAlimentarApi['refeicoes'][number]['itens'][number]
    | VersaoPlanoAlimentarApi['refeicoes'][number]['itens'][number]['substituicoes'][number]
): AlimentoFormulario | ItemFormulario {
  const base: AlimentoFormulario = {
    chaveCliente: alimento.id,
    alimentoComposicaoId: alimento.alimentoComposicaoId,
    descricao: alimento.descricao,
    quantidade: alimento.quantidade,
    unidade: alimento.unidade,
    porcaoGramas: interpretarNumeroEdicao(alimento.porcaoGramas) ?? 0,
    nutrientesPor100g: { ...alimento.composicaoSnapshot.nutrientesPor100g },
    micronutrientesPor100g: alimento.alimentoComposicaoId ? undefined : Object.fromEntries(Object.entries(alimento.composicaoSnapshot.micronutrientes?.nutrientes ?? {}).flatMap(([codigo, valor]) => valor.estado === 'conhecido' && valor.por100g !== undefined ? [[codigo, valor.por100g]] : [])),
    fonteRotulo: alimento.composicaoSnapshot.origem === 'custom' ? 'Alimento personalizado' : alimento.composicaoSnapshot.fonte
      ? `${alimento.composicaoSnapshot.fonte.nome} - ${alimento.composicaoSnapshot.fonte.versao}`
      : undefined,
    origemComposicaoPersonalizada: alimento.composicaoSnapshot.composicaoInformada
  };
  if ('substituicoes' in alimento) {
    return {
      ...base,
      substituicoes: alimento.substituicoes.map((substituicao) => ({
        ...alimentoDaVersao(substituicao),
        liberadaParaPaciente: substituicao.liberadaParaPaciente === true,
        preferida: substituicao.preferida === true,
        ...(substituicao.equivalenciaAplicada ? { provenienciaEquivalencia: true as const } : {})
      })),
      substituicoesVisiveisInicialmente: alimento.substituicoesVisiveisInicialmente
    };
  }
  return base;
}

export function formularioDaVersao(versao: VersaoPlanoAlimentarApi, avaliacaoPadrao = '', origemCopia?: { pacienteId: string; planoId: string }): FormularioPlano {
  const calculo = versao.calculo;
  return {
    avaliacaoAntropometricaId: versao.avaliacaoAntropometricaId ?? avaliacaoPadrao,
    formula: versao.formulaCodigo ?? 'mifflin_st_jeor_1990',
    fatorAtividade: calculo?.fatorAtividade ?? 1.4,
    ajusteEnergeticoKcal: calculo?.ajusteEnergeticoKcal ?? 0,
    // Ausente quando o plano foi feito em g/kg: volta para o padrao percentual.
    carboidratosBasisPoints: calculo?.distribuicaoMacros?.carboidratosBasisPoints ?? 5000,
    proteinasBasisPoints: calculo?.distribuicaoMacros?.proteinasBasisPoints ?? 2000,
    gordurasBasisPoints: calculo?.distribuicaoMacros?.gordurasBasisPoints ?? 3000,
    possuiCondicaoEspecial: calculo?.possuiCondicaoEspecial ?? false,
    aplicabilidadeFormulaConfirmada: calculo?.aplicabilidadeFormulaConfirmada ?? false,
    justificativaCondicaoEspecial: calculo?.justificativaCondicaoEspecial ?? '',
    metodoMacrosManual: calculo?.metodoMacrosManual ?? 'percentual',
    metaEnergeticaManualKcal:
      calculo?.origemMeta === 'manual' ? (calculo.metaEnergeticaKcal ?? 2000) : 2000,
    carboidratosGPorKg: calculo?.macrosGramasPorKg?.carboidratosGPorKg ?? 3,
    proteinasGPorKg: calculo?.macrosGramasPorKg?.proteinasGPorKg ?? 1.2,
    gordurasGPorKg: calculo?.macrosGramasPorKg?.gordurasGPorKg ?? 1,
    justificativaDivergenciaClinica: calculo?.justificativaDivergenciaClinica ?? '',
    objetivos: versao.objetivos ?? '',
    observacoes: versao.observacoes ?? '',
    preferenciasApresentacao: versao.preferenciasApresentacao ?? novasPreferenciasApresentacaoPlano(),
    refeicoes: versao.refeicoes.length
      ? versao.refeicoes.map((refeicao) => ({
          chaveCliente: refeicao.id,
          nome: refeicao.nome,
          horarioLocal: refeicao.horarioLocal?.slice(0, 5) ?? '',
          orientacoes: refeicao.orientacoes ?? '',
          itens: refeicao.itens.map((item) => {
            const mapeado = alimentoDaVersao(item) as ItemFormulario;
            if (!origemCopia) return mapeado;
            return {
              ...mapeado,
              substituicoes: mapeado.substituicoes.map((alternativa, indice) => {
                const fonte = item.substituicoes[indice];
                if (!fonte?.equivalenciaAplicada || !fonte.referenciaEquivalencia) return alternativa;
                return {
                  ...alternativa,
                  origemCopiaEquivalencia: {
                    pacienteOrigemId: origemCopia.pacienteId,
                    planoOrigemId: origemCopia.planoId,
                    versaoIdOrigem: versao.id,
                    numeroVersaoOrigem: versao.numero,
                    ...(versao.status === 'rascunho' ? { rascunhoRevisaoOrigemEsperada: versao.rascunhoRevisao ?? 0 } : {}),
                    itemChaveOrigem: fonte.referenciaEquivalencia.itemChave,
                    alternativaChaveOrigem: fonte.referenciaEquivalencia.alternativaChave
                  }
                };
              })
            };
          })
        }))
      : [novaRefeicao()]
  };
}

export function nutrientesCompletos(valores: NutrientesEdicao): NutrientesPor100gApi | undefined {
  const nutrientes = nutrientesNumericosEdicao(valores);
  const essenciais = ['energiaKcal', 'proteinasG', 'carboidratosG', 'gordurasG'] as const;
  if (essenciais.some((campo) => typeof nutrientes[campo] !== 'number' || !Number.isFinite(nutrientes[campo]) || nutrientes[campo]! < 0)) {
    return undefined;
  }
  return nutrientes as NutrientesPor100gApi;
}

// Modelo guarda o item completo, e nao a entrada minima de `entradaAlimento`:
// para item de catalogo aquela omite descricao e nutrientes, e o modelo
// aplicado apareceria com a linha sem rotulo ate ser salvo.
export function alimentoParaModelo(alimento: AlimentoFormulario): SubstituicaoPlanoAlimentarEntrada {
  return {
    alimentoComposicaoId: alimento.alimentoComposicaoId,
    descricao: alimento.descricao.trim(),
    quantidade: interpretarNumeroEdicao(alimento.quantidade) ?? 0,
    unidade: alimento.unidade.trim(),
    porcaoGramas: interpretarNumeroEdicao(alimento.porcaoGramas) ?? 0,
    ...(nutrientesCompletos(alimento.nutrientesPor100g)
      ? { nutrientesPor100g: nutrientesCompletos(alimento.nutrientesPor100g) }
      : {}),
    ...(!alimento.alimentoComposicaoId && Object.keys(micronutrientesNumericosEdicao(alimento.micronutrientesPor100g)).length
      ? { micronutrientesPor100g: micronutrientesNumericosEdicao(alimento.micronutrientesPor100g) }
      : {})
  };
}

export function validarMicronutrientesFormulario(formulario: FormularioPlano, chaveRefeicao?: string) {
  const refeicoes = chaveRefeicao
    ? formulario.refeicoes.filter(refeicao => refeicao.chaveCliente === chaveRefeicao)
    : formulario.refeicoes;
  for (const refeicao of refeicoes) for (const item of refeicao.itens) {
    if (!item.alimentoComposicaoId) validarMicronutrientesEdicao(item.micronutrientesPor100g);
    for (const alternativa of item.substituicoes) if (!alternativa.alimentoComposicaoId) validarMicronutrientesEdicao(alternativa.micronutrientesPor100g);
  }
}

export function refeicoesParaModelo(formulario: FormularioPlano): RefeicaoPlanoAlimentarEntrada[] {
  validarMicronutrientesFormulario(formulario);
  if (formulario.refeicoes.some((refeicao) => refeicao.itens.some((item) => item.substituicoes.some((alternativa) =>
    alternativa.provenienciaEquivalencia === true || alternativa.equivalencia !== undefined
  )))) {
    throw new Error('Este plano contém equivalências FOOD05. Salvar ou copiar como modelo ficará disponível quando o modelo preservar a proveniência do cálculo.');
  }
  return formulario.refeicoes.map((refeicao) => ({
    nome: refeicao.nome.trim(),
    horarioLocal: refeicao.horarioLocal || undefined,
    orientacoes: refeicao.orientacoes?.trim() || undefined,
    itens: refeicao.itens.map((item) => ({
      ...alimentoParaModelo(item),
      substituicoes: item.substituicoes.map((substituicao) => ({
        ...alimentoParaModelo(substituicao),
        liberadaParaPaciente: substituicao.liberadaParaPaciente,
        preferida: substituicao.preferida
      })),
      substituicoesVisiveisInicialmente: interpretarNumeroEdicao(item.substituicoesVisiveisInicialmente)
    }))
  }));
}

export function alimentoDoModelo(entrada: SubstituicaoPlanoAlimentarEntrada): AlimentoFormulario {
  return {
    chaveCliente: novaChaveCliente('alimento'),
    alimentoComposicaoId: entrada.alimentoComposicaoId,
    descricao: entrada.descricao ?? '',
    quantidade: entrada.quantidade,
    unidade: entrada.unidade,
    porcaoGramas: entrada.porcaoGramas,
    nutrientesPor100g: { ...(entrada.nutrientesPor100g ?? {}) },
    micronutrientesPor100g: entrada.alimentoComposicaoId ? undefined : { ...(entrada.micronutrientesPor100g ?? {}) },
    fonteRotulo: entrada.alimentoComposicaoId ? 'Catálogo nutricional' : undefined
  };
}

export function refeicoesDoModelo(refeicoes: RefeicaoPlanoAlimentarEntrada[]): RefeicaoFormulario[] {
  return refeicoes.map((refeicao) => ({
    chaveCliente: novaChaveCliente('refeicao'),
    nome: refeicao.nome,
    horarioLocal: refeicao.horarioLocal?.slice(0, 5) ?? '',
    orientacoes: refeicao.orientacoes ?? '',
    itens: refeicao.itens.map((item) => ({
      ...alimentoDoModelo(item),
      substituicoes: (item.substituicoes ?? []).map((substituicao) => ({
        ...alimentoDoModelo(substituicao),
        liberadaParaPaciente: substituicao.liberadaParaPaciente === true,
        preferida: substituicao.preferida === true
      })),
      substituicoesVisiveisInicialmente: interpretarNumeroEdicao(item.substituicoesVisiveisInicialmente)
    }))
  }));
}

export function itensDaBiblioteca(itens: ItemPlanoAlimentarEntrada[]): ItemFormulario[] {
  return itens.map((item) => ({
    ...alimentoDoModelo(item),
    substituicoes: (item.substituicoes ?? []).map((substituicao) => ({
      ...alimentoDoModelo(substituicao),
      liberadaParaPaciente: substituicao.liberadaParaPaciente === true,
      preferida: substituicao.preferida === true
    })),
    substituicoesVisiveisInicialmente: interpretarNumeroEdicao(item.substituicoesVisiveisInicialmente)
  }));
}

export function itensParaBiblioteca(itens: ItemFormulario[]): ItemPlanoAlimentarEntrada[] {
  return itens.map((item) => ({
    ...alimentoParaModelo(item),
    substituicoes: item.substituicoes.map((substituicao) => ({
      ...alimentoParaModelo(substituicao),
      liberadaParaPaciente: substituicao.liberadaParaPaciente,
      preferida: substituicao.preferida
    })),
    substituicoesVisiveisInicialmente: item.substituicoes.length
      ? interpretarNumeroEdicao(item.substituicoesVisiveisInicialmente)
      : undefined
  }));
}

export function documentoDoFormulario(formulario: FormularioPlano): DocumentoEdicaoPlano {
  return {
    schemaVersao: 1,
    avaliacaoAntropometricaId: formulario.avaliacaoAntropometricaId || null,
    formula: formulario.formula,
    fatorAtividade: formulario.fatorAtividade,
    ajusteEnergeticoKcal: formulario.ajusteEnergeticoKcal,
    carboidratosBasisPoints: formulario.carboidratosBasisPoints,
    proteinasBasisPoints: formulario.proteinasBasisPoints,
    gordurasBasisPoints: formulario.gordurasBasisPoints,
    percentuaisMacrosEdicao: formulario.percentuaisMacrosEdicao,
    possuiCondicaoEspecial: formulario.possuiCondicaoEspecial,
    aplicabilidadeFormulaConfirmada: formulario.aplicabilidadeFormulaConfirmada,
    justificativaCondicaoEspecial: formulario.justificativaCondicaoEspecial,
    metodoMacrosManual: formulario.metodoMacrosManual,
    metaEnergeticaManualKcal: formulario.metaEnergeticaManualKcal,
    carboidratosGPorKg: formulario.carboidratosGPorKg,
    proteinasGPorKg: formulario.proteinasGPorKg,
    gordurasGPorKg: formulario.gordurasGPorKg,
    justificativaDivergenciaClinica: formulario.justificativaDivergenciaClinica,
    objetivos: formulario.objetivos,
    observacoes: formulario.observacoes,
    preferenciasApresentacao: formulario.preferenciasApresentacao,
    refeicoes: formulario.refeicoes.map((refeicao) => ({
      chaveCliente: refeicao.chaveCliente,
      nome: refeicao.nome,
      horarioLocal: refeicao.horarioLocal,
      orientacoes: refeicao.orientacoes,
      itens: refeicao.itens.map((item) => ({
        chaveCliente: item.chaveCliente,
        alimentoComposicaoId: item.alimentoComposicaoId,
        alimentoPersonalizado: serializarAlimentoPersonalizadoEdicao(item.alimentoPersonalizado),
        descricao: item.descricao,
        quantidade: item.quantidade,
        unidade: item.unidade,
        porcaoGramas: item.porcaoGramas,
        nutrientesPor100g: item.nutrientesPor100g,
        micronutrientesPor100g: item.alimentoComposicaoId ? undefined : item.micronutrientesPor100g,
        fonteRotulo: item.fonteRotulo,
        medidaCaseira: item.medidaCaseira,
        substituicoes: item.substituicoes.map((alternativa) => ({
          chaveCliente: alternativa.chaveCliente,
          alimentoComposicaoId: alternativa.alimentoComposicaoId,
          alimentoPersonalizado: serializarAlimentoPersonalizadoEdicao(alternativa.alimentoPersonalizado),
          descricao: alternativa.descricao,
          quantidade: alternativa.quantidade,
          unidade: alternativa.unidade,
          porcaoGramas: alternativa.porcaoGramas,
          nutrientesPor100g: alternativa.nutrientesPor100g,
          micronutrientesPor100g: alternativa.alimentoComposicaoId ? undefined : alternativa.micronutrientesPor100g,
          fonteRotulo: alternativa.fonteRotulo,
          liberadaParaPaciente: alternativa.liberadaParaPaciente,
          preferida: alternativa.preferida,
          medidaCaseira: alternativa.medidaCaseira,
          origemGrupo: alternativa.origemGrupo,
          equivalencia: alternativa.equivalencia
        })),
        substituicoesVisiveisInicialmente: item.substituicoesVisiveisInicialmente
      }))
    }))
  };
}

export function formularioDoDocumento(documento: DocumentoEdicaoPlano, versao: VersaoPlanoAlimentarApi, avaliacaoPadrao = ''): FormularioPlano {
  const base = formularioDaVersao(versao, avaliacaoPadrao);
  const mapearAlimento = (item: DocumentoEdicaoPlano['refeicoes'][number]['itens'][number] | NonNullable<DocumentoEdicaoPlano['refeicoes'][number]['itens'][number]['substituicoes']>[number], origemGrupo?: IntencaoGrupoSubstituicoesEdicao | null) => ({
    chaveCliente: item.chaveCliente || novaChaveCliente('alimento'),
    alimentoComposicaoId: item.alimentoComposicaoId ?? undefined,
    alimentoPersonalizado: serializarAlimentoPersonalizadoEdicao(item.alimentoPersonalizado),
    descricao: item.descricao ?? '',
    quantidade: valorNumericoEdicao(item.quantidade),
    unidade: item.unidade ?? '',
    porcaoGramas: valorNumericoEdicao(item.porcaoGramas),
    nutrientesPor100g: Object.fromEntries(Object.entries(item.nutrientesPor100g ?? {}).map(([campo, valor]) => [campo, valorNumericoEdicao(valor)])),
    micronutrientesPor100g: item.alimentoComposicaoId ? undefined : Object.fromEntries(Object.entries(item.micronutrientesPor100g ?? {}).map(([campo, valor]) => [campo, valorNumericoEdicao(valor)])),
    fonteRotulo: item.alimentoPersonalizado ? 'Alimento personalizado' : item.fonteRotulo,
    origemComposicaoPersonalizada: item.alimentoPersonalizado
      ? versao.alimentosPersonalizadosAplicados?.[item.chaveCliente]
      : undefined,
    medidaCaseira: item.medidaCaseira,
    referenciaMedidaCaseira: versao.medidasCaseirasAplicadas?.[item.chaveCliente],
    origemGrupo: origemGrupo ?? null
  });
  return {
    ...base,
    avaliacaoAntropometricaId: documento.avaliacaoAntropometricaId ?? '',
    formula: documento.formula ?? '',
    fatorAtividade: valorNumericoEdicao(documento.fatorAtividade),
    ajusteEnergeticoKcal: valorNumericoEdicao(documento.ajusteEnergeticoKcal),
    carboidratosBasisPoints: valorNumericoEdicao(documento.carboidratosBasisPoints),
    proteinasBasisPoints: valorNumericoEdicao(documento.proteinasBasisPoints),
    gordurasBasisPoints: valorNumericoEdicao(documento.gordurasBasisPoints),
    percentuaisMacrosEdicao: documento.percentuaisMacrosEdicao,
    possuiCondicaoEspecial: documento.possuiCondicaoEspecial ?? false,
    aplicabilidadeFormulaConfirmada: documento.aplicabilidadeFormulaConfirmada ?? false,
    justificativaCondicaoEspecial: documento.justificativaCondicaoEspecial ?? '',
    metodoMacrosManual: documento.metodoMacrosManual ?? '',
    metaEnergeticaManualKcal: valorNumericoEdicao(documento.metaEnergeticaManualKcal),
    carboidratosGPorKg: valorNumericoEdicao(documento.carboidratosGPorKg),
    proteinasGPorKg: valorNumericoEdicao(documento.proteinasGPorKg),
    gordurasGPorKg: valorNumericoEdicao(documento.gordurasGPorKg),
    justificativaDivergenciaClinica: documento.justificativaDivergenciaClinica ?? '',
    objetivos: documento.objetivos ?? '',
    observacoes: documento.observacoes ?? '',
    preferenciasApresentacao: documento.preferenciasApresentacao ?? versao.preferenciasApresentacao ?? base.preferenciasApresentacao,
    refeicoes: documento.refeicoes.map((refeicao) => ({
      chaveCliente: refeicao.chaveCliente || novaChaveCliente('refeicao'),
      nome: refeicao.nome ?? '',
      horarioLocal: refeicao.horarioLocal ?? '',
      orientacoes: refeicao.orientacoes ?? '',
      itens: refeicao.itens.map((item) => ({
        ...mapearAlimento(item),
        substituicoes: (item.substituicoes ?? []).map((alternativa) => ({
          ...mapearAlimento(alternativa, alternativa.origemGrupo),
          liberadaParaPaciente: alternativa.liberadaParaPaciente === true,
          preferida: alternativa.preferida === true,
          equivalencia: alternativa.equivalencia
        })),
        substituicoesVisiveisInicialmente: item.substituicoesVisiveisInicialmente == null
          ? undefined
          : valorNumericoEdicao(item.substituicoesVisiveisInicialmente)
      }))
    }))
  };
}

export function mover<T>(itens: T[], origem: number, destino: number): T[] {
  if (destino < 0 || destino >= itens.length) return itens;
  const copia = [...itens];
  const [item] = copia.splice(origem, 1);
  copia.splice(destino, 0, item);
  return copia;
}

/**
 * Voltar ao formulário anterior usa o salvamento comum. Equivalência e origem de grupo dependem do contexto gravado com a
 * alternativa, que o cenário pode ter removido: nesses itens o desfazer não é oferecido.
 */
export function podeVoltarAoFormulario(antes: FormularioPlano, depois: FormularioPlano): boolean {
  const atuais = new Map(depois.refeicoes.flatMap((r) => r.itens).map((item) => [item.chaveCliente, JSON.stringify(item)]));
  return antes.refeicoes.flatMap((r) => r.itens).every((item) => atuais.get(item.chaveCliente) === JSON.stringify(item)
    || item.substituicoes.every((alternativa) => !alternativa.equivalencia && !alternativa.origemGrupo));
}

/** Quais refeições, alimentos e trocas existem, e em que ordem. Serve para separar digitação de mudança de estrutura no histórico. */
export function estruturaFormulario(formulario: FormularioPlano): string {
  return formulario.refeicoes.map((r) => `${r.chaveCliente}[${r.itens.map((i) => `${i.chaveCliente}:${i.alimentoComposicaoId ?? i.alimentoPersonalizado?.id ?? ''}(${i.substituicoes.map((s) => s.chaveCliente).join()})`).join()}]`).join();
}

export function mensagemEstadoAutosave(estado: EstadoSalvamentoPlano): string {
  switch (estado) {
    case 'alterado': return 'Há alterações ainda não salvas.';
    case 'salvando': return 'Salvando o rascunho…';
    case 'erro': return 'O salvamento automático foi pausado. Use “Salvar rascunho” para tentar novamente.';
    case 'conflito': return 'A edição mudou em outra sessão. Recarregue e reconcilie o rascunho antes de continuar.';
    case 'incerto': return 'Não foi possível confirmar o salvamento. Recarregue o rascunho antes de continuar.';
    case 'acesso-negado': return 'O acesso ao rascunho foi alterado. Recarregue para confirmar as permissões.';
    case 'salvo': return 'Rascunho salvo; os resultados clínicos não foram recalculados.';
  }
}

export function formatarData(valor?: string) {
  if (!valor) return '-';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(data);
}

export function formatarNumero(valor?: number, casas = 0) {
  if (valor === undefined) return '-';
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function formatarNutrienteSubtotal(valor?: number, casas = 0) {
  return valor === undefined ? '—' : formatarNumero(valor, casas);
}

export function projetarEstruturaAlimento(item: ItemFormulario) {
  const numero = (valor: unknown) => {
    if (valor === null || valor === undefined || valor === '') return null;
    const interpretado = interpretarNumeroEdicao(valor as string | number);
    return interpretado === undefined ? String(valor) : interpretado;
  };
  const projetarBase = (alimento: AlimentoFormulario) => ({
    identificacao: alimento.alimentoComposicaoId ?? alimento.descricao,
    quantidade: numero(alimento.quantidade),
    unidade: alimento.unidade,
    porcaoGramas: numero(alimento.porcaoGramas),
    medidaCaseira: alimento.medidaCaseira
  });
  return {
    ...projetarBase(item),
    substituicoes: item.substituicoes.map((substituicao) => ({
      ...projetarBase(substituicao),
      liberadaParaPaciente: substituicao.liberadaParaPaciente,
      preferida: substituicao.preferida
    }))
  };
}

export function estruturasDeRefeicoesCoincidem(atual: RefeicaoFormulario[], materializada: RefeicaoFormulario[]) {
  if (atual.length !== materializada.length) return false;
  return atual.every((refeicao, indice) => {
    const salva = materializada[indice];
    if (!salva || refeicao.nome !== salva.nome || (refeicao.horarioLocal || '') !== (salva.horarioLocal || '')
      || (refeicao.orientacoes || '') !== (salva.orientacoes || '') || refeicao.itens.length !== salva.itens.length) return false;
    return refeicao.itens.every((item, indiceItem) => {
      const itemSalvo = salva.itens[indiceItem];
      if (!itemSalvo || JSON.stringify(projetarEstruturaAlimento(item)) !== JSON.stringify(projetarEstruturaAlimento(itemSalvo))) return false;
      return true;
    });
  });
}

export function resumoPorcaoAlimento(alimento: AlimentoFormulario) {
  const subtotal = calcularSubtotalRefeicao([{
    identificacao: alimento.alimentoComposicaoId || alimento.descricao,
    porcaoGramas: interpretarNumeroEdicao(alimento.porcaoGramas) ?? 0,
    nutrientesPor100g: nutrientesNumericosEdicao(alimento.nutrientesPor100g)
  }]);
  if (subtotal.estado === 'sem_alimentos') return { visual: 'Sem alimentos', acessivel: 'Sem alimentos' };
  const visual = [
    `${formatarNutrienteSubtotal(subtotal.energiaKcal)} kcal`,
    `P ${formatarNutrienteSubtotal(subtotal.proteinasG, 1)} g`,
    `C ${formatarNutrienteSubtotal(subtotal.carboidratosG, 1)} g`,
    `G ${formatarNutrienteSubtotal(subtotal.gordurasG, 1)} g`
  ];
  const acessivel = [
    `Energia: ${formatarNutrienteSubtotal(subtotal.energiaKcal)} quilocalorias`,
    `Proteínas: ${formatarNutrienteSubtotal(subtotal.proteinasG, 1)} gramas`,
    `Carboidratos: ${formatarNutrienteSubtotal(subtotal.carboidratosG, 1)} gramas`,
    `Gorduras: ${formatarNutrienteSubtotal(subtotal.gordurasG, 1)} gramas`
  ];
  if (subtotal.estado === 'incompleto') {
    visual.push('Dados incompletos');
    acessivel.push('Dados incompletos');
  }
  return { visual: visual.join(' · '), acessivel: `Porção do alimento ${alimento.descricao || 'sem nome'}: ${acessivel.join(', ')}` };
}
