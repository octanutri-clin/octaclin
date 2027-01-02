'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  EyeOff,
  MessageSquareWarning,
  RefreshCcw,
  UserRoundPlus,
  XCircle
} from 'lucide-react';
import { obterSessao, type SessaoPublica } from '@/lib/auth-api';
import { PendenciasRestricoesCarteira } from '@/components/dashboard/pendencias-restricoes-carteira';
import { INTERVALO_ATUALIZACAO_PAINEL_MS, useAtualizacaoPeriodica } from '@/lib/hooks';
import { listarProfissionais, type ProfissionalResumo } from '@/lib/cadastros-api';
import {
  carregarResumoDashboardClinico,
  concluirTarefaDashboardClinico,
  ocultarAlertaDashboardClinico,
  registrarDesfechoDashboardClinico,
  type PeriodoDashboardClinico,
  type ResumoDashboardClinicoApi,
  type StatusConsultaClinica
} from '@/lib/dashboard-api';
import { Botao, classesBotao } from '@/components/ui/botao';
import { Selecao } from '@/components/ui/campo';
import { AlertaOperacional, Aviso, AvisoRegiao, BarraCarregamento, EstadoVazio } from '@/components/ui/feedback';
import { Metrica } from '@/components/ui/metrica';
import { ModalConfirmacao } from '@/components/ui/modal';
import { DecisaoReagendamentoAposFalta } from '@/components/agenda/decisao-reagendamento-apos-falta';
import { AniversariantesSemana } from './aniversariantes-semana';
import { GuiaConfiguracaoClinica } from './guia-configuracao-clinica';
import { mensagemErro, mensagemErroAcao } from '@/lib/erros-interface';

const periodos: { valor: PeriodoDashboardClinico; rotulo: string }[] = [
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'sete_dias', rotulo: '7 dias' },
  { valor: 'trinta_dias', rotulo: '30 dias' }
];

function formatarDataHora(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(data);
}

function formatarDataClinica(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' }).format(data);
}

function nomeStatusConsulta(status: StatusConsultaClinica) {
  return { agendada: 'Agendada', reagendada: 'Reagendada', concluida: 'Concluída', falta: 'Falta', cancelada: 'Cancelada' }[status];
}

function estadoContatoAposFalta(estado: string, motivo?: string) {
  if (estado === 'pendente') return 'Aguardando decisão';
  if (estado === 'aprovado') return motivo === 'configuracao_indisponivel'
    ? 'Aprovado; configure um canal e modelo específico para enviar'
    : 'Aprovado; aguardando janela de envio';
  if (estado === 'reprovado') return 'Contato reprovado';
  if (estado === 'enfileirado') return 'Mensagem criada; acompanhe o resultado em Comunicações';
  if (estado === 'suprimido') return 'Contato suprimido';
  return 'Prazo encerrado; reagende manualmente';
}

function nomeAlerta(tipo: string) {
  return {
    sem_retorno_risco_alto: 'Paciente de alta prioridade sem retorno',
    tarefa_vencida: 'Tarefa vencida',
    conduta_vencida: 'Conduta terapêutica vencida',
    conduta_vencendo: 'Conduta terapêutica próxima do vencimento',
    atendimento_proximo: 'Atendimento próximo',
    formulario_pendente: 'Formulário pendente',
    solicitacao_pendente: 'Solicitação pendente',
    comunicacao_alerta: 'Comunicação requer atenção'
  }[tipo] ?? 'Alerta clínico';
}

function podeAgir(sessao: SessaoPublica | null, permissao: string) {
  return Boolean(sessao?.permissoes.includes(permissao));
}

function LinkAcao({ href, children }: { href: Route; children: React.ReactNode }) {
  return <Link href={href} className={classesBotao()}>{children}</Link>;
}

function CabecalhoFila({ titulo, detalhe, children }: { titulo: string; detalhe: string; children?: React.ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-semibold text-tinta">{titulo}</h3><p className="text-sm text-texto-suave">{detalhe}</p></div>{children}</div>;
}

export function PainelDashboard() {
  const parametros = useSearchParams();
  const [sessao, setSessao] = useState<SessaoPublica | null>(null);
  const [profissionais, setProfissionais] = useState<ProfissionalResumo[]>([]);
  const [periodo, setPeriodo] = useState<PeriodoDashboardClinico>('hoje');
  const [profissionalId, setProfissionalId] = useState('');
  const [dados, setDados] = useState<ResumoDashboardClinicoApi | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [processando, setProcessando] = useState<string | null>(null);
  const [confirmacaoPendente, setConfirmacaoPendente] = useState<
    { chave: string; mensagem: string; acao: () => Promise<unknown>; confirmar: string } | null
  >(null);
  const [reagendamentoPendente, setReagendamentoPendente] = useState<{ consultaId: string; pacienteNome?: string } | null>(null);
  const sequenciaRequisicao = useRef(0);
  const controladorRequisicao = useRef<AbortController | null>(null);

  const superAdmin = sessao?.papel === 'SuperAdmin';
  const profissional = sessao?.papel === 'Professional';
  const podeContexto = superAdmin && podeAgir(sessao, 'profissionais.ler');

  useEffect(() => {
    let ativo = true;
    void obterSessao().then(async (sessaoAtual) => {
      if (!ativo) return;
      setSessao(sessaoAtual);
      if (sessaoAtual?.papel === 'SuperAdmin' && sessaoAtual.permissoes.includes('profissionais.ler')) {
        const resposta = await listarProfissionais();
        if (ativo) setProfissionais(resposta.itens);
      }
    }).catch(() => ativo && setSessao(null));
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    if (superAdmin) {
      setDados(null);
      setProfissionalId(parametros.get('profissionalId') ?? '');
    }
  }, [parametros, superAdmin]);

  // `silencioso` e a atualizacao automatica da Fase 210: recarrega sem esvaziar
  // o painel nem pintar erro, senao a tela piscaria a cada intervalo e uma falha
  // de rede transitoria viraria alarme no meio do atendimento.
  const carregar = useCallback(async (silencioso = false) => {
    if (sessao && !superAdmin && !profissional) {
      setCarregando(false);
      setErro('Seu perfil não possui acesso ao painel clínico.');
      return;
    }
    controladorRequisicao.current?.abort();
    const controlador = new AbortController();
    controladorRequisicao.current = controlador;
    const sequencia = ++sequenciaRequisicao.current;
    if (!silencioso) {
      setDados(null);
      setCarregando(true);
      setErro(null);
    }
    try {
      const novosDados = await carregarResumoDashboardClinico({
        periodo,
        profissionalId: superAdmin ? profissionalId || undefined : undefined,
        signal: controlador.signal
      });
      if (sequencia === sequenciaRequisicao.current) {
        setDados(novosDados);
        if (silencioso) setErro(null);
      }
    } catch (erroAtual) {
      if (silencioso || controlador.signal.aborted || sequencia !== sequenciaRequisicao.current) return;
      setErro(mensagemErro(erroAtual, 'Falha ao carregar o painel clínico.'));
    } finally {
      if (!silencioso && sequencia === sequenciaRequisicao.current) setCarregando(false);
    }
  }, [periodo, profissional, profissionalId, sessao, superAdmin]);

  useEffect(() => {
    if (sessao !== null) void carregar();
    return () => controladorRequisicao.current?.abort();
  }, [carregar, sessao]);

  const recarregarEmSegundoPlano = useCallback(() => {
    if (sessao !== null) void carregar(true);
  }, [carregar, sessao]);

  useAtualizacaoPeriodica(recarregarEmSegundoPlano, INTERVALO_ATUALIZACAO_PAINEL_MS);

  const podeConcluirTarefa = podeAgir(sessao, 'pacientes.gerenciar');
  const podeRevisarFormulario = podeAgir(sessao, 'questionarios.gerenciar');
  const podeRegistrarDesfecho = podeAgir(sessao, 'agenda.consultas.criar');
  const retornoUrl = (pacienteId: string, responsavelId: string) => `/agenda?pacienteId=${encodeURIComponent(pacienteId)}&profissionalId=${encodeURIComponent(responsavelId)}` as Route;
  const contextoSelecionado = useMemo(() => profissionais.find((item) => item.id === profissionalId), [profissionais, profissionalId]);
  const pendenciasReagendamento = dados?.pendenciasReagendamento ?? [];

  function trocarPeriodo(novoPeriodo: PeriodoDashboardClinico) {
    setDados(null);
    setSucesso(null);
    setPeriodo(novoPeriodo);
  }

  function trocarProfissional(novoProfissionalId: string) {
    controladorRequisicao.current?.abort();
    setDados(null);
    setSucesso(null);
    setProfissionalId(novoProfissionalId);
  }

  async function executarAcao(chave: string, mensagem: string, acao: () => Promise<unknown>) {
    setProcessando(chave);
    setErro(null);
    setSucesso(null);
    try {
      await acao();
      setSucesso(mensagem);
      await carregar();
    } catch (erroAtual) {
      setErro(mensagemErroAcao(erroAtual, 'Falha ao executar a ação.'));
    } finally {
      setProcessando(null);
    }
  }

  async function executar(chave: string, mensagem: string, acao: () => Promise<unknown>, confirmar?: string) {
    if (confirmar) {
      setConfirmacaoPendente({ chave, mensagem, acao, confirmar });
      return;
    }
    await executarAcao(chave, mensagem, acao);
  }

  if (carregando && !dados && sessao === null) return <BarraCarregamento visivel rotulo="Carregando painel clínico" />;

  return <div className="grid gap-4">
    <section className="flex flex-col gap-3 border-b border-linha pb-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0"><h2 className="text-lg font-semibold text-tinta">Painel clínico</h2><p className="text-sm text-texto-suave">Prioridades diárias, pendências e próximos atendimentos.</p></div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex rounded-md border border-linha p-1" aria-label="Período do painel clínico">{periodos.map((item) => <button key={item.valor} type="button" onClick={() => trocarPeriodo(item.valor)} className={`min-h-11 rounded px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria ${periodo === item.valor ? 'bg-primaria text-white' : 'text-tinta hover:bg-superficie-hover'}`}>{item.rotulo}</button>)}</div>
        {podeContexto ? <label className="grid min-w-52 gap-1 text-xs font-semibold text-texto-suave">Profissional em contexto<Selecao aria-label="Profissional em contexto" value={profissionalId} onChange={(evento) => trocarProfissional(evento.target.value)}><option value="">Selecionar profissional</option>{profissionais.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}</Selecao></label> : null}
      </div>
    </section>

    {profissional && sessao?.tenantSlug ? <GuiaConfiguracaoClinica tenantSlug={sessao.tenantSlug} /> : null}

    {superAdmin ? <AlertaOperacional mensagem={profissionalId ? `Você está acompanhando o painel de ${contextoSelecionado?.nome ?? dados?.contexto.profissionalNome ?? 'outro profissional'}. Ações serão registradas em auditoria.` : 'Selecione um profissional para acessar o contexto clínico. Apenas SuperAdmin pode trocar este contexto.'} /> : null}
    {erro ? <div className="grid gap-3"><AlertaOperacional mensagem={erro} /><Botao type="button" onClick={() => void carregar()}><RefreshCcw size={16} />Tentar novamente</Botao></div> : null}
    {sucesso ? (
      <AvisoRegiao>
        <Aviso variante="sucesso" mensagem={sucesso} aoFechar={() => setSucesso(null)} />
      </AvisoRegiao>
    ) : null}
    {carregando && !dados ? <BarraCarregamento visivel rotulo="Atualizando painel clínico" /> : null}
    {dados?.selecaoObrigatoria ? <EstadoVazio titulo="Selecione um profissional" descricao="O painel clínico requer um contexto profissional explícito." /> : null}
    {dados && !dados.selecaoObrigatoria ? <>
      <section aria-labelledby="agora" className="grid gap-4">
        <h2 id="agora" className="text-lg font-semibold text-tinta">Agora</h2>
        <div className="border-y border-linha py-4"><CabecalhoFila titulo="Fila de prioridade" detalhe="Alertas operacionais ordenados por prioridade." />{dados.alertas.length ? <div className="grid gap-2">{dados.alertas.map((alerta) => <div key={alerta.id} className="flex min-w-0 items-center justify-between gap-3 border-l-4 border-alerta bg-alerta-suave px-3 py-2"><div className="min-w-0"><p className="truncate text-sm font-semibold text-tinta">{nomeAlerta(alerta.tipo)}</p><p className="text-xs text-texto-suave">{alerta.tipo === 'conduta_vencendo' ? 'Vence em ' : alerta.tipo === 'conduta_vencida' ? 'Venceu em ' : 'Registrado em '}{alerta.tipo === 'conduta_vencendo' || alerta.tipo === 'conduta_vencida' ? formatarDataClinica(alerta.ocorridoEm) : formatarDataHora(alerta.ocorridoEm)}</p></div><div className="flex shrink-0 items-center gap-2">{alerta.pacienteId && (alerta.tipo === 'conduta_vencendo' || alerta.tipo === 'conduta_vencida') ? <LinkAcao href={`/pacientes/${encodeURIComponent(alerta.pacienteId)}?aba=condutas_terapeuticas` as Route}>Abrir condutas</LinkAcao> : null}{alerta.ocultavel ? <button type="button" aria-label="Ocultar alerta" title="Ocultar alerta" disabled={processando === `alerta-${alerta.id}`} onClick={() => void executar(`alerta-${alerta.id}`, 'Alerta ocultado por 24 horas.', () => ocultarAlertaDashboardClinico(alerta.id), 'Ocultar este alerta por 24 horas?')} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-texto-suave hover:bg-white disabled:opacity-50"><EyeOff size={17} /></button> : null}</div></div>)}</div> : <EstadoVazio titulo="Nenhum alerta clínico" descricao="Não há alertas prioritários neste contexto." />}</div>
        <div className="min-w-0"><CabecalhoFila titulo="Próximos atendimentos" detalhe="Registre o desfecho para liberar agenda e atualizar o acompanhamento." /><div className="divide-y divide-linha border-y border-linha">{dados.atendimentos.length ? dados.atendimentos.map((item) => <div key={item.id} className="grid gap-2 py-3"><div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-tinta">{item.pacienteNome}</p><p className="text-xs text-texto-suave">{formatarDataHora(item.inicioEm)} · {nomeStatusConsulta(item.status)}</p></div><LinkAcao href={retornoUrl(item.pacienteId, item.profissionalId)}>Abrir agenda</LinkAcao></div>{(item.status === 'agendada' || item.status === 'reagendada') && podeRegistrarDesfecho ? <div className="flex flex-wrap gap-2"><Botao type="button" disabled={processando === item.id} onClick={() => void executar(item.id, 'Consulta marcada como concluída.', () => registrarDesfechoDashboardClinico(item.id, 'concluida'), 'Confirmar consulta concluída?')}><CheckCircle2 size={15} />Concluída</Botao><Botao type="button" disabled={processando === item.id} onClick={() => void executar(item.id, 'Consulta marcada como falta.', async () => { const atualizada = await registrarDesfechoDashboardClinico(item.id, 'falta'); const estado = (atualizada.payload.reagendamentoAposFalta as { estado?: string } | undefined)?.estado; if (estado === 'pendente') setReagendamentoPendente({ consultaId: item.id, pacienteNome: item.pacienteNome }); }, 'Registrar falta do paciente?')}><XCircle size={15} />Falta</Botao><Botao type="button" variante="perigo" disabled={processando === item.id} onClick={() => void executar(item.id, 'Consulta cancelada e horário liberado.', () => registrarDesfechoDashboardClinico(item.id, 'cancelada'), 'Cancelar a consulta e liberar o horário?')}><XCircle size={15} />Cancelar</Botao></div> : null}</div>) : <EstadoVazio titulo="Nenhum atendimento" descricao="Não há consultas no período selecionado." />}</div></div>
      </section>

      {podeAgir(sessao, 'pacientes.listar') ? <AniversariantesSemana key={profissionalId} profissionalId={superAdmin ? profissionalId || undefined : undefined} /> : null}

      <section aria-labelledby="proximos" className="grid gap-4">
        <h2 id="proximos" className="text-lg font-semibold text-tinta">Próximos</h2>
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="min-w-0"><CabecalhoFila titulo="Pacientes sem retorno" detalhe="30 dias sem consulta concluída, ordenados pela prioridade de acompanhamento e faltas recentes." /><div className="divide-y divide-linha border-y border-linha">{dados.semRetorno.length ? dados.semRetorno.map((item) => <div key={item.pacienteId} className="flex min-w-0 items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-tinta">{item.pacienteNome}</p><p className="text-xs text-texto-suave">{item.faixa} dias · {item.prioridadeAcompanhamento ? `Prioridade ${item.prioridadeAcompanhamento.faixa}${item.prioridadeAcompanhamento.origem === 'override' ? ' (ajuste humano)' : ''}${item.prioridadeAcompanhamento.calculadoEm ? ` · calculada em ${formatarDataHora(item.prioridadeAcompanhamento.calculadoEm)}` : ''}` : 'Prioridade aguardando apuração'} · {item.faltasRecentes ?? 0} faltas em 90 dias</p></div><LinkAcao href={retornoUrl(item.pacienteId, item.profissionalId)}>Criar retorno</LinkAcao></div>) : <EstadoVazio titulo="Retornos em dia" descricao="Nenhum paciente ativo excedeu 30 dias sem consulta concluída." />}</div></div>
          <div className="min-w-0"><CabecalhoFila titulo="Solicitações de agendamento" detalhe="Pedidos aguardando aprovação manual."><LinkAcao href="/agenda">Abrir agenda</LinkAcao></CabecalhoFila>{dados.solicitacoesPendentes.length ? <div className="divide-y divide-linha border-y border-linha">{dados.solicitacoesPendentes.map((item) => <div key={item.id} className="py-3"><p className="text-sm font-semibold text-tinta">{item.solicitanteNome}</p><p className="text-xs text-texto-suave">{formatarDataHora(item.inicioEm)} · expira em {formatarDataHora(item.expiraEm)}</p></div>)}</div> : <EstadoVazio titulo="Nenhuma solicitação pendente" descricao="Novos pedidos aparecerão aqui." />}</div>
        </div>
      </section>

      <section aria-labelledby="pendentes" className="grid gap-4">
        <h2 id="pendentes" className="text-lg font-semibold text-tinta">Pendentes</h2>
        {profissional ? <PendenciasRestricoesCarteira /> : null}
        <div className="border-y border-linha py-4">
          <CabecalhoFila titulo="Contatos após falta" detalhe="Aprovação humana necessária antes de oferecer novo horário. Sem disparo retroativo." />
          {pendenciasReagendamento.length ? <div className="divide-y divide-linha">{pendenciasReagendamento.map((item) => <div key={item.consultaId} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-tinta">{item.pacienteNome}</p><p className="text-xs text-texto-suave">Falta em {formatarDataHora(item.faltaEm)} · {item.faltasRecentes} faltas em 90 dias · {estadoContatoAposFalta(item.estado, item.motivo)}</p></div>{item.estado === 'pendente' && podeRegistrarDesfecho ? <Botao type="button" onClick={() => setReagendamentoPendente({ consultaId: item.consultaId, pacienteNome: item.pacienteNome })}>Decidir contato</Botao> : null}</div>)}</div> : <EstadoVazio titulo="Nenhum contato pendente" descricao="Não há faltas recentes com fluxo de contato." />}
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="min-w-0"><CabecalhoFila titulo="Tarefas vencidas" detalhe="Ações clínicas que exigem tratamento." />{dados.tarefasVencidas.length ? <div className="divide-y divide-linha border-y border-linha">{dados.tarefasVencidas.map((item) => <div key={item.id} className="flex min-w-0 items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-tinta">{item.titulo}</p><p className="truncate text-xs text-texto-suave">{item.pacienteNome} · {item.prioridade} · Venceu em {formatarDataHora(item.vencimentoEm)}</p></div>{podeConcluirTarefa ? <Botao type="button" disabled={processando === `tarefa-${item.id}`} onClick={() => void executar(`tarefa-${item.id}`, 'Tarefa concluída.', () => concluirTarefaDashboardClinico(item.pacienteId, item.id), 'Concluir esta tarefa?')}><CheckCircle2 size={15} />Concluir tarefa</Botao> : null}</div>)}</div> : <EstadoVazio titulo="Nenhuma tarefa vencida" descricao="A rotina de acompanhamento está em dia." />}</div>
          <div className="min-w-0"><CabecalhoFila titulo="Formulários pendentes" detalhe="Respostas que precisam de revisão clínica.">{podeRevisarFormulario ? <LinkAcao href="/questionarios/revisoes">Ver fila completa</LinkAcao> : null}</CabecalhoFila>{dados.formulariosPendentes.length ? <div className="divide-y divide-linha border-y border-linha">{dados.formulariosPendentes.map((item) => <div key={item.id} className="flex min-w-0 items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-tinta">Formulário de {item.pacienteNome}</p><p className="text-xs text-texto-suave">Respondido em {item.respondidoEm ? formatarDataHora(item.respondidoEm) : 'data indisponível'}</p></div>{podeRevisarFormulario ? <LinkAcao href={`/questionarios/revisoes?envio=${encodeURIComponent(item.id)}`}>Abrir resposta</LinkAcao> : null}</div>)}</div> : <EstadoVazio titulo="Nenhum formulário pendente" descricao="Não há respostas aguardando revisão." />}</div>
        </div>
        <div className="min-w-0"><CabecalhoFila titulo="Comunicações em alerta" detalhe="Somente o status operacional e exibido neste painel."><LinkAcao href="/comunicacoes">Abrir comunicações</LinkAcao></CabecalhoFila>{dados.comunicacoes.length ? <div className="divide-y divide-linha border-y border-linha">{dados.comunicacoes.map((item) => <div key={item.id} className="py-3"><p className="truncate text-sm font-semibold text-tinta">{item.pacienteNome}</p><p className="text-xs text-texto-suave">Situação {item.status} · {formatarDataHora(item.criadoEm)}</p></div>)}</div> : <EstadoVazio titulo="Comunicações em dia" descricao="Não há comunicações que demandem atenção." />}</div>
      </section>

      <section aria-labelledby="hoje-em-foco" className="grid gap-3 border-t border-linha pt-4">
        <div><h2 id="hoje-em-foco" className="text-base font-semibold text-tinta">Hoje em foco</h2><p className="mt-1 text-sm text-texto-suave">Indicadores para organizar a rotina clínica.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <Metrica rotulo="Hoje" valor={dados.indicadores.consultasHoje} delta={{ valor: `${dados.indicadores.proximas} próximas`, tipo: 'neutro' }} icone={<CalendarDays size={18} />} />
        <Metrica rotulo="Desfechos do período" valor={dados.indicadores.concluidas} delta={{ valor: `${dados.indicadores.faltas} faltas, ${dados.indicadores.canceladas} canceladas, ${dados.indicadores.reagendadas} reagendadas`, tipo: 'neutro' }} icone={<CheckCircle2 size={18} />} />
        <Metrica rotulo="Sem retorno" valor={dados.indicadores.semRetorno30} delta={{ valor: `${dados.indicadores.semRetorno60} em 60d, ${dados.indicadores.semRetorno90Mais} em 90+d`, tipo: 'neutro' }} icone={<UserRoundPlus size={18} />} />
        <Metrica rotulo="Pendências" valor={dados.indicadores.tarefasVencidas + dados.indicadores.formulariosPendentes} delta={{ valor: `${dados.indicadores.tarefasVencidas} tarefas, ${dados.indicadores.formulariosPendentes} formulários`, tipo: 'neutro' }} icone={<ClipboardList size={18} />} />
        <Metrica rotulo="Comunicações" valor={dados.indicadores.comunicacoesEmAlerta} delta={{ valor: `${dados.indicadores.solicitacoesPendentes} solicitações pendentes`, tipo: 'neutro' }} icone={<MessageSquareWarning size={18} />} />
        <Metrica rotulo="Alta prioridade" valor={dados.indicadores.pacientesRiscoAlto} delta={{ valor: 'Revisar acompanhamento', tipo: 'neutro' }} icone={<AlertTriangle size={18} />} />
        </div>
      </section>
    </> : null}
    <ModalConfirmacao
      aberto={Boolean(confirmacaoPendente)}
      titulo="Confirmar ação"
      mensagem={confirmacaoPendente?.confirmar ?? ''}
      confirmando={processando === confirmacaoPendente?.chave}
      aoCancelar={() => setConfirmacaoPendente(null)}
      aoConfirmar={() => {
        if (!confirmacaoPendente) return;
        const pendente = confirmacaoPendente;
        setConfirmacaoPendente(null);
        void executarAcao(pendente.chave, pendente.mensagem, pendente.acao);
      }}
    />
    <DecisaoReagendamentoAposFalta
      consultaId={reagendamentoPendente?.consultaId ?? null}
      pacienteNome={reagendamentoPendente?.pacienteNome}
      aoFechar={() => setReagendamentoPendente(null)}
      aoConcluir={(decisao) => {
        setReagendamentoPendente(null);
        setSucesso(decisao === 'aprovar' ? 'Contato aprovado. O envio seguirá as preferências e a configuração da clínica.' : 'Contato reprovado. Nenhuma mensagem será enviada.');
        void carregar(true);
      }}
    />
  </div>;
}
