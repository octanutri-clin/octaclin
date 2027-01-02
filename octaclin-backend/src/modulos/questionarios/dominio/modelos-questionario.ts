import { TipoPergunta } from './tipos-pergunta';

export interface ModeloQuestionarioCategoria {
  nome: string;
  iconeSvg: string;
  corHex: string;
  ordem: number;
}

export interface ModeloQuestionarioPergunta {
  categoria: ModeloQuestionarioCategoria;
  tipo: TipoPergunta;
  enunciado: string;
  peso: number;
  obrigatoria: boolean;
  configuracao: Record<string, unknown>;
  opcoes?: { rotulo: string; valor: string; imagemUrl?: string }[];
}

export interface ModeloQuestionario {
  id: string;
  titulo: string;
  descricao: string;
  objetivo: string;
  estimativaMinutos: number;
  perguntas: ModeloQuestionarioPergunta[];
}

export interface ModeloQuestionarioResumo {
  id: string;
  titulo: string;
  descricao: string;
  objetivo: string;
  estimativaMinutos: number;
  totalPerguntas: number;
  secoes: string[];
}

// O nome é a chave da categoria em cada clínica: com acento, quem já usa "Nutricao" ganharia uma categoria repetida.
// A tela mostra o nome acentuado (`rotuloCategoria`, na web).
const categorias = {
  nutricao: { nome: 'Nutricao', iconeSvg: 'utensils', corHex: '#247BA0', ordem: 1 },
  sono: { nome: 'Sono', iconeSvg: 'moon', corHex: '#6A5ACD', ordem: 2 },
  atividade: { nome: 'Atividade fisica', iconeSvg: 'activity', corHex: '#2F9E44', ordem: 3 },
  emocional: { nome: 'Emocional', iconeSvg: 'heart', corHex: '#C77D1A', ordem: 4 }
} satisfies Record<string, ModeloQuestionarioCategoria>;

export const MODELOS_QUESTIONARIO: ModeloQuestionario[] = [
  {
    id: 'checkin-adesao-semanal',
    titulo: 'Check-in semanal de adesão',
    descricao: 'Acompanhamento rápido para monitorar adesão alimentar, treino, sono e percepção geral.',
    objetivo: 'Monitorar aderência e sinais de ajuste do plano entre consultas.',
    estimativaMinutos: 5,
    perguntas: [
      {
        categoria: categorias.nutricao,
        tipo: 'likert',
        enunciado: 'O quanto você conseguiu seguir o plano alimentar nesta semana?',
        peso: 3,
        obrigatoria: true,
        configuracao: {
          secao: 'Adesão alimentar',
          escalaMin: 1,
          escalaMax: 5,
          rotuloMin: 'Não consegui seguir',
          rotuloMax: 'Segui muito bem'
        }
      },
      {
        categoria: categorias.nutricao,
        tipo: 'multipla_escolha',
        enunciado: 'Quais pontos mais dificultaram a adesão?',
        peso: 2,
        obrigatoria: false,
        configuracao: { secao: 'Adesão alimentar', multipla: true },
        opcoes: [
          { rotulo: 'Fome', valor: 'fome' },
          { rotulo: 'Rotina corrida', valor: 'rotina_corrida' },
          { rotulo: 'Eventos sociais', valor: 'eventos_sociais' },
          { rotulo: 'Falta de preparo', valor: 'falta_preparo' }
        ]
      },
      {
        categoria: categorias.atividade,
        tipo: 'metrica',
        enunciado: 'Quantos treinos você realizou nesta semana?',
        peso: 2,
        obrigatoria: true,
        configuracao: { secao: 'Movimento', unidade: 'treinos', minimo: 0, maximo: 14, passo: 1 }
      },
      {
        categoria: categorias.sono,
        tipo: 'linear',
        enunciado: 'Como foi a qualidade média do seu sono?',
        peso: 2,
        obrigatoria: true,
        configuracao: { secao: 'Recuperação', minimo: 0, maximo: 10, passo: 1, rotuloMin: 'Ruim', rotuloMax: 'Excelente' }
      },
      {
        categoria: categorias.emocional,
        tipo: 'texto_longo',
        enunciado: 'Tem algo importante que eu deveria saber antes do próximo acompanhamento?',
        peso: 1,
        obrigatoria: false,
        configuracao: { secao: 'Observações', limiteCaracteres: 800, placeholder: 'Conte em poucas palavras' }
      }
    ]
  },
  {
    id: 'recordatorio-24h',
    titulo: 'Recordatório alimentar 24h',
    descricao: 'Formulário para registrar consumo alimentar recente e contexto das refeições.',
    objetivo: 'Coletar base alimentar objetiva antes de ajustes no plano.',
    estimativaMinutos: 8,
    perguntas: [
      {
        categoria: categorias.nutricao,
        tipo: 'texto_longo',
        enunciado: 'Descreva tudo que consumiu no café da manhã.',
        peso: 2,
        obrigatoria: true,
        configuracao: { secao: 'Refeições', limiteCaracteres: 1200, placeholder: 'Inclua alimentos, quantidades e horários' }
      },
      {
        categoria: categorias.nutricao,
        tipo: 'texto_longo',
        enunciado: 'Descreva tudo que consumiu no almoço e jantar.',
        peso: 3,
        obrigatoria: true,
        configuracao: { secao: 'Refeições', limiteCaracteres: 1600, placeholder: 'Inclua alimentos, quantidades e horários' }
      },
      {
        categoria: categorias.nutricao,
        tipo: 'upload_midia',
        enunciado: 'Anexe fotos das refeições, se tiver.',
        peso: 1,
        obrigatoria: false,
        configuracao: { secao: 'Evidências', tiposAceitos: ['image/*'], maxArquivos: 5 }
      },
      {
        categoria: categorias.emocional,
        tipo: 'multipla_escolha',
        enunciado: 'Como estava sua fome ao longo do dia?',
        peso: 2,
        obrigatoria: true,
        configuracao: { secao: 'Contexto', multipla: false },
        opcoes: [
          { rotulo: 'Baixa', valor: 'baixa' },
          { rotulo: 'Moderada', valor: 'moderada' },
          { rotulo: 'Alta', valor: 'alta' }
        ]
      }
    ]
  },
  {
    id: 'triagem-primeira-consulta',
    titulo: 'Triagem de primeira consulta',
    descricao: 'Coleta inicial para entender rotina, objetivos, histórico e prioridades do paciente.',
    objetivo: 'Preparar a primeira consulta com dados clínicos e comportamentais essenciais.',
    estimativaMinutos: 10,
    perguntas: [
      {
        categoria: categorias.nutricao,
        tipo: 'texto_longo',
        enunciado: 'Qual é seu principal objetivo com o acompanhamento?',
        peso: 3,
        obrigatoria: true,
        configuracao: { secao: 'Objetivos', limiteCaracteres: 1000, placeholder: 'Ex.: emagrecimento, performance, saúde intestinal' }
      },
      {
        categoria: categorias.nutricao,
        tipo: 'multipla_escolha',
        enunciado: 'Você possui alguma restrição alimentar?',
        peso: 2,
        obrigatoria: true,
        configuracao: { secao: 'Histórico alimentar', multipla: true },
        opcoes: [
          { rotulo: 'Lactose', valor: 'lactose' },
          { rotulo: 'Glúten', valor: 'gluten' },
          { rotulo: 'Vegetariano/vegano', valor: 'vegetariano_vegano' },
          { rotulo: 'Nenhuma', valor: 'nenhuma' }
        ]
      },
      {
        categoria: categorias.atividade,
        tipo: 'sim_nao',
        enunciado: 'Você pratica atividade física atualmente?',
        peso: 2,
        obrigatoria: true,
        configuracao: { secao: 'Rotina', rotuloSim: 'Sim', rotuloNao: 'Não' }
      },
      {
        categoria: categorias.sono,
        tipo: 'metrica',
        enunciado: 'Quantas horas você costuma dormir por noite?',
        peso: 2,
        obrigatoria: true,
        configuracao: { secao: 'Rotina', unidade: 'horas', minimo: 0, maximo: 14, passo: 0.5 }
      },
      {
        categoria: categorias.emocional,
        tipo: 'linear',
        enunciado: 'Como você avalia seu nível de estresse atualmente?',
        peso: 2,
        obrigatoria: true,
        configuracao: { secao: 'Rotina', minimo: 0, maximo: 10, passo: 1, rotuloMin: 'Baixo', rotuloMax: 'Muito alto' }
      }
    ]
  }
];

export function resumirModeloQuestionario(modelo: ModeloQuestionario): ModeloQuestionarioResumo {
  return {
    id: modelo.id,
    titulo: modelo.titulo,
    descricao: modelo.descricao,
    objetivo: modelo.objetivo,
    estimativaMinutos: modelo.estimativaMinutos,
    totalPerguntas: modelo.perguntas.length,
    secoes: Array.from(new Set(modelo.perguntas.map((pergunta) => String(pergunta.configuracao.secao ?? 'Sem seção'))))
  };
}
