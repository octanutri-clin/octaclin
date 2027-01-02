'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, CalendarSearch, Printer } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { FolhaImpressao } from '@/components/ui/folha-impressao';
import { Modal } from '@/components/ui/modal';
import { listarFeedAgenda, obterExpedienteAgenda, type FaixaExpedienteApi, type ItemFeedAgendaApi } from '@/lib/agenda-api';
import { mensagemErro } from '@/lib/erros-interface';
import { contarVagas, espacosLivresDoDia, proximoHorarioLivre, type Intervalo } from '@/lib/horarios-livres';

const DIAS_DE_BUSCA = 30;

interface ResumoDoDiaProps {
  dia: Date;
  /** O que ocupa a agenda do profissional no período aberto. */
  itens: ItemFeedAgendaApi[];
  profissionalId: string;
  profissionalNome?: string;
  duracaoMinutos: number;
  /** Ainda sem leitura confirmada da agenda: não dá para falar em horário livre. */
  incompleto: boolean;
  aoIrParaDia: (dia: Date) => void;
  aoAgendar: (inicio: Date, profissionalId: string) => void;
}

const hora = (data: Date) => new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(data);
const diaExtenso = (data: Date) => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).format(data);
const intervalo = (item: ItemFeedAgendaApi): Intervalo => ({ inicio: new Date(item.inicioEm), fim: new Date(item.fimEm) });
const iniciais = (nome: string) => nome.trim().split(/\s+/).map((parte) => `${parte[0]?.toLocaleUpperCase('pt-BR')}.`).join(' ');
const plural = (total: number, um: string, varios: string) => `${total} ${total === 1 ? um : varios}`;

function rotuloReserva(item: ItemFeedAgendaApi) {
  if (item.tipo === 'consulta') return '';
  if (item.tipo === 'google_indisponivel') return 'Indisponível';
  return { Intervalo: 'Intervalo', Reuniao: 'Reunião', Ferias: 'Férias' }[item.rotulo] ?? item.rotulo;
}

/** Resumo do dia, próximo horário livre e impressão da agenda. Só usa o que a tela já recebe. */
export function ResumoDoDia({ dia, itens, profissionalId, profissionalNome, duracaoMinutos, incompleto, aoIrParaDia, aoAgendar }: ResumoDoDiaProps) {
  const [expediente, setExpediente] = useState<{ profissionalId: string; faixas: FaixaExpedienteApi[] | null } | null>(null);
  const [busca, setBusca] = useState<{ profissionalId: string; livre?: Date; mensagem?: string } | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [escolhendoImpressao, setEscolhendoImpressao] = useState(false);
  const [esconderNomes, setEsconderNomes] = useState(false);
  const [imprimindo, setImprimindo] = useState(false);

  useEffect(() => {
    if (!profissionalId) return;
    let ativo = true;
    obterExpedienteAgenda(profissionalId)
      .then((faixas) => { if (ativo) setExpediente({ profissionalId, faixas: Array.isArray(faixas) ? faixas : [] }); })
      .catch(() => { if (ativo) setExpediente({ profissionalId, faixas: null }); });
    return () => { ativo = false; };
  }, [profissionalId]);

  const faixas = expediente?.profissionalId === profissionalId ? expediente.faixas : null;
  const agora = new Date();
  const fimDoDia = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1);
  const passou = fimDoDia <= agora;
  const itensDoDia = useMemo(() => itens
    .filter((item) => new Date(item.inicioEm) < new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1) && new Date(item.fimEm) > dia)
    .sort((a, b) => a.inicioEm.localeCompare(b.inicioEm)), [itens, dia]);
  const consultas = itensDoDia.filter((item) => item.tipo === 'consulta');
  const proxima = consultas.find((consulta) => new Date(consulta.inicioEm) > agora);
  const vagas = faixas?.length && !passou && !incompleto
    ? contarVagas(espacosLivresDoDia(dia, faixas, itensDoDia.map(intervalo), duracaoMinutos, agora), duracaoMinutos)
    : undefined;
  const buscaAtual = busca?.profissionalId === profissionalId ? busca : null;

  async function procurarHorario() {
    setBuscando(true);
    setBusca(null);
    try {
      const inicio = new Date();
      const fim = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + DIAS_DE_BUSCA);
      const [faixasAtuais, ocupados] = await Promise.all([
        obterExpedienteAgenda(profissionalId),
        listarFeedAgenda({ inicioEm: inicio.toISOString(), fimEm: fim.toISOString(), profissionalId })
      ]);
      setExpediente({ profissionalId, faixas: faixasAtuais });
      const livre = proximoHorarioLivre(faixasAtuais, ocupados.map(intervalo), duracaoMinutos, inicio, DIAS_DE_BUSCA);
      setBusca({
        profissionalId,
        livre,
        mensagem: livre ? undefined : faixasAtuais.length
          ? `Nenhum horário livre de ${duracaoMinutos} minutos nos próximos ${DIAS_DE_BUSCA} dias.`
          : 'Cadastre os horários de atendimento, mais abaixo nesta página, para encontrar o próximo horário livre.'
      });
      if (livre) aoIrParaDia(livre);
    } catch (erro) {
      setBusca({ profissionalId, mensagem: mensagemErro(erro, 'Não foi possível procurar o próximo horário livre.') });
    } finally {
      setBuscando(false);
    }
  }

  return (
    <section aria-label="Resumo do dia" className="flex flex-col gap-3 border-b border-linha px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 text-sm">
        <h3 className="font-semibold text-tinta first-letter:uppercase">{diaExtenso(dia)}</h3>
        <p className="text-texto-suave">
          {plural(consultas.length, 'consulta marcada', 'consultas marcadas')}
          {vagas === undefined ? '' : ` · ${vagas ? `${plural(vagas, 'vaga livre', 'vagas livres')} de ${duracaoMinutos} min` : 'sem vaga livre'}`}
          {proxima ? ` · próxima às ${hora(new Date(proxima.inicioEm))}` : ''}
        </p>
        {faixas && !faixas.length ? <p className="text-xs text-texto-suave">Para ver as vagas livres, cadastre os horários de atendimento mais abaixo nesta página.</p> : null}
        <div role="status">
          {buscaAtual?.livre ? (
            <p className="mt-1 text-tinta">Próximo horário livre: <strong>{diaExtenso(buscaAtual.livre)}, às {hora(buscaAtual.livre)}</strong>.</p>
          ) : buscaAtual?.mensagem ? <p className="mt-1 text-tinta">{buscaAtual.mensagem}</p> : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {buscaAtual?.livre ? (
          <Botao type="button" variante="primario" onClick={() => aoAgendar(buscaAtual.livre as Date, profissionalId)}>
            <CalendarPlus size={16} aria-hidden="true" />
            Agendar neste horário
          </Botao>
        ) : null}
        <Botao type="button" onClick={() => void procurarHorario()} disabled={buscando || !profissionalId}>
          <CalendarSearch size={16} aria-hidden="true" />
          {buscando ? 'Procurando' : 'Próximo horário livre'}
        </Botao>
        <Botao type="button" onClick={() => setEscolhendoImpressao(true)} disabled={incompleto}>
          <Printer size={16} aria-hidden="true" />
          Imprimir o dia
        </Botao>
      </div>

      <Modal aberto={escolhendoImpressao} aoFechar={() => setEscolhendoImpressao(false)} titulo="Imprimir a agenda do dia" descricao={`Agenda de ${diaExtenso(dia)}.`}>
        <div className="grid gap-4">
          <label className="flex min-h-11 items-center gap-2 text-sm text-tinta">
            <input type="checkbox" className="h-4 w-4" checked={esconderNomes} onChange={(evento) => setEsconderNomes(evento.target.checked)} />
            Mostrar só as iniciais dos pacientes
          </label>
          <p className="text-sm text-texto-suave">Use as iniciais se a folha for ficar à vista. A impressão não leva telefone, motivo nem observação.</p>
          <div className="flex justify-end">
            <Botao type="button" variante="primario" onClick={() => { setEscolhendoImpressao(false); setImprimindo(true); }}>
              <Printer size={16} aria-hidden="true" />
              Imprimir
            </Botao>
          </div>
        </div>
      </Modal>

      {imprimindo ? (
        <FolhaImpressao rotulo="Agenda do dia para impressão" aoTerminar={() => setImprimindo(false)}>
          <h1 className="text-lg font-semibold first-letter:uppercase">{diaExtenso(dia)}</h1>
          {profissionalNome ? <p className="text-sm">Agenda de {profissionalNome}</p> : null}
          {itensDoDia.length ? (
            <table className="mt-4 w-full border-collapse text-left text-sm">
              <thead><tr>{['Horário', 'Atendimento', 'Modalidade', 'Anotações'].map((titulo) => <th key={titulo} scope="col" className="border-b border-linha p-2">{titulo}</th>)}</tr></thead>
              <tbody>{itensDoDia.map((item) => {
                const nome = item.tipo === 'consulta' ? item.pacienteNome ?? 'Paciente' : rotuloReserva(item);
                return (
                  <tr key={item.id} className="break-inside-avoid">
                    <td className="whitespace-nowrap border-b border-linha p-2">{hora(new Date(item.inicioEm))} - {hora(new Date(item.fimEm))}</td>
                    <th scope="row" className="border-b border-linha p-2 font-medium">{item.tipo === 'consulta' && esconderNomes ? iniciais(nome) : nome}</th>
                    <td className="border-b border-linha p-2">{item.tipo === 'consulta' ? (item.modalidade === 'online' ? 'Online' : 'Presencial') : ''}</td>
                    <td className="w-1/3 border-b border-linha p-2" />
                  </tr>
                );
              })}</tbody>
            </table>
          ) : <p className="mt-4 text-sm">Nenhum horário ocupado neste dia.</p>}
        </FolhaImpressao>
      ) : null}
    </section>
  );
}
