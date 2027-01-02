'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArchiveRestore, CheckCircle2, Download, Edit3, FileText, HeartPulse, KeyRound, Plus, RefreshCcw, Trash2, Upload } from 'lucide-react';
import { Botao, classesBotao } from '@/components/ui/botao';
import { ImportacaoPacientes } from '@/components/cadastros/importacao-pacientes';
import { AcoesMassaPacientes } from '@/components/cadastros/acoes-massa-pacientes';
import { RetornosEmLote } from '@/components/cadastros/retornos-em-lote';
import { FiltrosPacientes } from '@/components/cadastros/filtros-pacientes';
import { LixeiraPacientes } from '@/components/cadastros/lixeira-pacientes';
import { Cartao, CartaoConteudo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import { useDialogos } from '@/components/ui/dialogos';
import { Aviso, AvisoRegiao, EsqueletoPagina, EstadoFalha, EstadoPermissaoNegada } from '@/components/ui/feedback';
import { ModalConfirmacao } from '@/components/ui/modal';
import { Tabela, TabelaCabecalho, TabelaConteudo, TabelaLinha, TabelaLinhas, TabelaVazia } from '@/components/ui/tabela';
import { TituloOrdenavel, useOrdenacao } from '@/components/ui/ordenacao';
import { FaixaAcoes } from '@/components/ui/faixa-acoes';
import { obterSessao } from '@/lib/auth-api';
import { DialogoExportarFicha, podeExportarFicha } from '@/components/pacientes/dialogo-exportar-ficha';
import { criarConvitePaciente } from '@/lib/convites-paciente-api';
import { classificarFalhaInterface, type FalhaInterface } from '@/lib/erros-interface';
import {
  type CriteriosFiltroSalvoPaciente,
  type PacienteResumo,
  type ProfissionalResumo,
  type RespostaPaginada,
  arquivarPaciente,
  listarPacientes,
  listarPacientesArquivados,
  listarProfissionais,
  restaurarPaciente
} from '@/lib/cadastros-api';
import { guardarFilaDeFichas } from '@/lib/fila-de-fichas';
import { copiarParaAreaDeTransferencia } from '@/lib/copiar';

const ARQUIVADOS_POR_PAGINA = 100;

function formatarData(valor?: string) {
  if (!valor) return '-';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(data);
}

function statusClasse(status: string) {
  if (status === 'risco') return 'border-perigo-borda bg-perigo-suave text-perigo';
  if (status === 'em_acompanhamento' || status === 'aderente') return 'border-sucesso-borda bg-sucesso-suave text-sucesso-forte';
  return 'bg-superficie-hover text-texto-suave';
}

function statusRotulo(status: string) {
  const rotulos: Record<string, string> = {
    novo: 'Novo',
    aderente: 'Aderente',
    em_acompanhamento: 'Em acompanhamento',
    risco: 'Requer atenção',
    inativo: 'Inativo'
  };
  return rotulos[status] ?? status;
}

function variantePrioridade(paciente: PacienteResumo): 'perigo' | 'alerta' | 'sucesso' | 'neutra' {
  const faixa = paciente.prioridadeAcompanhamento?.faixa;
  return faixa === 'alta' ? 'perigo' : faixa === 'media' ? 'alerta' : faixa === 'baixa' ? 'sucesso' : 'neutra';
}

function rotuloPrioridade(paciente: PacienteResumo): string {
  const prioridade = paciente.prioridadeAcompanhamento;
  if (!prioridade) return 'Aguardando apuração';
  const faixa = prioridade.faixa === 'alta' ? 'Alta' : prioridade.faixa === 'media' ? 'Média' : 'Baixa';
  const origem = prioridade.origem === 'override' ? ' · ajuste humano' : '';
  return `${faixa}${origem}`;
}

function proximaAcao(paciente: PacienteResumo) {
  if (paciente.prioridadeAcompanhamento?.faixa === 'alta') return 'Revisar acompanhamento';
  if (!paciente.proximaConsultaEm) return 'Agendar retorno';
  return `Consulta em ${formatarData(paciente.proximaConsultaEm)}`;
}

const SEM_PACIENTES: PacienteResumo[] = [];

function nomeProfissional(profissionais: ProfissionalResumo[], id: string) {
  return profissionais.find((profissional) => profissional.id === id)?.nome ?? id;
}

export function ListaPacientes() {
  const { pedirTexto, dialogos } = useDialogos();
  const router = useRouter();
  const pathname = usePathname();
  const parametrosUrl = useSearchParams();
  const [dados, setDados] = useState<RespostaPaginada<PacienteResumo> | null>(null);
  const [profissionais, setProfissionais] = useState<ProfissionalResumo[]>([]);
  const [falhaCarregamento, setFalhaCarregamento] = useState<FalhaInterface | null>(null);
  const [falhaAcao, setFalhaAcao] = useState<FalhaInterface | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [arquivandoId, setArquivandoId] = useState<string | null>(null);
  const [restaurandoId, setRestaurandoId] = useState<string | null>(null);
  const [arquivados, setArquivados] = useState<PacienteResumo[]>([]);
  const [lixeiraAberta, setLixeiraAberta] = useState(false);
  const [totalArquivados, setTotalArquivados] = useState(0);
  const [carregandoMaisArquivados, setCarregandoMaisArquivados] = useState(false);
  const [erroMaisArquivados, setErroMaisArquivados] = useState<string | null>(null);
  const [carregandoLixeira, setCarregandoLixeira] = useState(false);
  const [ultimoArquivado, setUltimoArquivado] = useState<PacienteResumo | null>(null);
  const [convidandoId, setConvidandoId] = useState<string | null>(null);
  const [linkConvite, setLinkConvite] = useState<string | null>(null);
  const linkConviteRef = useRef<HTMLDivElement>(null);
  const [pacienteParaArquivar, setPacienteParaArquivar] = useState<PacienteResumo | null>(null);
  const [busca, setBusca] = useState(() => parametrosUrl.get('busca') ?? '');
  const [filtroRisco, setFiltroRisco] = useState<'todos' | 'alto' | 'medio' | 'baixo'>(() => (parametrosUrl.get('risco') as 'todos' | 'alto' | 'medio' | 'baixo') || 'todos');
  const [filtroProfissional, setFiltroProfissional] = useState(() => parametrosUrl.get('profissional') ?? 'todos');
  const [filtroStatus, setFiltroStatus] = useState(() => parametrosUrl.get('status') ?? 'todos');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [filtroOrigem, setFiltroOrigem] = useState('');
  const [filtroTag, setFiltroTag] = useState('');
  const [apenasSemProximaConsulta, setApenasSemProximaConsulta] = useState(() => parametrosUrl.get('semRetorno') === '1');
  const [pagina, setPagina] = useState(() => Math.max(1, Number(parametrosUrl.get('pagina') ?? 1) || 1));
  const [modalImportacaoAberto, setModalImportacaoAberto] = useState(false);
  const [usuarioSessao, setUsuarioSessao] = useState<string | undefined>();
  const [podeGerenciar, setPodeGerenciar] = useState(false);
  const [podeExportar, setPodeExportar] = useState(false);
  const [pacienteParaExportar, setPacienteParaExportar] = useState<PacienteResumo | null>(null);
  const [podeEnviarMaterial, setPodeEnviarMaterial] = useState(false);
  const [podeEnviarFormulario, setPodeEnviarFormulario] = useState(false);
  const [podeContatarRetorno, setPodeContatarRetorno] = useState(false);
  const [selecao, setSelecao] = useState<{ chave: string; ids: string[] }>({ chave: '', ids: [] });
  const limite = 25;
  const filtrosProtegidosAtivos = Boolean(filtroCategoria.trim() || filtroOrigem.trim() || filtroTag.trim());
  const chaveFiltros = JSON.stringify([busca, filtroRisco, filtroProfissional, filtroStatus, filtroCategoria, filtroOrigem, filtroTag, apenasSemProximaConsulta, pagina]);
  const selecionados = selecao.chave === chaveFiltros ? selecao.ids : [];
  const setSelecionados = useCallback((proximo: string[] | ((atuais: string[]) => string[])) => {
    setSelecao((atual) => {
      const ids = atual.chave === chaveFiltros ? atual.ids : [];
      return { chave: chaveFiltros, ids: typeof proximo === 'function' ? proximo(ids) : proximo };
    });
  }, [chaveFiltros]);

  const urlExportacao = useMemo(() => {
    const parametros = new URLSearchParams();
    if (busca) parametros.set('busca', busca);
    if (filtroRisco !== 'todos') parametros.set('risco', filtroRisco);
    if (filtroProfissional !== 'todos') parametros.set('profissionalId', filtroProfissional);
    if (filtroStatus !== 'todos') parametros.set('status', filtroStatus);
    if (apenasSemProximaConsulta) parametros.set('semProximaConsulta', 'true');
    const query = parametros.toString();
    return `/api/pacientes/exportar.csv${query ? `?${query}` : ''}`;
  }, [apenasSemProximaConsulta, busca, filtroProfissional, filtroRisco, filtroStatus]);

  useEffect(() => {
    void obterSessao().then((sessao) => {
      const podeGerenciarPacientes = Boolean(sessao?.permissoes?.includes('pacientes.gerenciar'));
      setPodeGerenciar(podeGerenciarPacientes);
      setUsuarioSessao(sessao?.email);
      setPodeExportar(podeExportarFicha(sessao?.papel, sessao?.permissoes ?? []));
      setPodeEnviarMaterial(podeGerenciarPacientes && Boolean(sessao?.permissoes?.includes('materiais.gerenciar')));
      setPodeEnviarFormulario(podeGerenciarPacientes && Boolean(sessao?.permissoes?.includes('questionarios.gerenciar')));
      setPodeContatarRetorno(podeGerenciarPacientes && ['Professional', 'SuperAdmin'].includes(sessao?.papel ?? '') && Boolean(sessao?.permissoes?.includes('comunicacoes.mensagens.enviar')));
    }).catch(() => setPodeGerenciar(false));
  }, []);

  useEffect(() => {
    const parametros = new URLSearchParams();
    if (busca) parametros.set('busca', busca);
    if (filtroRisco !== 'todos') parametros.set('risco', filtroRisco);
    if (filtroProfissional !== 'todos') parametros.set('profissional', filtroProfissional);
    if (filtroStatus !== 'todos') parametros.set('status', filtroStatus);
    if (apenasSemProximaConsulta) parametros.set('semRetorno', '1');
    if (pagina > 1) parametros.set('pagina', String(pagina));
    const query = parametros.toString();
    router.replace((query ? `${pathname}?${query}` : pathname) as Route, { scroll: false });
  }, [apenasSemProximaConsulta, busca, filtroProfissional, filtroRisco, filtroStatus, pagina, pathname, router]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setFalhaCarregamento(null);
    try {
      const [pacientes, profissionaisResposta] = await Promise.all([
        listarPacientes({ pagina, limite, busca: busca || undefined, risco: filtroRisco === 'todos' ? undefined : filtroRisco, profissionalId: filtroProfissional === 'todos' ? undefined : filtroProfissional, status: filtroStatus === 'todos' ? undefined : filtroStatus, semProximaConsulta: apenasSemProximaConsulta, categoria: filtroCategoria, origem: filtroOrigem, tag: filtroTag }),
        listarProfissionais({ limite: 100 })
      ]);
      setDados(pacientes);
      setSelecionados((atuais) => atuais.filter((id) => pacientes.itens.some((paciente) => paciente.id === id)));
      setProfissionais(profissionaisResposta.itens);
    } catch (erroAtual) {
      setFalhaCarregamento(classificarFalhaInterface(erroAtual, 'Não foi possível carregar os pacientes.'));
    } finally {
      setCarregando(false);
    }
  }, [apenasSemProximaConsulta, busca, filtroCategoria, filtroOrigem, filtroTag, filtroProfissional, filtroRisco, filtroStatus, pagina, setSelecionados]);

  useEffect(() => {
    const atraso = window.setTimeout(() => void carregar(), 300);
    return () => window.clearTimeout(atraso);
  }, [carregar]);

  function aplicarVisao(visao: 'todos' | 'prioridade' | 'sem-retorno') {
    setBusca('');
    setFiltroCategoria(''); setFiltroOrigem(''); setFiltroTag('');
    setFiltroRisco(visao === 'prioridade' ? 'alto' : 'todos');
    setFiltroStatus('todos');
    setFiltroProfissional('todos');
    setApenasSemProximaConsulta(visao === 'sem-retorno');
    setPagina(1);
  }

  function aplicarFiltrosSalvos(criterios: CriteriosFiltroSalvoPaciente) {
    setBusca('');
    setFiltroCategoria(''); setFiltroOrigem(''); setFiltroTag('');
    setFiltroRisco(criterios.risco ?? 'todos');
    setFiltroProfissional(criterios.profissionalId ?? 'todos');
    setFiltroStatus(criterios.status ?? 'todos');
    setApenasSemProximaConsulta(Boolean(criterios.semProximaConsulta));
    setPagina(1);
  }

  async function confirmarArquivar() {
    if (!pacienteParaArquivar) return;
    const paciente = pacienteParaArquivar;
    setArquivandoId(paciente.id);
    setFalhaAcao(null);
    try {
      await arquivarPaciente(paciente.id);
      await carregar();
      setSucesso('Paciente arquivado.');
      setUltimoArquivado(paciente);
      setPacienteParaArquivar(null);
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível arquivar o paciente.'));
    } finally {
      setArquivandoId(null);
    }
  }

  async function carregarLixeira() {
    setCarregandoLixeira(true);
    setFalhaAcao(null);
    try {
      const resposta = await listarPacientesArquivados({ limite: ARQUIVADOS_POR_PAGINA });
      setArquivados(resposta.itens);
      setTotalArquivados(resposta.total);
      setErroMaisArquivados(null);
      setLixeiraAberta(true);
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível carregar a lixeira de pacientes.'));
    } finally {
      setCarregandoLixeira(false);
    }
  }

  /** `todos`: a busca por nome só vale se percorrer a lixeira inteira. */
  async function carregarMaisArquivados(todos: boolean) {
    setCarregandoMaisArquivados(true);
    setErroMaisArquivados(null);
    let lista = arquivados;
    let total = totalArquivados;
    try {
      do {
        // Quem foi restaurado encurta a lista: a página sai do que já está na tela, e o repetido é descartado.
        const resposta = await listarPacientesArquivados({ pagina: Math.floor(lista.length / ARQUIVADOS_POR_PAGINA) + 1, limite: ARQUIVADOS_POR_PAGINA });
        const conhecidos = new Set(lista.map((item) => item.id));
        const novos = resposta.itens.filter((item) => !conhecidos.has(item.id));
        lista = [...lista, ...novos];
        // Página sem ninguém novo: não há mais o que buscar, mesmo que a contagem do servidor tenha mudado.
        total = novos.length ? resposta.total : lista.length;
        setArquivados(lista);
        setTotalArquivados(total);
      } while (todos && lista.length < total);
    } catch (erroAtual) {
      setErroMaisArquivados(classificarFalhaInterface(erroAtual, 'Não foi possível carregar o restante da lixeira.').mensagem);
    } finally {
      setCarregandoMaisArquivados(false);
    }
  }

  async function restaurar(paciente: PacienteResumo) {
    setRestaurandoId(paciente.id);
    setFalhaAcao(null);
    try {
      await restaurarPaciente(paciente.id);
      setArquivados((atuais) => atuais.filter((item) => item.id !== paciente.id));
      setTotalArquivados((atual) => Math.max(0, atual - 1));
      setUltimoArquivado((atual) => atual?.id === paciente.id ? null : atual);
      await carregar();
      setSucesso(`${paciente.nome} foi restaurado.`);
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível restaurar o paciente.'));
    } finally {
      setRestaurandoId(null);
    }
  }

  // No celular o botão fica longe do topo: sem isto, o link aparece fora da tela.
  useEffect(() => {
    if (linkConvite) linkConviteRef.current?.scrollIntoView({ block: 'center' });
  }, [linkConvite]);

  async function convidar(paciente: PacienteResumo) {
    const emailPadrao = paciente.contato?.includes('@') ? paciente.contato : '';
    const email = await pedirTexto({
      titulo: `Convidar ${paciente.nome} para o portal`,
      mensagem: 'O convite gera um link de ativação para você enviar. Confira o endereço: ele será o acesso da pessoa ao portal.',
      rotuloCampo: 'E-mail',
      tipo: 'email',
      valorInicial: emailPadrao,
      tamanhoMaximo: 180,
      rotuloConfirmar: 'Criar convite',
      variante: 'primario'
    });
    if (!email) return;
    setConvidandoId(paciente.id);
    setFalhaAcao(null);
    setLinkConvite(null);
    try {
      const convite = await criarConvitePaciente(paciente.id, email);
      setLinkConvite(convite.linkAtivacao);
      setSucesso(await copiarParaAreaDeTransferencia(convite.linkAtivacao)
        ? 'Convite criado e link copiado para a área de transferência.'
        : 'Convite criado. Use o link exibido abaixo.');
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível criar o convite.'));
    } finally {
      setConvidandoId(null);
    }
  }

  const valoresOrdenacao = useMemo(() => ({
    nome: (paciente: PacienteResumo) => paciente.nome,
    responsavel: (paciente: PacienteResumo) => nomeProfissional(profissionais, paciente.profissionalResponsavelId),
    situacao: (paciente: PacienteResumo) => statusRotulo(paciente.statusAdesao),
    prioridade: (paciente: PacienteResumo) => paciente.prioridadeAcompanhamento ? { baixa: 1, media: 2, alta: 3 }[paciente.prioridadeAcompanhamento.faixa] : null,
    ultimaConsulta: (paciente: PacienteResumo) => paciente.ultimaConsultaConcluidaEm
  }), [profissionais]);
  const { ordenados: pacientes, ordem, alternar: alternarOrdem } = useOrdenacao(dados?.itens ?? SEM_PACIENTES, valoresOrdenacao);

  useEffect(() => { guardarFilaDeFichas(usuarioSessao, pacientes); }, [usuarioSessao, pacientes]);

  if (!dados && !falhaCarregamento) return <EsqueletoPagina rotulo="Carregando pacientes" />;
  if (!dados && falhaCarregamento?.tipo === 'permissao') return <EstadoPermissaoNegada />;
  if (!dados && falhaCarregamento) return <EstadoFalha titulo="Não foi possível carregar os pacientes" descricao={falhaCarregamento.mensagem} aoTentarNovamente={falhaCarregamento.recuperavel ? () => void carregar() : undefined} tentando={carregando} />;

  const podeSelecionar = podeEnviarMaterial || podeEnviarFormulario || (podeContatarRetorno && apenasSemProximaConsulta);
  const totalPaginas = Math.max(1, Math.ceil((dados?.total ?? 0) / limite));
  const falhaVisivel = falhaAcao ?? falhaCarregamento;

  return (
    <section className="grid gap-4">
      {dialogos}
      <Cartao><CartaoConteudo className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div><h2 className="text-base font-semibold">Lista de pacientes</h2><p className="mt-1 text-sm text-texto-suave">{dados?.total ?? 0} registros encontrados</p></div>
        <FaixaAcoes rotulo="Ações da lista de pacientes">
          <Botao onClick={carregar} disabled={carregando}><RefreshCcw size={16} />{carregando ? 'Atualizando' : 'Atualizar'}</Botao>
          {podeGerenciar ? <Botao type="button" onClick={() => setModalImportacaoAberto(true)}><Upload size={16} />Importar CSV</Botao> : null}
          <Botao type="button" onClick={() => void carregarLixeira()} disabled={carregandoLixeira}><ArchiveRestore size={16} />{carregandoLixeira ? 'Carregando' : 'Lixeira'}</Botao>
          {filtrosProtegidosAtivos
            ? <Botao type="button" disabled title="Limpe os filtros protegidos para exportar"> <Download size={16} />Exportar CSV</Botao>
            : <a href={urlExportacao} className={classesBotao()}><Download size={16} />Exportar CSV</a>}
          {podeGerenciar ? <Link href="/pacientes/novo" className={classesBotao({ variante: 'primario' })}><Plus size={16} />Novo paciente</Link> : null}
        </FaixaAcoes>
      </CartaoConteudo></Cartao>

      <FiltrosPacientes busca={busca} risco={filtroRisco} profissional={filtroProfissional} status={filtroStatus} categoria={filtroCategoria} origem={filtroOrigem} tag={filtroTag} semProximaConsulta={apenasSemProximaConsulta} profissionais={profissionais} total={dados?.total ?? 0} podeGerenciar={podeGerenciar} aoAlterarBusca={(valor) => { setBusca(valor); setPagina(1); }} aoAlterarRisco={(valor) => { setFiltroRisco(valor); setApenasSemProximaConsulta(false); setPagina(1); }} aoAlterarProfissional={(valor) => { setFiltroProfissional(valor); setApenasSemProximaConsulta(false); setPagina(1); }} aoAlterarStatus={(valor) => { setFiltroStatus(valor); setApenasSemProximaConsulta(false); setPagina(1); }} aoAlterarCategoria={(valor) => { setFiltroCategoria(valor); setPagina(1); }} aoAlterarOrigem={(valor) => { setFiltroOrigem(valor); setPagina(1); }} aoAlterarTag={(valor) => { setFiltroTag(valor); setPagina(1); }} aoAplicarVisao={aplicarVisao} aoAplicarFiltrosSalvos={aplicarFiltrosSalvos} />

      {podeSelecionar ? <div className="grid gap-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" aria-label="Selecionar todos os pacientes desta página" checked={pacientes.length > 0 && pacientes.every((paciente) => selecionados.includes(paciente.id))} onChange={(evento) => setSelecionados(evento.target.checked ? pacientes.map((paciente) => paciente.id) : [])} disabled={!pacientes.length} />Selecionar página atual</label>
        <AcoesMassaPacientes pacienteIds={selecionados} podeEnviarMaterial={podeEnviarMaterial} podeEnviarFormulario={podeEnviarFormulario} aoConcluir={() => setSelecionados([])} />
        {podeContatarRetorno && apenasSemProximaConsulta ? <RetornosEmLote pacientes={pacientes.filter((paciente) => selecionados.includes(paciente.id))} aoConcluir={() => { void carregar(); }} /> : null}
      </div> : null}

      {falhaVisivel ? <AvisoRegiao><Aviso variante="erro" mensagem={falhaVisivel.mensagem} aoFechar={() => { setFalhaAcao(null); setFalhaCarregamento(null); }} /></AvisoRegiao> : null}
      {sucesso ? <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sucesso-borda bg-sucesso-suave px-4 py-3 text-sm text-sucesso-forte"><CheckCircle2 size={16} aria-hidden="true" /><span role="status" className="flex-1">{sucesso}</span>{ultimoArquivado && podeGerenciar ? <Botao type="button" tamanho="sm" variante="fantasma" onClick={() => void restaurar(ultimoArquivado)} carregando={restaurandoId === ultimoArquivado.id}><ArchiveRestore size={14} />Desfazer</Botao> : null}</div> : null}
      {linkConvite ? <Cartao ref={linkConviteRef}><CartaoConteudo className="text-sm text-texto-suave"><p className="font-medium text-tinta">Link de primeiro acesso</p><p className="mt-1 break-all">{linkConvite}</p></CartaoConteudo></Cartao> : null}

      {ordem && totalPaginas > 1 ? <p role="status" className="hidden text-xs text-texto-suave lg:block">A ordem vale só para os {pacientes.length} pacientes desta página.</p> : null}
      <Tabela className="hidden lg:block"><TabelaConteudo larguraMinima="840px"><TabelaCabecalho densidade="compacta" className="grid-cols-[1.2fr_0.9fr_0.7fr_0.65fr_0.85fr_0.95fr_196px]"><TituloOrdenavel coluna="nome" ordem={ordem} aoAlternar={alternarOrdem}>Paciente</TituloOrdenavel><TituloOrdenavel coluna="responsavel" ordem={ordem} aoAlternar={alternarOrdem}>Responsável</TituloOrdenavel><TituloOrdenavel coluna="situacao" ordem={ordem} aoAlternar={alternarOrdem}>Situação</TituloOrdenavel><TituloOrdenavel coluna="prioridade" ordem={ordem} aoAlternar={alternarOrdem}>Prioridade</TituloOrdenavel><TituloOrdenavel coluna="ultimaConsulta" ordem={ordem} aoAlternar={alternarOrdem}>Última consulta</TituloOrdenavel><span>Próxima ação</span><span>Ações</span></TabelaCabecalho><TabelaLinhas>
        {pacientes.length ? pacientes.map((paciente) => (
          <TabelaLinha data-testid="linha-paciente" densidade="compacta" key={paciente.id} className="grid-cols-[1.2fr_0.9fr_0.7fr_0.65fr_0.85fr_0.95fr_196px] items-center hover:bg-superficie-hover">
            <div className="min-w-0"><div className="flex items-center gap-2">{podeSelecionar ? <input type="checkbox" aria-label={`Selecionar ${paciente.nome}`} checked={selecionados.includes(paciente.id)} onChange={(evento) => setSelecionados((atuais) => evento.target.checked ? [...atuais, paciente.id] : atuais.filter((id) => id !== paciente.id))} /> : null}<HeartPulse size={16} className="shrink-0 text-primaria" /><Link href={`/pacientes/${paciente.id}` as Route} className="truncate font-semibold hover:underline">{paciente.nome}</Link></div><p className="mt-1 truncate text-xs text-texto-suave">{paciente.contato ?? paciente.id} · Nasc. {formatarData(paciente.dataNascimento)}</p></div>
            <span className="break-all text-xs text-texto-suave">{nomeProfissional(profissionais, paciente.profissionalResponsavelId)}</span>
            <Etiqueta className={statusClasse(paciente.statusAdesao)}>{statusRotulo(paciente.statusAdesao)}</Etiqueta>
            <Etiqueta variante={variantePrioridade(paciente)}>{rotuloPrioridade(paciente)}</Etiqueta>
            <span className="text-xs text-texto-suave">{formatarData(paciente.ultimaConsultaConcluidaEm)}</span><span className="text-xs font-medium text-tinta">{proximaAcao(paciente)}</span>
            <div data-testid="acoes-paciente" className="flex justify-end gap-1">
              <Link href={`/pacientes/${paciente.id}` as Route} className={classesBotao({ variante: 'fantasma', className: 'w-11 px-0' })} aria-label="Abrir prontuário" title="Abrir prontuário"><FileText size={16} /></Link>
              {podeGerenciar ? <><Botao type="button" variante="fantasma" className="w-11 px-0" onClick={() => void convidar(paciente)} disabled={Boolean(paciente.usuarioId) || convidandoId === paciente.id} aria-label="Convidar paciente" title={paciente.usuarioId ? 'Paciente já possui acesso' : 'Convidar paciente'}><KeyRound size={16} /></Botao><Link href={`/pacientes/${paciente.id}/editar` as Route} className={classesBotao({ variante: 'fantasma', className: 'w-11 px-0' })} aria-label={`Editar ${paciente.nome}`}><Edit3 size={16} /></Link><Botao type="button" variante="fantasma" className="w-11 px-0" onClick={() => setPacienteParaArquivar(paciente)} disabled={arquivandoId === paciente.id} aria-label={`Arquivar ${paciente.nome}`}><Trash2 size={16} /></Botao></> : null}
            </div>
          </TabelaLinha>
        )) : <TabelaVazia mensagem="Nenhum paciente encontrado com estes filtros." />}
      </TabelaLinhas></TabelaConteudo></Tabela>

      <div className="grid gap-3 lg:hidden">{pacientes.map((paciente) => <Cartao key={paciente.id}><CartaoConteudo className="grid grid-cols-1 gap-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0">{podeSelecionar ? <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={selecionados.includes(paciente.id)} onChange={(evento) => setSelecionados((atuais) => evento.target.checked ? [...atuais, paciente.id] : atuais.filter((id) => id !== paciente.id))} />Selecionar {paciente.nome}</label> : null}<Link href={`/pacientes/${paciente.id}` as Route} className="font-semibold text-tinta hover:underline">{paciente.nome}</Link><p className="mt-1 truncate text-xs text-texto-suave">{paciente.contato ?? paciente.id}</p></div><Etiqueta variante={variantePrioridade(paciente)}>{rotuloPrioridade(paciente)}</Etiqueta></div><div className="grid grid-cols-2 gap-2 text-xs text-texto-suave"><span>Responsável<br /><strong className="text-tinta">{nomeProfissional(profissionais, paciente.profissionalResponsavelId)}</strong></span><span>Última consulta<br /><strong className="text-tinta">{formatarData(paciente.ultimaConsultaConcluidaEm)}</strong></span><span className="col-span-2">Próxima ação<br /><strong className="text-tinta">{proximaAcao(paciente)}</strong></span></div><div className="flex flex-wrap gap-1"><Link href={`/pacientes/${paciente.id}` as Route} className="inline-flex min-h-11 items-center px-3 text-sm font-medium text-tinta hover:bg-superficie-hover">Abrir prontuário</Link>{podeGerenciar ? <>{!paciente.usuarioId ? <Botao type="button" variante="fantasma" onClick={() => void convidar(paciente)} disabled={convidandoId === paciente.id} aria-label={`Convidar ${paciente.nome} para o portal`}><KeyRound size={16} />Convidar</Botao> : null}<Link href={`/pacientes/${paciente.id}/editar` as Route} className={classesBotao({ variante: 'fantasma' })} aria-label={`Editar ${paciente.nome}`}><Edit3 size={16} /></Link><Botao type="button" variante="fantasma" onClick={() => setPacienteParaArquivar(paciente)} aria-label={`Arquivar ${paciente.nome}`}><Trash2 size={16} /></Botao></> : null}</div></CartaoConteudo></Cartao>)}{!pacientes.length ? <p className="px-1 py-6 text-sm text-texto-suave">Nenhum paciente encontrado com estes filtros.</p> : null}</div>

      <nav className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between" aria-label="Paginação de pacientes"><p className="text-sm text-texto-suave" aria-live="polite">Página {pagina} de {totalPaginas} | {dados?.total ?? 0} pacientes</p><div className="flex gap-2"><Botao type="button" variante="secundario" onClick={() => setPagina((atual) => Math.max(1, atual - 1))} disabled={pagina <= 1 || carregando}>Anterior</Botao><Botao type="button" variante="secundario" onClick={() => setPagina((atual) => Math.min(totalPaginas, atual + 1))} disabled={pagina >= totalPaginas || carregando}>Próxima</Botao></div></nav>

      <ImportacaoPacientes aberto={modalImportacaoAberto} profissionais={profissionais} aoFechar={() => setModalImportacaoAberto(false)} aoConcluir={() => { setModalImportacaoAberto(false); void carregar(); }} />
      <LixeiraPacientes aberta={lixeiraAberta} pacientes={arquivados} total={totalArquivados} carregandoMais={carregandoMaisArquivados} erro={erroMaisArquivados} aoCarregarMais={(todos) => void carregarMaisArquivados(todos)} podeGerenciar={podeGerenciar} restaurandoId={restaurandoId} aoFechar={() => setLixeiraAberta(false)} aoRestaurar={(paciente) => void restaurar(paciente)} aoExportar={podeExportar ? (paciente) => { setLixeiraAberta(false); setPacienteParaExportar(paciente); } : undefined} />
      <DialogoExportarFicha paciente={pacienteParaExportar} aoFechar={() => setPacienteParaExportar(null)} aoConcluir={(mensagem) => { setUltimoArquivado(null); setSucesso(mensagem); }} />
      <ModalConfirmacao aberto={pacienteParaArquivar !== null} titulo="Arquivar paciente" mensagem={pacienteParaArquivar ? `Arquivar o paciente ${pacienteParaArquivar.nome}?` : ''} rotuloConfirmar="Arquivar" confirmando={Boolean(arquivandoId)} aoConfirmar={() => void confirmarArquivar()} aoCancelar={() => setPacienteParaArquivar(null)} />
    </section>
  );
}
