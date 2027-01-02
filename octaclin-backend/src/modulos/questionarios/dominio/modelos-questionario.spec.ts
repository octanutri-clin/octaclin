import { MODELOS_QUESTIONARIO, resumirModeloQuestionario } from './modelos-questionario';

describe('modelos prontos de questionário', () => {
  const perguntas = MODELOS_QUESTIONARIO.flatMap((modelo) => modelo.perguntas);

  it('o texto que a clínica e o paciente leem está acentuado', () => {
    const textos = MODELOS_QUESTIONARIO.flatMap((modelo) => [
      modelo.titulo, modelo.descricao, modelo.objetivo,
      ...modelo.perguntas.flatMap((pergunta) => [
        pergunta.enunciado,
        ...(pergunta.opcoes ?? []).map((opcao) => opcao.rotulo),
        ...['secao', 'rotuloMin', 'rotuloMax', 'rotuloSim', 'rotuloNao', 'placeholder'].map((campo) => String(pergunta.configuracao[campo] ?? ''))
      ])
    ]).join('\n');
    expect(textos).not.toMatch(/\b(voce|nao|adesao|refeicoes|historico|restricao|fisica|saude|nivel|rapido|proximo|media|almoco|cafe|manha|gluten|horarios|percepcao|aderencia|recordatorio|formulario|clinicos|observacoes|evidencias|recuperacao)\b/i);
    expect(textos).not.toMatch(/\w+(cao|coes)\b/i);
  });

  it('os valores gravados nas respostas e os identificadores não mudam', () => {
    expect(MODELOS_QUESTIONARIO.map((modelo) => modelo.id)).toEqual(['checkin-adesao-semanal', 'recordatorio-24h', 'triagem-primeira-consulta']);
    expect(perguntas.flatMap((pergunta) => pergunta.opcoes ?? []).map((opcao) => opcao.valor)).toEqual([
      'fome', 'rotina_corrida', 'eventos_sociais', 'falta_preparo', 'baixa', 'moderada', 'alta', 'lactose', 'gluten', 'vegetariano_vegano', 'nenhuma'
    ]);
  });

  it('as chaves de configuração não foram acentuadas junto com o texto', () => {
    const chaves = new Set(perguntas.flatMap((pergunta) => Object.keys(pergunta.configuracao)));
    expect([...chaves].filter((chave) => !/^[a-zA-Z]+$/.test(chave))).toEqual([]);
    expect(perguntas.find((pergunta) => pergunta.tipo === 'sim_nao')?.configuracao).toMatchObject({ rotuloSim: 'Sim', rotuloNao: 'Não' });
  });

  it('a categoria mantém o nome já gravado, para não criar uma repetida', () => {
    expect([...new Set(perguntas.map((pergunta) => pergunta.categoria.nome))]).toEqual(['Nutricao', 'Atividade fisica', 'Sono', 'Emocional']);
  });

  it('o resumo lista as seções acentuadas', () => {
    expect(resumirModeloQuestionario(MODELOS_QUESTIONARIO[0]).secoes).toEqual(['Adesão alimentar', 'Movimento', 'Recuperação', 'Observações']);
  });
});
