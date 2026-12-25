import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';
import { criarOpcoesTypeOrm } from '../../../../infraestrutura/banco-dados/opcoes-typeorm';
import { CAMPOS_CIFRADOS } from '../../../planos-alimentares/infraestrutura/codec-conteudo-restricao';
import { FORMATOS, SECOES, TABELAS_FORA, TabelaExportada, colunasDe } from './catalogo';

const todas = (secoes: Record<string, TabelaExportada>): TabelaExportada[] =>
  Object.values(secoes).flatMap((secao) => [secao, ...todas(secao.filhas ?? {})]);

describe('catálogo da exportação da ficha', () => {
  const entidades = criarOpcoesTypeOrm().entities as unknown[];
  const metadados = getMetadataArgsStorage();
  const colunasPorTabela = new Map(metadados.tables.filter((t) => entidades.includes(t.target)).map((t) => [
    String(t.name), metadados.columns.filter((c) => c.target === t.target).map((c) => c.options.name ?? c.propertyName)
  ]));
  const exportadas = todas(SECOES);

  it('decide sobre toda tabela com paciente_id', () => {
    const comPaciente = [...colunasPorTabela].filter(([, colunas]) => colunas.includes('paciente_id')).map(([tabela]) => tabela);
    expect(comPaciente.length).toBeGreaterThan(40);
    const decididas = [...exportadas.map((e) => e.tabela), ...Object.keys(TABELAS_FORA)];
    expect(comPaciente.filter((tabela) => !decididas.includes(tabela))).toEqual([]);
    expect(new Set(decididas).size).toBe(decididas.length);
    for (const motivo of Object.values(TABELAS_FORA)) expect(motivo.length).toBeGreaterThan(10);
  });

  it.each(exportadas.map((e) => [e.tabela, e] as const))('decide sobre toda coluna de %s', (tabela, e) => {
    const decididas = [...colunasDe(e.pdf), ...colunasDe(e.dados), ...colunasDe(e.fora)];
    expect([...decididas].sort()).toEqual((colunasPorTabela.get(tabela) ?? []).filter((c) => c !== 'tenant_id').sort());
  });

  it('toda coluna cifrada diz se guarda texto livre ou estrutura (R4-759-02)', () => {
    const cifradas = exportadas.flatMap((e) => [...colunasDe(e.pdf), ...colunasDe(e.dados)].filter((c) => c.includes('criptografad')).map((c) => `${e.tabela}.${c}`));
    expect(Object.keys(FORMATOS).filter((c) => !cifradas.includes(c))).toEqual([]);
    // Coluna nova cai aqui: se for texto livre, entra nesta lista; se for estrutura do sistema, entra em FORMATOS.
    expect(cifradas.filter((c) => !(c in FORMATOS) && !(c in CAMPOS_CIFRADOS)).sort()).toEqual([
      'acompanhantes.nome_criptografado', 'agenda_consultas.motivo_cancelamento_criptografado', 'agenda_solicitacoes.nome_criptografado',
      'agenda_solicitacoes.observacao_criptografada', 'arquivos_midia.nome_original_criptografado',
      'avaliacoes_antropometricas.observacoes_criptografadas', 'coletas_exames_laboratoriais.laboratorio_criptografado',
      'coletas_exames_laboratoriais.observacoes_criptografadas', 'condutas_terapeuticas_versoes.conteudo_criptografado',
      'condutas_terapeuticas_versoes.titulo_criptografado', 'consentimentos_evolucao_fotografica.evidencia_criptografada',
      'documentos_emitidos.corpo_criptografado', 'documentos_emitidos.motivo_cancelamento_criptografado',
      'envios_material_paciente.observacao_criptografada', 'evolucoes_clinicas.conteudo_criptografado', 'evolucoes_clinicas.titulo_criptografado',
      'evolucoes_fotograficas.observacoes_criptografadas', 'evolucoes_fotograficas.protocolo_criptografado',
      'mensagens_portal_paciente.conteudo_criptografado', 'pacientes.nome_criptografado', 'plano_alimentar_itens.descricao_criptografada',
      'plano_alimentar_refeicoes.nome_criptografado', 'plano_alimentar_refeicoes.orientacoes_criptografadas',
      'plano_alimentar_substituicoes.descricao_criptografada', 'plano_alimentar_versoes.objetivos_criptografados',
      'plano_alimentar_versoes.observacoes_criptografadas', 'planos_alimentares.titulo_criptografado'
    ]);
  });

  it('coluna lida só como apoio está declarada como fora, e não sai (R4-759-05/07)', () => {
    const comApoio = exportadas.filter((e) => e.apoio);
    expect(comApoio.map((e) => e.tabela).sort()).toEqual(['mensagens_notificacao', 'registros_analises_factuais']);
    for (const e of comApoio) {
      for (const coluna of colunasDe(e.apoio)) expect(['tenant_id', ...colunasDe(e.fora)]).toContain(coluna);
    }
  });

  it('nunca exporta segredo, hash de busca, chave técnica nem endereço de armazenamento', () => {
    const saem = exportadas.flatMap((e) => [...colunasDe(e.pdf), ...colunasDe(e.dados)].map((c) => `${e.tabela}.${c}`));
    const proibidas = saem.filter((c) => /token|senha|pin|hash|chave|bucket|payload|metadados|idempotencia|google|erro$|endpoint|link_|criacao_criptografada/.test(c));
    expect(proibidas).toEqual(['arquivos_midia.hash_conteudo']);
  });
});
