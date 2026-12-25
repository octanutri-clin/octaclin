import { EntityManager } from 'typeorm';
import { CriptografiaDadosSensiveis } from '../../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { CampoCifrado, CAMPOS_CIFRADOS, decifrarCampo } from '../../../planos-alimentares/infraestrutura/codec-conteudo-restricao';
import { colunasDe, FORMATOS, Formato, SECOES, TabelaExportada } from './catalogo';

type Linha = Record<string, unknown>;
export type Registro = Record<string, unknown>;
export interface Anexo {
  id: string; bucket: string; chave: string; mimeType: string; tamanho: number; hash: string | null; categoria: string; criadoEm: Date; nomeOriginal: string | null;
}
export interface FichaColetada {
  clinica: string;
  secoes: Record<string, Registro[]>;
  anexos: Anexo[];
  /** O que existe e não pôde sair. Nunca some em silêncio. */
  pendencias: string[];
}

export const ILEGIVEL = '[não foi possível ler este campo]';

/** Colunas que apontam um cadastro: sai o nome, não o id. */
const NOMES: Record<string, { tabela: string; campo: string }> = {
  pergunta_id: { tabela: 'perguntas', campo: 'enunciado' },
  questionario_id: { tabela: 'questionarios', campo: 'titulo' },
  material_id: { tabela: 'materiais_educativos', campo: 'titulo' }
};
const ehPessoa = (coluna: string) => /(^|_)(usuario_id|profissional_id|profissional_responsavel_id|verificado_por)$/.test(coluna);
/** `titulo_criptografado` → `titulo`; `autor_usuario_id` → `autor`; `profissional_id` → `profissional`. */
export const chaveDe = (coluna: string) => coluna
  .replace(/_criptografad[oa]s?$/, '').replace(/_usuario_id$/, '').replace(/^usuario_id$/, 'usuario')
  .replace(/^(profissional|profissional_responsavel|pergunta|questionario|material)_id$/, '$1');

/** Vínculo que o codec das restrições gravou junto da cifra; divergente, o campo é ilegível. */
function registroCifrado(tabela: string, coluna: string, linha: Linha): { registroId: string; revisao: number } {
  if (tabela === 'restricoes_pacientes_revisoes') return { registroId: linha.restricao_id as string, revisao: Number(linha.numero) };
  const fixa = CAMPOS_CIFRADOS[`${tabela}.${coluna}` as CampoCifrado].revisaoFixa;
  return { registroId: linha.id as string, revisao: fixa ?? Number(linha.revisao) };
}

/** Tira o que é controle do formato gravado: chaves com `_` e a versão do esquema. Só para estrutura declarada. */
function limpar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(limpar);
  if (!valor || typeof valor !== 'object' || valor instanceof Date) return valor;
  return Object.fromEntries(Object.entries(valor).filter(([k]) => !k.startsWith('_') && k !== 'schemaVersao').map(([k, v]) => [k, limpar(v)]));
}

function interpretar(texto: string, formato?: Formato): unknown {
  if (!formato) return texto;
  let valor: unknown;
  try { valor = JSON.parse(texto); } catch { return texto; }
  if (!valor || typeof valor !== 'object') return texto;
  if (formato === 'estrutura') return limpar(valor);
  // Contato antigo era texto livre: só o objeto que o sistema monta é aberto.
  if (formato === 'valores') return Array.isArray(valor) ? texto : valor;
  if (formato === 'envelope') return (valor as { dados?: unknown }).dados ?? texto;
  return limpar(JSON.parse((valor as { conteudo: string }).conteudo));
}

export async function coletarFicha(
  gerenciador: EntityManager, criptografia: CriptografiaDadosSensiveis, tenantId: string, pacienteId: string, comRestricoes: boolean, sinal?: AbortSignal
): Promise<FichaColetada> {
  const pendencias: string[] = [];
  // Quem pediu já saiu: para na próxima consulta, em vez de ler a ficha toda com a vaga presa.
  const buscar = async (sql: string, parametros: unknown[]) => { sinal?.throwIfAborted(); return gerenciador.query(sql, parametros) as Promise<Linha[]>; };

  // Coluna `date` chegaria como meia-noite UTC e viraria o dia anterior no fuso da clínica: sai como texto.
  const dias = new Set((await buscar(
    "select table_name || '.' || column_name as coluna from information_schema.columns where table_schema = current_schema() and data_type = 'date'", []
  )).map((l) => l.coluna as string));

  const nomes = new Map<string, string>();
  for (const p of await buscar('select id, usuario_id, nome_criptografado, registro_profissional from profissionais where tenant_id = $1', [tenantId])) {
    let nome = 'Profissional da clínica';
    try { nome = criptografia.descriptografar(p.nome_criptografado as Buffer); } catch { /* o nome genérico já diz que não foi possível ler */ }
    if (p.registro_profissional) nome += ` (${String(p.registro_profissional)})`;
    nomes.set(p.id as string, nome);
    if (p.usuario_id) nomes.set(p.usuario_id as string, nome);
  }
  const [conta] = await buscar('select usuario_id from pacientes where tenant_id = $1 and id = $2', [tenantId, pacienteId]);
  if (conta?.usuario_id) nomes.set(conta.usuario_id as string, 'Paciente');

  const ler = (secao: TabelaExportada, coluna: string, linha: Linha): unknown => {
    const valor = linha[coluna];
    if (valor === null || valor === undefined) return undefined;
    if (ehPessoa(coluna)) return nomes.get(valor as string) ?? 'Equipe da clínica';
    if (!Buffer.isBuffer(valor)) return valor;
    try {
      const campo = `${secao.tabela}.${coluna}`;
      return campo in CAMPOS_CIFRADOS
        ? limpar(decifrarCampo(criptografia, campo as CampoCifrado, valor, { tenantId, pacienteId, ...registroCifrado(secao.tabela, coluna, linha) }))
        : interpretar(criptografia.descriptografar(valor), FORMATOS[campo]);
    } catch {
      pendencias.push(`Não foi possível ler um campo (${chaveDe(coluna).replace(/_/g, ' ')}) em "${secao.titulo}".`);
      return ILEGIVEL;
    }
  };

  async function carregar(secao: TabelaExportada, maes: string[]): Promise<Map<string, Registro[]>> {
    const ligacao = secao.ligacao ?? 'paciente_id';
    const colunas = [...colunasDe(secao.pdf), ...colunasDe(secao.dados)];
    const porMae = new Map<string, Registro[]>();
    if (!maes.length) return porMae;
    // Nomes de tabela e coluna vêm só do catálogo, que é constante do código.
    const linhas = await buscar(
      `select ${[...new Set([ligacao, ...colunas])].map((c) => (dias.has(`${secao.tabela}.${c}`) ? `${c}::text as ${c}` : c)).join(', ')} from ${secao.tabela}
        where tenant_id = $1 and ${ligacao} = any($2::uuid[]) order by ${secao.ordem ?? 'criado_em, id'}`, [tenantId, maes]);
    for (const coluna of colunas.filter((c) => c in NOMES)) {
      const { tabela, campo } = NOMES[coluna];
      for (const n of await buscar(`select id, ${campo} as nome from ${tabela} where tenant_id = $1 and id = any($2::uuid[])`,
        [tenantId, linhas.map((l) => l[coluna]).filter(Boolean)])) nomes.set(n.id as string, String(n.nome));
    }
    const ids = colunas.includes('id') ? linhas.map((l) => l.id as string) : [];
    const filhas: Array<[string, Map<string, Registro[]>]> = [];
    for (const [chave, filha] of Object.entries(secao.filhas ?? {})) filhas.push([chave, await carregar(filha, ids)]);
    for (const linha of linhas) {
      const registro: Registro = {};
      // A coluna cifrada vem depois da legada em claro e prevalece quando preenchida.
      for (const coluna of colunas) {
        const valor = coluna in NOMES ? nomes.get(linha[coluna] as string) : ler(secao, coluna, linha);
        if (valor !== undefined) registro[chaveDe(coluna)] = valor;
      }
      for (const [chave, porPai] of filhas) {
        const lista = porPai.get(linha.id as string);
        if (lista?.length) registro[chave] = lista;
      }
      const mae = linha[ligacao] as string;
      porMae.set(mae, [...(porMae.get(mae) ?? []), registro]);
    }
    return porMae;
  }

  const secoes: Record<string, Registro[]> = {};
  // Sempre a mesma frase, haja ou não restrição registrada: a cópia não revela o que quem pediu não pode ver.
  if (!comRestricoes) pendencias.push('As restrições alimentares não foram incluídas: peça a exportação ao administrador da clínica.');
  for (const [chave, secao] of Object.entries(SECOES)) {
    if (secao.exigeAutorizacaoRestricoes && !comRestricoes) continue;
    secoes[chave] = (await carregar(secao, [pacienteId])).get(pacienteId) ?? [];
  }

  // Mesma regra do download na tela: foto de série excluída ou com o prazo de acesso vencido não sai.
  const arquivos = await buscar(
    `select a.id, a.bucket, a.chave_objeto, a.mime_type, a.tamanho_bytes, a.hash_conteudo, a.categoria, a.criado_em, a.nome_original_criptografado,
            case when v.id is null and coalesce(a.metadados->'vinculoClinico'->>'tipo', '') <> 'evolucao_fotografica' then true
                 else coalesce(e.excluida_em is null and c.retencao_ate >= current_date, false) end as liberado
       from arquivos_midia a
       left join evolucoes_fotograficas_arquivos v on v.tenant_id = a.tenant_id and v.arquivo_midia_id = a.id
       left join evolucoes_fotograficas e on e.tenant_id = a.tenant_id and e.id = v.evolucao_fotografica_id and e.paciente_id = a.paciente_id
       left join consentimentos_evolucao_fotografica c on c.tenant_id = a.tenant_id and c.id = e.consentimento_id and c.paciente_id = a.paciente_id
      where a.tenant_id = $1 and a.paciente_id = $2 and a.status = 'confirmado' order by a.criado_em, a.id`, [tenantId, pacienteId]);
  const bloqueados = arquivos.filter((a) => !a.liberado).length;
  if (bloqueados) pendencias.push(`${bloqueados} foto(s) fora do prazo de acesso autorizado não foram incluídas.`);

  const [clinica] = await buscar('select nome from tenants where id = $1', [tenantId]);
  return {
    clinica: String(clinica?.nome ?? 'Clínica'), secoes, pendencias,
    anexos: arquivos.filter((a) => a.liberado).map((a) => {
      let nomeOriginal: string | null = null;
      try { if (a.nome_original_criptografado) nomeOriginal = criptografia.descriptografar(a.nome_original_criptografado as Buffer); } catch { /* a seção "Anexos" já registra a pendência */ }
      return {
        id: a.id as string, bucket: a.bucket as string, chave: a.chave_objeto as string, mimeType: a.mime_type as string, tamanho: Number(a.tamanho_bytes),
        hash: (a.hash_conteudo as string | null) ?? null, categoria: a.categoria as string, criadoEm: a.criado_em as Date, nomeOriginal
      };
    })
  };
}
