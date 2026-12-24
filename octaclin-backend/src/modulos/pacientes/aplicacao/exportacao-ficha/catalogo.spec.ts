import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';
import { criarOpcoesTypeOrm } from '../../../../infraestrutura/banco-dados/opcoes-typeorm';
import { SECOES, TABELAS_FORA, TabelaExportada, colunasDe } from './catalogo';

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

  it('nunca exporta segredo, hash de busca, chave técnica nem endereço de armazenamento', () => {
    const saem = exportadas.flatMap((e) => [...colunasDe(e.pdf), ...colunasDe(e.dados)].map((c) => `${e.tabela}.${c}`));
    const proibidas = saem.filter((c) => /token|senha|pin|hash|chave|bucket|payload|metadados|idempotencia|google|erro$|endpoint/.test(c));
    expect(proibidas).toEqual(['arquivos_midia.hash_conteudo']);
  });
});
