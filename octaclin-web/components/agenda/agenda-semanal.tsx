'use client';

import { type DragEvent, type FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, List, MapPin, RefreshCcw, X } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { Dica } from '@/components/ui/dica';
import { AlertaSucesso, EstadoFalha } from '@/components/ui/feedback';
import { ModalConfirmacao } from '@/components/ui/modal';
import { ResumoDoDia } from '@/components/agenda/resumo-do-dia';
import { useRequisicaoCancelavel } from '@/lib/hooks';
import { classificarFalhaInterface, type FalhaInterface } from '@/lib/erros-interface';
import {
  ConsultaAgendaApi,
  criarBloqueioManualAgenda,
  ItemFeedAgendaApi,
  listarFeedAgenda,
  removerBloqueioManualAgenda
} from '@/lib/agenda-api';
import { ProfissionalResumo } from '@/lib/cadastros-api';
import { feriadoNacional } from '@/lib/feriados';
import { cn } from '@/lib/utils';

const ALTURA_HORA = 64;
const HORA_INICIAL_PADRAO = 7;
const HORA_FINAL_PADRAO = 20;
/** Ao soltar uma consulta arrastada, o horário encaixa de 15 em 15 minutos. */
const PASSO_ARRASTE_MINUTOS = 15;

interface AgendaSemanalProps {
  consultas: ConsultaAgendaApi[];
  profissionais: ProfissionalResumo[];
  googleConectado?: boolean;
  googlePodeGerenciar?: boolean;
  onConectarGoogle: () => void;
  onDesconectarGoogle: () => void;
  onSincronizarGoogle: () => void;
  sincronizandoGoogle?: boolean;
  onAbrirConsulta: (consultaId: string) => void;
  duracaoMinutos: number;
  onAgendar: (inicio: Date, profissionalId: string) => void;
  /** A consulta foi solta em outro horário. Ainda não muda nada: quem recebe pede a confirmação. */
  onMoverConsulta: (consultaId: string, novoInicio: Date) => void;
}

function consultaAtiva(consulta: ConsultaAgendaApi) {
  return consulta.status === 'agendada' || consulta.status === 'reagendada';
}

function inicioDaSemana(data: Date) {
  const inicio = new Date(data);
  const deslocamento = (inicio.getDay() + 6) % 7;
  inicio.setDate(inicio.getDate() - deslocamento);
  inicio.setHours(0, 0, 0, 0);
  return inicio;
}

function inicioDaGradeMes(data: Date) {
  return inicioDaSemana(new Date(data.getFullYear(), data.getMonth(), 1));
}

function somarDias(data: Date, quantidade: number) {
  const resultado = new Date(data);
  resultado.setDate(resultado.getDate() + quantidade);
  return resultado;
}

function mesmoDia(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatarHora(data: Date) {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(data);
}

function formatarDia(data: Date) {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit'
  })
    .format(data)
    .replace('.', '');
}

function formatarPeriodo(inicio: Date, fim: Date) {
  const mesmoMes = inicio.getMonth() === fim.getMonth() && inicio.getFullYear() === fim.getFullYear();
  const formato = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  if (!mesmoMes) return `${formato.format(inicio)} - ${formato.format(fim)}`;
  return `${String(inicio.getDate()).padStart(2, '0')} - ${formato.format(fim)}`;
}

function consultaMaisProxima(consultas: ConsultaAgendaApi[]) {
  const agora = Date.now();
  return [...consultas].sort(
    (a, b) => Math.abs(new Date(a.inicioEm).getTime() - agora) - Math.abs(new Date(b.inicioEm).getTime() - agora)
  )[0];
}

const BARRA_STATUS_CONSULTA: Record<ConsultaAgendaApi['status'], string> = {
  agendada: 'border-l-primaria text-tinta',
  reagendada: 'border-l-alerta text-tinta',
  concluida: 'border-l-sucesso text-tinta',
  falta: 'border-l-perigo text-tinta',
  cancelada: 'border-l-neutro-400 text-texto-suave'
};

function classeConsulta(consulta: ConsultaAgendaApi) {
  return BARRA_STATUS_CONSULTA[consulta.status];
}

function valorDatetimeLocal(data: Date) {
  const deslocamento = data.getTimezoneOffset() * 60_000;
  return new Date(data.getTime() - deslocamento).toISOString().slice(0, 16);
}

function assinarTelaPequena(aoMudar: () => void) {
  const consulta = window.matchMedia('(max-width: 639px)');
  consulta.addEventListener('change', aoMudar);
  return () => consulta.removeEventListener('change', aoMudar);
}

function telaPequenaAtual() {
  return window.matchMedia('(max-width: 639px)').matches;
}

const VISOES = ['dia', 'semana', 'mes', 'lista'] as const;
type VisaoAgenda = (typeof VISOES)[number];
/** Só a preferência de exibição, neste aparelho. Nenhum dado da agenda é guardado. */
const CHAVE_VISAO = 'octaclin:agenda:visao';
/** Vale para esta página aberta quando o navegador não deixa guardar. */
let visaoNaMemoria: VisaoAgenda | null = null;
const ouvintesDaVisao = new Set<() => void>();

function assinarVisaoSalva(aoMudar: () => void) {
  ouvintesDaVisao.add(aoMudar);
  return () => { ouvintesDaVisao.delete(aoMudar); };
}

function lerVisaoSalva(): VisaoAgenda | null {
  try {
    const salva = window.localStorage.getItem(CHAVE_VISAO);
    return VISOES.find((visao) => visao === salva) ?? visaoNaMemoria;
  } catch {
    return visaoNaMemoria;
  }
}

function setVisao(visao: VisaoAgenda) {
  visaoNaMemoria = visao;
  try {
    window.localStorage.setItem(CHAVE_VISAO, visao);
  } catch {
    // Navegador sem armazenamento: a escolha vale só nesta página.
  }
  ouvintesDaVisao.forEach((avisar) => avisar());
}

export function AgendaSemanal({
  consultas,
  profissionais,
  googleConectado,
  googlePodeGerenciar,
  onConectarGoogle,
  onDesconectarGoogle,
  onSincronizarGoogle,
  sincronizandoGoogle,
  onAbrirConsulta,
  duracaoMinutos,
  onAgendar,
  onMoverConsulta
}: AgendaSemanalProps) {
  const consultasAtivas = useMemo(() => consultas.filter(consultaAtiva), [consultas]);
  const [semanaInicio, setSemanaInicio] = useState(() => inicioDaSemana(new Date()));
  const [semanaInicializada, setSemanaInicializada] = useState(false);
  const visaoEscolhida = useSyncExternalStore(assinarVisaoSalva, lerVisaoSalva, () => null);
  const telaPequena = useSyncExternalStore(assinarTelaPequena, telaPequenaAtual, () => false);
  const visao = visaoEscolhida ?? (telaPequena ? 'dia' : 'semana');
  const [profissionalId, setProfissionalId] = useState('');
  const [itensFeed, setItensFeed] = useState<ItemFeedAgendaApi[] | null>(null);
  /** De qual período e agenda são os itens lidos: sem isso, a troca de semana mostraria vaga que não existe. */
  const [periodoLido, setPeriodoLido] = useState('');
  const [falhaFeed, setFalhaFeed] = useState<FalhaInterface | null>(null);
  const [sucessoFeed, setSucessoFeed] = useState<string | null>(null);
  const [carregandoFeed, setCarregandoFeed] = useState(false);
  const [versaoFeed, setVersaoFeed] = useState(0);
  const iniciarRequisicaoFeed = useRequisicaoCancelavel();
  const [bloqueio, setBloqueio] = useState(() => ({
    tipo: 'intervalo' as const,
    inicioEm: valorDatetimeLocal(new Date()),
    fimEm: valorDatetimeLocal(new Date(Date.now() + 60 * 60_000))
  }));
  const [bloqueioParaLiberar, setBloqueioParaLiberar] = useState<string | null>(null);
  const [criandoBloqueio, setCriandoBloqueio] = useState(false);
  const [liberandoBloqueio, setLiberandoBloqueio] = useState(false);

  useEffect(() => {
    if (profissionalId || !profissionais.length) return;
    setProfissionalId(consultasAtivas[0]?.profissionalId ?? profissionais[0].id);
  }, [consultasAtivas, profissionalId, profissionais]);

  useEffect(() => {
    if (semanaInicializada || !consultasAtivas.length) return;
    const referencia = consultaMaisProxima(consultasAtivas);
    setSemanaInicio(new Date(referencia.inicioEm));
    setSemanaInicializada(true);
  }, [consultasAtivas, semanaInicializada]);

  const periodo = useMemo(() => {
    if (visao === 'dia') {
      const inicio = new Date(semanaInicio);
      inicio.setHours(0, 0, 0, 0);
      return { inicio, fim: somarDias(inicio, 1), dias: [inicio] };
    }
    if (visao === 'mes') {
      const inicio = inicioDaGradeMes(semanaInicio);
      const ultimoDia = new Date(semanaInicio.getFullYear(), semanaInicio.getMonth() + 1, 0);
      const fim = somarDias(inicioDaSemana(ultimoDia), 7);
      return {
        inicio,
        fim,
        dias: Array.from({ length: Math.round((fim.getTime() - inicio.getTime()) / 86_400_000) }, (_, indice) => somarDias(inicio, indice))
      };
    }
    const inicio = inicioDaSemana(semanaInicio);
    return { inicio, fim: somarDias(inicio, 7), dias: Array.from({ length: 7 }, (_, indice) => somarDias(inicio, indice)) };
  }, [semanaInicio, visao]);

  useEffect(() => {
    const { signal, ehAtual } = iniciarRequisicaoFeed();
    setCarregandoFeed(true);
    setFalhaFeed(null);
    void listarFeedAgenda(
      { inicioEm: periodo.inicio.toISOString(), fimEm: periodo.fim.toISOString(), profissionalId: profissionalId || undefined },
      { signal }
    )
      .then((resultado) => {
        if (!ehAtual()) return;
        setItensFeed(resultado);
        setPeriodoLido(`${profissionalId}:${periodo.inicio.toISOString()}:${periodo.fim.toISOString()}`);
      })
      .catch((erro: unknown) => {
        if (signal.aborted || !ehAtual()) return;
        setFalhaFeed(classificarFalhaInterface(erro, 'Não foi possível atualizar a disponibilidade da agenda.'));
      })
      .finally(() => {
        if (ehAtual()) setCarregandoFeed(false);
      });
  }, [consultas, periodo.fim, periodo.inicio, profissionalId, iniciarRequisicaoFeed, versaoFeed]);

  const dias = periodo.dias;
  const semanaFim = dias[dias.length - 1];
  const itensDoProfissional = useMemo(
    () =>
      (itensFeed ?? consultasAtivas.map((consulta) => ({ ...consulta, tipo: 'consulta' as const }))).filter(
        (item) => !profissionalId || item.profissionalId === profissionalId
      ),
    [consultasAtivas, itensFeed, profissionalId]
  );
  const itensDaSemana = useMemo(() => {
    const limite = periodo.fim.getTime();
    return itensDoProfissional.filter((item) => {
      const inicio = new Date(item.inicioEm).getTime();
      return inicio >= periodo.inicio.getTime() && inicio < limite;
    });
  }, [itensDoProfissional, periodo.fim, periodo.inicio]);

  const { horaInicial, horaFinal } = useMemo(() => {
    if (!itensDaSemana.length) {
      return { horaInicial: HORA_INICIAL_PADRAO, horaFinal: HORA_FINAL_PADRAO };
    }

    const menorHora = Math.min(...itensDaSemana.map((item) => new Date(item.inicioEm).getHours()));
    const maiorHora = Math.max(
      ...itensDaSemana.map((item) => {
        const fim = new Date(item.fimEm);
        return fim.getHours() + (fim.getMinutes() ? 1 : 0);
      })
    );
    return {
      horaInicial: Math.max(0, Math.min(HORA_INICIAL_PADRAO, menorHora)),
      horaFinal: Math.min(24, Math.max(HORA_FINAL_PADRAO, maiorHora))
    };
  }, [itensDaSemana]);

  const horas = useMemo(
    () => Array.from({ length: horaFinal - horaInicial }, (_, indice) => horaInicial + indice),
    [horaFinal, horaInicial]
  );
  const alturaGrade = horas.length * ALTURA_HORA;

  const arrastando = useRef<{ item: ItemFeedAgendaApi; deslocamentoY: number } | null>(null);
  const [alvoArraste, setAlvoArraste] = useState<Date | null>(null);

  function horarioSobOPonteiro(evento: DragEvent<HTMLElement>, dia: Date) {
    if (!arrastando.current) return null;
    const { item, deslocamentoY } = arrastando.current;
    const duracao = (new Date(item.fimEm).getTime() - new Date(item.inicioEm).getTime()) / 60_000;
    const topo = evento.clientY - evento.currentTarget.getBoundingClientRect().top - deslocamentoY;
    const minutos = Math.round(((topo / ALTURA_HORA) * 60) / PASSO_ARRASTE_MINUTOS) * PASSO_ARRASTE_MINUTOS + horaInicial * 60;
    const limitado = Math.max(horaInicial * 60, Math.min(minutos, horaFinal * 60 - duracao));
    return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), 0, limitado);
  }

  function encerrarArraste() {
    arrastando.current = null;
    setAlvoArraste(null);
  }

  const hoje = new Date();
  const inicioDeHoje = useMemo(() => new Date(new Date().setHours(0, 0, 0, 0)), []);
  const diaDoResumo = visao === 'dia' ? periodo.inicio : periodo.inicio <= inicioDeHoje && inicioDeHoje < periodo.fim ? inicioDeHoje : null;

  function mudarSemana(diasParaSomar: number) {
    setSemanaInicio((atual) => {
      if (visao !== 'mes') return somarDias(atual, diasParaSomar);
      return new Date(atual.getFullYear(), atual.getMonth() + Math.sign(diasParaSomar), 1);
    });
    setSemanaInicializada(true);
  }

  async function criarBloqueio(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setCriandoBloqueio(true);
    try {
      const criado = await criarBloqueioManualAgenda({
        profissionalId: profissionalId || undefined,
        tipo: bloqueio.tipo,
        inicioEm: new Date(bloqueio.inicioEm).toISOString(),
        fimEm: new Date(bloqueio.fimEm).toISOString()
      });
      if (criado.tipo !== 'bloqueio_manual') return;
      setItensFeed((atuais) => (atuais ? [...atuais, criado].sort((a, b) => a.inicioEm.localeCompare(b.inicioEm)) : atuais));
      setFalhaFeed(null);
      setSucessoFeed('Horário bloqueado na agenda interna.');
    } catch (erro) {
      setSucessoFeed(null);
      setFalhaFeed(classificarFalhaInterface(erro, 'Não foi possível bloquear o horário.'));
    } finally {
      setCriandoBloqueio(false);
    }
  }

  async function removerBloqueio(bloqueioId: string): Promise<boolean> {
    try {
      await removerBloqueioManualAgenda(bloqueioId);
      setItensFeed((atuais) => atuais?.filter((item) => item.id !== bloqueioId) ?? atuais);
      setFalhaFeed(null);
      setSucessoFeed('Horário liberado na agenda interna.');
      return true;
    } catch (erro) {
      setSucessoFeed(null);
      setFalhaFeed(classificarFalhaInterface(erro, 'Não foi possível liberar o horário.'));
      return false;
    }
  }

  return (
    <section
      role="region"
      aria-label="Agenda interna semanal"
      className="min-w-0 overflow-hidden rounded-lg border border-linha bg-white"
    >
      <header className="flex flex-col gap-3 border-b border-linha px-4 py-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CalendarDays size={19} className="shrink-0 text-primaria" />
            <h2 className="text-base font-semibold text-tinta">Agenda interna</h2>
          </div>
          <p className="mt-1 text-sm text-texto-suave">
            Consultas ocupam o horário no OctaClin independentemente da integração com o Google.
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end lg:flex-nowrap">
          {profissionais.length > 1 ? (
            <label className="grid min-w-[220px] gap-1">
              <Rotulo>Agenda de</Rotulo>
              <Selecao value={profissionalId} onChange={(evento) => setProfissionalId(evento.target.value)}>
                {profissionais.map((profissional) => (
                  <option key={profissional.id} value={profissional.id}>
                    {profissional.nome}
                  </option>
                ))}
              </Selecao>
            </label>
          ) : null}

          <div className="flex min-h-11 max-w-full items-center overflow-x-auto rounded-md border border-linha bg-white p-0.5" role="group" aria-label="Visualização da agenda">
            {VISOES.map((opcao) => (
              <button
                key={opcao}
                type="button"
                onClick={() => setVisao(opcao)}
                aria-pressed={visao === opcao}
                className={cn(
                  'inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded px-2.5 text-xs font-semibold capitalize focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria',
                  visao === opcao ? 'bg-primaria text-white' : 'text-texto-suave hover:bg-superficie-hover'
                )}
              >
                {opcao === 'lista' ? <><List size={14} aria-hidden="true" />Lista</> : opcao === 'mes' ? 'mês' : opcao}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="Navegar entre períodos">
            <Dica texto={visao === 'semana' ? 'Semana anterior' : 'Período anterior'}>
              <Botao
                type="button"
                className="w-11 px-0"
                aria-label={visao === 'semana' ? 'Semana anterior' : 'Período anterior'}
                onClick={() => mudarSemana(visao === 'dia' ? -1 : -7)}
              >
                <ChevronLeft size={18} />
              </Botao>
            </Dica>
            <Botao type="button" onClick={() => {
              setSemanaInicio(visao === 'semana' ? inicioDaSemana(new Date()) : new Date());
              setSemanaInicializada(true);
            }}>
              Hoje
            </Botao>
            <Dica texto={visao === 'semana' ? 'Próxima semana' : 'Próximo período'}>
              <Botao
                type="button"
                className="w-11 px-0"
                aria-label={visao === 'semana' ? 'Próxima semana' : 'Próximo período'}
                onClick={() => mudarSemana(visao === 'dia' ? 1 : 7)}
              >
                <ChevronRight size={18} />
              </Botao>
            </Dica>
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-3 border-b border-linha bg-superficie px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-tinta">Google Agenda opcional</p>
          <p className="text-xs text-texto-suave">
            {googlePodeGerenciar === false
              ? 'A conexão é individual e deve ser feita pelo próprio profissional.'
              : googleConectado
              ? 'Sincronização conectada; a agenda interna continua sendo a fonte principal.'
              : 'Não conectado; a agenda interna permanece ativa e bloqueando horários.'}
          </p>
        </div>
        {googlePodeGerenciar !== false ? (
          <div className="flex flex-wrap items-center gap-2">
            {googleConectado ? (
              <Botao type="button" variante="fantasma" onClick={onSincronizarGoogle} disabled={sincronizandoGoogle}>
                <RefreshCcw size={16} aria-hidden="true" />
                {sincronizandoGoogle ? 'Sincronizando' : 'Sincronizar agora'}
              </Botao>
            ) : null}
            <Botao
              type="button"
              variante="fantasma"
              onClick={googleConectado ? onDesconectarGoogle : onConectarGoogle}
              disabled={sincronizandoGoogle}
            >
              {googleConectado ? 'Desconectar Google' : 'Conectar Google'}
            </Botao>
          </div>
        ) : null}
      </div>

      <form onSubmit={(evento) => void criarBloqueio(evento)} className="grid gap-2 border-b border-linha px-4 py-3 md:grid-cols-[minmax(130px,1fr)_minmax(180px,1fr)_minmax(180px,1fr)_auto] md:items-end">
        <label className="grid gap-1">
          <Rotulo>Reservar como</Rotulo>
          <Selecao
            value={bloqueio.tipo}
            onChange={(evento) => setBloqueio((atual) => ({ ...atual, tipo: evento.target.value as typeof atual.tipo }))}
          >
            <option value="intervalo">Intervalo</option>
            <option value="reuniao">Reunião</option>
            <option value="ferias">Férias</option>
          </Selecao>
        </label>
        <label className="grid gap-1">
          <Rotulo>Início</Rotulo>
          <Campo
            type="datetime-local"
            required
            value={bloqueio.inicioEm}
            onChange={(evento) => setBloqueio((atual) => ({ ...atual, inicioEm: evento.target.value }))}
          />
        </label>
        <label className="grid gap-1">
          <Rotulo>Fim</Rotulo>
          <Campo
            type="datetime-local"
            required
            value={bloqueio.fimEm}
            onChange={(evento) => setBloqueio((atual) => ({ ...atual, fimEm: evento.target.value }))}
          />
        </label>
        <Botao type="submit" disabled={criandoBloqueio}>
          {criandoBloqueio ? 'Bloqueando' : 'Bloquear horário'}
        </Botao>
      </form>

      {sucessoFeed ? <AlertaSucesso mensagem={sucessoFeed} className="mx-4" /> : null}

      {falhaFeed ? (
        <EstadoFalha
          titulo="Não foi possível atualizar a agenda visual"
          descricao={falhaFeed.mensagem}
          aoTentarNovamente={falhaFeed.recuperavel ? () => setVersaoFeed((atual) => atual + 1) : undefined}
          tentando={carregandoFeed}
          className="rounded-none border-x-0 border-t-0"
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p className="text-sm font-semibold text-tinta">
          {formatarPeriodo(visao === 'mes' ? semanaInicio : periodo.inicio, semanaFim)}
        </p>
        <p className="text-xs text-texto-suave">
          {itensDaSemana.length} {itensDaSemana.length === 1 ? 'horário ocupado' : 'horários ocupados'}
          {carregandoFeed ? ' (atualizando)' : ''}
        </p>
        {(visao === 'dia' || visao === 'semana') && itensDaSemana.some((item) => item.tipo === 'consulta' && new Date(item.inicioEm) > hoje) ? (
          <p className="hidden w-full text-xs text-texto-suave lg:block">Para remarcar, arraste a consulta para outro horário ou abra os detalhes dela.</p>
        ) : null}
      </div>

      {diaDoResumo ? (
        <ResumoDoDia
          dia={diaDoResumo}
          itens={itensDoProfissional}
          profissionalId={profissionalId}
          profissionalNome={profissionais.find((profissional) => profissional.id === profissionalId)?.nome}
          duracaoMinutos={duracaoMinutos}
          incompleto={periodoLido !== `${profissionalId}:${periodo.inicio.toISOString()}:${periodo.fim.toISOString()}` || Boolean(falhaFeed)}
          aoIrParaDia={(dia) => {
            setSemanaInicio(dia);
            setSemanaInicializada(true);
          }}
          aoAgendar={onAgendar}
        />
      ) : null}

      {visao === 'lista' ? (
        <div className="divide-y divide-linha border-t border-linha" aria-label="Lista de horários do período">
          {itensDaSemana.length ? itensDaSemana.map((item) => {
            const inicio = new Date(item.inicioEm);
            const fim = new Date(item.fimEm);
            const nome = item.tipo === 'consulta' ? item.pacienteNome ?? item.titulo : item.rotulo;
            const consulta = item.tipo === 'consulta';
            return (
              <div key={item.id} className="flex min-w-0 flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-tinta">{nome}</p>
                  <p className="text-xs text-texto-suave">{formatarDia(inicio)} · {formatarHora(inicio)} - {formatarHora(fim)} · {consulta ? 'Consulta' : item.tipo === 'bloqueio_manual' ? 'Horário reservado' : 'Indisponível'}</p>
                </div>
                {consulta ? (
                  <Botao type="button" onClick={() => onAbrirConsulta(item.id)} aria-label={`Abrir detalhes de ${nome}`}>
                    Abrir detalhes
                  </Botao>
                ) : item.tipo === 'bloqueio_manual' ? (
                  <Botao type="button" onClick={() => setBloqueioParaLiberar(item.id)} aria-label={`Liberar ${nome}`}>
                    Liberar horário
                  </Botao>
                ) : null}
              </div>
            );
          }) : <p className="px-4 py-8 text-sm text-texto-suave">Nenhum horário ocupado neste período.</p>}
        </div>
      ) : visao === 'mes' ? (
        <div className="grid grid-cols-7 border-t border-linha">
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((dia) => (
            <div key={dia} className="border-b border-r border-linha bg-superficie px-2 py-2 text-center text-xs font-semibold text-texto-suave last:border-r-0">
              {dia}
            </div>
          ))}
          {dias.map((dia) => {
            const itensDoDia = itensDaSemana.filter((item) => mesmoDia(new Date(item.inicioEm), dia));
            const foraDoMes = dia.getMonth() !== semanaInicio.getMonth();
            const feriado = feriadoNacional(dia);
            return (
              <div key={dia.toISOString()} className={cn('min-h-28 border-b border-r border-linha p-2 last:border-r-0', foraDoMes && 'bg-superficie text-texto-suave')}>
                <p className={cn('mb-2 text-xs font-semibold', mesmoDia(dia, hoje) && 'text-primaria-forte')}>{dia.getDate()}</p>
                {feriado ? <p className="mb-1 break-words text-xs font-medium text-alerta-forte">{feriado}</p> : null}
                <div className="grid gap-1">
                  {itensDoDia.slice(0, 3).map((item) => {
                    const nome = item.tipo === 'consulta' ? item.pacienteNome ?? item.titulo : item.rotulo;
                    return (
                      <div key={item.id} className={cn('truncate rounded-sm border border-linha border-l-[3px] bg-white px-1.5 py-1 text-xs', item.tipo === 'consulta' ? classeConsulta(item) : 'border-l-neutro-400 text-texto-suave')} title={`${formatarHora(new Date(item.inicioEm))} ${nome}`}>
                        {formatarHora(new Date(item.inicioEm))} {nome}
                      </div>
                    );
                  })}
                  {itensDoDia.length > 3 ? <p className="text-xs text-texto-suave">+{itensDoDia.length - 3} horários</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
      <div className="max-w-full overflow-x-auto border-t border-linha">
        <div
          className={cn('grid', visao === 'dia' ? 'min-w-[300px]' : 'min-w-[980px]')}
          style={{ gridTemplateColumns: `72px repeat(${dias.length}, minmax(128px, 1fr))` }}
        >
          <div className="border-b border-r border-linha bg-superficie" />
          {dias.map((dia) => (
            <div
              key={dia.toISOString()}
              className={cn(
                'border-b border-r border-linha px-2 py-3 text-center text-xs font-semibold uppercase text-texto-suave last:border-r-0',
                mesmoDia(dia, hoje) && 'bg-primaria-suave text-primaria-forte'
              )}
            >
              {formatarDia(dia)}
              {feriadoNacional(dia) ? <span className="mt-1 block text-xs font-medium normal-case text-alerta-forte">Feriado: {feriadoNacional(dia)}</span> : null}
            </div>
          ))}

          <div className="relative border-r border-linha bg-superficie" style={{ height: alturaGrade }}>
            {horas.map((hora, indice) => (
              <span
                key={hora}
                className="absolute inset-x-0 -translate-y-1/2 pr-2 text-right text-xs text-texto-suave"
                style={{ top: indice * ALTURA_HORA }}
              >
                {String(hora).padStart(2, '0')}:00
              </span>
            ))}
          </div>

          {dias.map((dia) => {
            const itensDoDia = itensDaSemana.filter((item) => mesmoDia(new Date(item.inicioEm), dia));
            return (
              <div
                key={`grade-${dia.toISOString()}`}
                className={cn('relative border-r border-linha last:border-r-0', mesmoDia(dia, hoje) && 'bg-primaria-suave/20')}
                style={{ height: alturaGrade }}
                onDragOver={(evento) => {
                  const horario = horarioSobOPonteiro(evento, dia);
                  if (!horario) return;
                  evento.preventDefault();
                  evento.dataTransfer.dropEffect = 'move';
                  setAlvoArraste((atual) => (atual?.getTime() === horario.getTime() ? atual : horario));
                }}
                onDrop={(evento) => {
                  const horario = horarioSobOPonteiro(evento, dia);
                  const item = arrastando.current?.item;
                  if (!horario || !item) return;
                  evento.preventDefault();
                  encerrarArraste();
                  if (horario.getTime() !== new Date(item.inicioEm).getTime()) onMoverConsulta(item.id, horario);
                }}
              >
                {alvoArraste && mesmoDia(alvoArraste, dia) ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1 z-20 -translate-y-1/2 rounded bg-primaria px-1.5 text-xs font-semibold text-white"
                    style={{ top: (alvoArraste.getHours() + alvoArraste.getMinutes() / 60 - horaInicial) * ALTURA_HORA }}
                  >
                    {formatarHora(alvoArraste)}
                  </span>
                ) : null}
                {horas.map((hora, indice) => (
                  <span
                    key={hora}
                    aria-hidden="true"
                    className="absolute inset-x-0 border-t border-linha"
                    style={{ top: indice * ALTURA_HORA }}
                  />
                ))}

                {itensDoDia.map((item) => {
                  const inicio = new Date(item.inicioEm);
                  const fim = new Date(item.fimEm);
                  const inicioDecimal = inicio.getHours() + inicio.getMinutes() / 60;
                  const fimDecimal = fim.getHours() + fim.getMinutes() / 60;
                  const topo = Math.max(0, (inicioDecimal - horaInicial) * ALTURA_HORA);
                  const altura = Math.max(44, (fimDecimal - inicioDecimal) * ALTURA_HORA);
                  const nome = item.tipo === 'consulta' ? item.pacienteNome ?? item.titulo : item.rotulo;
                  const bloqueioManual = item.tipo === 'bloqueio_manual';
                  const podeArrastar = item.tipo === 'consulta' && inicio > hoje;
                  return (
                    <div
                      key={item.id}
                      draggable={podeArrastar}
                      onDragStart={podeArrastar ? (evento) => {
                        arrastando.current = { item, deslocamentoY: evento.clientY - evento.currentTarget.getBoundingClientRect().top };
                        evento.dataTransfer.effectAllowed = 'move';
                        // O Firefox só arrasta quando há algum conteúdo; nada do paciente vai junto.
                        evento.dataTransfer.setData('text/plain', 'consulta');
                      } : undefined}
                      onDragEnd={podeArrastar ? encerrarArraste : undefined}
                      aria-label={`${bloqueioManual ? 'Horário reservado' : 'Horário ocupado'}: ${nome}, ${formatarHora(inicio)} a ${formatarHora(fim)}`}
                      className={cn(
                        'absolute inset-x-1 z-10 overflow-hidden rounded-md border border-linha border-l-[3px] bg-white px-2 py-1.5 text-xs shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria',
                        item.tipo === 'consulta'
                          ? classeConsulta(item)
                          : bloqueioManual
                            ? 'border-l-alerta text-alerta-forte'
                            : 'border-l-neutro-400 text-texto-suave',
                        podeArrastar && 'cursor-grab active:cursor-grabbing'
                      )}
                      style={{ top: topo, height: altura }}
                    >
                      {bloqueioManual ? (
                        <Dica texto="Liberar horário">
                          <button
                            type="button"
                            aria-label="Liberar horário reservado"
                            className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded text-alerta-forte hover:bg-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
                            onClick={() => setBloqueioParaLiberar(item.id)}
                          >
                            <X size={14} />
                          </button>
                        </Dica>
                      ) : null}
                      {item.tipo === 'consulta' ? (
                        <button
                          type="button"
                          aria-label={`Horário ocupado: ${nome}, ${formatarHora(inicio)} a ${formatarHora(fim)}`}
                          className="block max-w-full truncate text-left underline-offset-2 hover:underline"
                          onClick={() => onAbrirConsulta(item.id)}
                        >
                          <strong>{nome}</strong>
                        </button>
                      ) : (
                        <strong className="block truncate">{nome}</strong>
                      )}
                      <span className="mt-0.5 flex items-center gap-1">
                        <Clock3 size={12} className="shrink-0" />
                        {formatarHora(inicio)} - {formatarHora(fim)}
                      </span>
                      {item.tipo === 'consulta' && item.local && altura >= 62 ? (
                        <span className="mt-0.5 flex items-center gap-1 truncate">
                          <MapPin size={12} className="shrink-0" />
                          <span className="truncate">{item.local}</span>
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      )}

      <ModalConfirmacao
        aberto={Boolean(bloqueioParaLiberar)}
        titulo="Liberar horário reservado"
        mensagem="O horário volta a ficar disponível na agenda interna imediatamente."
        rotuloConfirmar="Liberar horário"
        confirmando={liberandoBloqueio}
        aoCancelar={() => setBloqueioParaLiberar(null)}
        aoConfirmar={() => {
          if (!bloqueioParaLiberar) return;
          setLiberandoBloqueio(true);
          void removerBloqueio(bloqueioParaLiberar).then((removido) => {
            setLiberandoBloqueio(false);
            if (removido) setBloqueioParaLiberar(null);
          });
        }}
      />
    </section>
  );
}
