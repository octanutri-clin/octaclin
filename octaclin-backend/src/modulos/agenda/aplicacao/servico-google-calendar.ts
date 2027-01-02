import { createHash } from 'crypto';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import {
  endpointTokenGoogleSeguro,
  opcoesSegurasFetchExterno
} from '../../../infraestrutura/seguranca/seguranca-integracoes-externas';
import type { DecisaoEscritaGoogle } from './escrita-google';
import { instanteNoFuso } from '../../../infraestrutura/tempo/timezone-clinico';

export interface CredenciaisGoogleCalendar {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  calendarId: string;
}

interface CriarEventoGoogleEntrada {
  resumo: string;
  descricao: string;
  inicioEm: Date;
  fimEm: Date;
  timezone: string;
  local?: string;
  emailConvidado?: string;
  consultaId: string;
  credenciais?: CredenciaisGoogleCalendar;
  /**
   * R4-691-44: conferência da ficha depois de obter o token OAuth, imediatamente antes de montar o POST ou o PATCH
   * (a espera pelo token pode durar o bastante para a ficha mudar). `false` não chama o Google e devolve
   * `ficha_indisponivel`. Fica a janela residual entre esta leitura e o envio (opção C).
   */
  confirmarNoEnvio?: () => Promise<boolean>;
  /**
   * R4-709-38/48: decisão sob o lock ficha → consulta, depois do token OAuth e da releitura da ficha: é a última espera
   * antes do POST (e, no PATCH, antes de cada envio). `superada` (vínculo mudou, conteúdo mudou ou o evento foi confirmado excluído por outra tentativa) não
   * chama o Google e devolve `remarcacao_superada`, que o registrador ignora.
   * R4-779-04: no POST recebe a marca da agenda que vai receber o evento (`null` se o Google não a identificou), para ser
   * gravada nesse mesmo lock. No PATCH, nada: o evento já existe.
   */
  confirmarVigencia?: (destino?: string | null) => Promise<DecisaoEscritaGoogle>;
}

interface AtualizarEventoGoogleEntrada extends CriarEventoGoogleEntrada {
  calendarId: string;
  eventId: string;
  /**
   * R4-691-43 / R4-709-03/48: com este callback o PATCH é condicional. A sequência é: GET da versão (etag) →
   * releitura da ficha (`confirmarNoEnvio`) → decisão sob lock (`vigente`, `superada` ou `ficha_indisponivel`),
   * última espera antes do envio → PATCH com `If-Match`. Em 412 a sequência inteira se repete, até
   * `TENTATIVAS_PATCH_CONDICIONAL` vezes. Um PATCH atrasado nunca sobrescreve o de uma escrita posterior: se a
   * posterior escreveu antes da leitura da versão, o commit dela veio antes da decisão; se escreveu depois, a versão
   * mudou e o PATCH atrasado recebe 412.
   */
  confirmarVigencia?: () => Promise<DecisaoEscritaGoogle>;
  /** R4-798-12: marcas das agendas em que o evento pode estar. Ausente nesta conta, e ela fora da lista: o evento é de outra conta. */
  agendas?: string[];
}

const TENTATIVAS_PATCH_CONDICIONAL = 3;

interface CancelarEventoGoogleEntrada {
  /** R4-779-01: com a consulta, o resultado diz em qual agenda a exclusão foi confirmada (`destinoSemEvento`). */
  consultaId?: string;
  calendarId: string;
  eventId: string;
  /** A marca da agenda, se quem chama já a identificou com a mesma credencial. */
  agenda?: string;
  /** R4-779-08: apaga só esta versão do evento (`If-Match`). Mudou desde a leitura: o Google recusa (412). */
  versao?: string;
  credenciais?: CredenciaisGoogleCalendar;
  /**
   * CV-02b lote 2 (R4-691-01): `false` cancela com `sendUpdates=none`, sem o aviso do Google aos convidados.
   * Usado quando a ficha está em eliminação (o paciente não é avisado) e na remoção compensatória.
   * Omitido ou `true`: comportamento normal (`sendUpdates=all`).
   */
  notificarConvidados?: boolean;
  /**
   * R4-691-44: decisão tomada depois de obter o token OAuth, imediatamente antes de montar o DELETE (a espera pelo
   * token pode durar o bastante para a ficha mudar). `silencioso` usa `sendUpdates=none`; `abortar` não chama o
   * Google e devolve `ficha_indisponivel`; `notificar` segue `notificarConvidados`.
   */
  decidirAvisoNoEnvio?: () => Promise<'notificar' | 'silencioso' | 'abortar'>;
}

export type ResultadoGoogleCalendar = {
  /**
   * R4-779-01: marca interna (nunca gravada no resumo) da agenda em que o Google confirmou agora que o evento da consulta foi
   * excluído. Ausente quando ela não foi identificada. "Não encontrado" não confirma.
   */
  destinoSemEvento?: string;
  /**
   * R4-779-11: marca interna (nunca gravada no resumo) da agenda em que o Google mostrou agora o evento da consulta ativo. Nula: a
   * agenda não foi identificada. Ausente: nada foi visto.
   */
  destinoComEvento?: string | null;
  /** R4-798-16/21: marca interna (nunca gravada) da agenda que este cancelamento deixou sem o evento, apagado ou ausente. */
  agendaResolvida?: string;
} & (
  | {
      sincronizado: true;
      calendarId: string;
      eventId: string;
      htmlLink?: string;
      /**
       * R4-691-07: presente só quando o POST desta chamada criou o evento (2xx). Na recuperação idempotente
       * (POST 409 + GET do mesmo id), o evento pode ser de outra tentativa e não é marcado.
       */
      criadoAgora?: true;
      /**
       * R4-709-15: marca interna da recuperação idempotente (POST 409 + GET) quando o evento existente não tem o
       * intervalo pedido (ou não dá para conferi-lo). O vínculo vale; o conteúdo não foi escrito por esta chamada.
       */
      conteudoDivergente?: true;
    }
  | {
      sincronizado: false;
      motivo: string;
      erro?: string;
      /** CV-04 fatia 4b: marca interna (nunca gravada) de credencial recusada pelo Google: só reconectar resolve. */
      conexaoRevogada?: true;
      /** R4-798-01/21: marca interna (nunca gravada): a conta de hoje não alcança, ou não pode alterar, nenhuma das agendas em que o evento pode estar. */
      outraAgenda?: true;
      /** R4-798-01: marca interna (nunca gravada): a agenda em que esta conferência não achou o evento. */
      agendaConferida?: string;
      /**
       * R4-709-49: marca interna (nunca gravada) de falha depois de o POST, a leitura ou o DELETE terem saído: o
       * evento de id determinístico da consulta pode existir no Google.
       */
      envioIncerto?: true;
      /**
       * R4-709-65: marca interna (nunca gravada) do instante (relógio do servidor) em que o POST incerto saiu. O
       * registrador usa o menor entre ele e o início da pendência, porque os resultados podem chegar fora de ordem.
       */
      envioIniciadoEm?: string;
      /** R4-709-49: marca interna (nunca gravada) do "ausente" confirmado por leitura no Google, não por escrita local. */
      conferidoNoGoogle?: true;
      /**
       * R4-709-54: marca interna (nunca gravada) do 404 da conferência. Logo depois do envio incerto o POST pode não ter
       * terminado no Google; o registrador só aceita esse 404 depois da janela.
       */
      eventoNaoEncontrado?: true;
      /** R4-709-57: instante (relógio do servidor) em que o 404 foi recebido; marca interna, nunca gravada. */
      naoEncontradoEm?: string;
      /** R4-709-54: momento (relógio do servidor) do último POST cuja resposta se perdeu; gravado no resumo da pendência. */
      envioIncertoEm?: string;
      /**
       * R4-709-62: início (relógio do servidor) do primeiro POST incerto ainda pendente; mantido nas renovações. Limita a
       * listagem da conferência. Ausente quando desconhecido (a conferência então não prova a ausência).
       */
      envioIncertoDesde?: string;
    });

export interface EventoGoogleAlterado {
  id: string;
  status: string;
  octaclinConsultaId?: string;
  inicioEm?: Date;
  fimEm?: Date;
  /** R4-709-17: link do evento, gravado no vínculo quando a importação adota o evento próprio. */
  htmlLink?: string;
}

const JANELA_INICIAL_SINCRONIZACAO_DIAS = 30;
const HORIZONTE_INICIAL_SINCRONIZACAO_DIAS = 400;

export interface JanelaSincronizacaoGoogleCalendar {
  inicioEm: Date;
  fimEm: Date;
}

interface RespostaTokenGoogle {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface RespostaEventoGoogle {
  id?: string;
  status?: string;
  htmlLink?: string;
  error?: { message?: string };
}

interface EventoGoogleBruto {
  id: string;
  etag?: unknown;
  status: string;
  htmlLink?: string;
  summary?: string;
  description?: string;
  location?: string;
  attendees?: Array<{ email?: string }>;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  extendedProperties?: { private?: { octaclinConsultaId?: string } };
}

interface RespostaListaEventosGoogle {
  items?: EventoGoogleBruto[];
  nextSyncToken?: string;
  nextPageToken?: string;
  error?: { message?: string };
}

export class SyncTokenExpiradoError extends Error {
  constructor() {
    super('Sync token do Google Calendar expirou (410); e necessario resincronizar do zero.');
    this.name = 'SyncTokenExpiradoError';
  }
}

export class TokenRevogadoError extends Error {
  constructor() {
    super('Refresh token do Google Calendar foi revogado pelo usuario.');
    this.name = 'TokenRevogadoError';
  }
}

/** O Google não achou o evento nesta conta. Não prova exclusão: a conta pode ser outra, ou a agenda estar inacessível. */
class EventoNaoEncontradoError extends InternalServerErrorException {}

/** R4-798-16: a agenda não existe, ou está escondida, para esta credencial. A do vínculo pode ser de outra conta; a configurada é falha comum. */
class AgendaInacessivelError extends InternalServerErrorException {}

/** R4-798-21: a agenda existe para esta credencial, que não pode ler ou alterar o evento nela. Só outra conta resolve. */
class SemPermissaoError extends InternalServerErrorException {}
/** Os outros motivos de 403 (limite de uso, API desligada), e uma recusa sem motivo legível, são falha comum: tentar de novo pode resolver. */
const RECUSAS_DE_PERMISSAO = ['forbidden', 'requiredAccessLevel', 'forbiddenForNonOrganizer'];

async function falhaDaResposta(resposta: Response, mensagem: string): Promise<Error> {
  const semPermissao = resposta.status === 403 && (await motivosDoErro(resposta)).some((motivo) => RECUSAS_DE_PERMISSAO.includes(motivo));
  return new (semPermissao ? SemPermissaoError : InternalServerErrorException)(mensagem);
}

const deOutraConta = (erro: unknown) => (erro instanceof SemPermissaoError ? { erro: ERRO_OUTRA_CONTA_GOOGLE, outraAgenda: true as const } : {});

/** Onde conferir e apagar o evento. `agenda`: a marca dela, quando há uma lista com que comparar. */
interface LocalDoEventoGoogle { calendarId: string; eventId: string; agenda?: string }

interface BuscaDoEventoGoogle {
  consultaId: string;
  vinculo?: { calendarId: string; eventId: string };
  /**
   * R4-798-01: marcas de todas as agendas em que o evento pode estar. A agenda desta credencial é identificada antes: fora da lista,
   * nada é conferido nem apagado, porque não provaria nada.
   */
  agendas?: string[];
  credenciais?: CredenciaisGoogleCalendar;
}

interface CancelamentoConferidoEntrada extends BuscaDoEventoGoogle {
  /**
   * R4-709-60/62: início (relógio do servidor) do primeiro POST incerto ainda pendente; limita a listagem que prova a
   * ausência. Não é o último envio: um POST incerto posterior não pode tirar o primeiro da cobertura.
   */
  envioIncertoDesde?: string;
  decidirAvisoNoEnvio?: CancelarEventoGoogleEntrada['decidirAvisoNoEnvio'];
  /** R4-798-21: o evento continua ativo nesta agenda, e outra vai ser conferida. Quem chama grava a observação antes disso. */
  aoVerAtivo?: (destino: string | null) => Promise<void>;
}

/** Falha depois de a conferência começar: o evento continua podendo existir. */
function falhaDaConferencia(erro: unknown): ResultadoGoogleCalendar & { sincronizado: false } {
  return {
    sincronizado: false,
    motivo: 'falha_google_calendar',
    erro: erro instanceof Error ? erro.message : 'Falha desconhecida ao conferir Google Calendar.',
    ...marcaDeRevogada(erro),
    ...deOutraConta(erro),
    envioIncerto: true
  };
}

const marcaDeRevogada = (erro: unknown) => (erro instanceof TokenRevogadoError ? { conexaoRevogada: true as const } : {});

function textoEnv(valor: unknown): string | undefined {
  return typeof valor === 'string' && valor.trim() ? valor.trim() : undefined;
}

/** R4-709-60: a listagem que prova a ausência começa 1 h antes do envio incerto (relógios e envio em andamento). */
const MARGEM_LISTAGEM_ENVIO_INCERTO_MS = 60 * 60 * 1000;
/** R4-709-60: teto de páginas (250 eventos cada) da listagem; acima disso a conferência é inconclusiva. */
const MAX_PAGINAS_LISTAGEM_ENVIO_INCERTO = 8;

/**
 * R4-709-63: 410 da listagem com `updatedMin` antigo demais. Só o motivo documentado pelo Google (`updatedMinTooLongAgo`
 * em `error.errors[].reason`) autoriza repetir a listagem sem `updatedMin`; corpo ilegível ou outro motivo, não.
 */
async function updatedMinAntigoDemais(resposta: Response): Promise<boolean> {
  return (await motivosDoErro(resposta)).includes('updatedMinTooLongAgo');
}

/** Só os códigos fixos do Google: o texto do erro pode citar a conta ou o evento. */
async function motivosDoErro(resposta: Response): Promise<string[]> {
  const corpo = (await lerJsonSemConteudoRemoto(resposta)) as { error?: { errors?: unknown } | null } | undefined;
  const erros: unknown = corpo && typeof corpo === 'object' ? corpo.error?.errors : undefined;
  return Array.isArray(erros) ? erros.flatMap((erro: { reason?: unknown } | null) => (typeof erro?.reason === 'string' ? [erro.reason] : [])) : [];
}

/** R4-709-05: corpo que não é JSON não chega à mensagem de erro (o SyntaxError carrega uma amostra dele). */
async function lerJsonSemConteudoRemoto(resposta: Response): Promise<unknown> {
  try {
    return await resposta.json();
  } catch {
    return undefined;
  }
}

/** R4-779-11: o Google mostrou este evento e ele não está excluído. */
function eventoAtivo(evento: { id?: string; status?: string } | null | undefined, eventId: string): boolean {
  return evento?.id === eventId && evento.status !== 'cancelled';
}

interface EventoLido { evento: EventoGoogleAlterado; completo: boolean }

const SITUACOES_EVENTO_GOOGLE = ['confirmed', 'tentative', 'cancelled'];
const FORMATO_DIA = /^\d{4}-\d{2}-\d{2}$/;
/** RFC 3339. `new Date` aceitaria 24:00 e devolveria o dia seguinte. O deslocamento pode faltar se vier o fuso (R4-779-15). */
const FORMATO_INSTANTE = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3])(:[0-5]\d){2}(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)?$/;

/** `new Date` aceita 30 de fevereiro e devolve março. */
function diaExiste(dia: string): boolean {
  const data = new Date(`${dia}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(dia);
}

/** `resto`: as casas depois do milissegundo, que o `Date` corta. */
interface MomentoLido { valor: Date; resto: string; diaInteiro: boolean }

/** `start` ou `end`: hora marcada (`dateTime`) ou dia inteiro (`date`), nunca os dois. Indefinido: ilegível. */
function lerMomento(bruto: unknown): MomentoLido | undefined {
  const { date, dateTime, timeZone } = (bruto ?? {}) as { date?: unknown; dateTime?: unknown; timeZone?: unknown };
  if (dateTime === undefined) {
    return typeof date === 'string' && FORMATO_DIA.test(date) && diaExiste(date) ? { valor: new Date(date), resto: '', diaInteiro: true } : undefined;
  }
  const partes = date === undefined && typeof dateTime === 'string' ? FORMATO_INSTANTE.exec(dateTime.toUpperCase()) : null;
  if (!partes || !diaExiste(partes[1])) return undefined;
  const valor = partes[5] ? new Date(partes[0]) : typeof timeZone === 'string' ? instanteNoFuso(partes[0], timeZone) : undefined;
  return valor && { valor, resto: (partes[4] ?? '').slice(4), diaInteiro: false };
}

/** O dia inteiro não ocupa horário. */
function instanteMarcado(momento: MomentoLido | undefined): Date | undefined {
  return momento?.diaInteiro ? undefined : momento?.valor;
}

/** Os dois do mesmo tipo, e o fim não antes do início. */
function intervaloLegivel(inicio: MomentoLido | undefined, fim: MomentoLido | undefined): boolean {
  if (!inicio || !fim || inicio.diaInteiro !== fim.diaInteiro) return false;
  if (inicio.valor.getTime() !== fim.valor.getTime()) return inicio.valor < fim.valor;
  return inicio.resto <= fim.resto.padEnd(inicio.resto.length, '0');
}

/** R4-779-13: item da lista de alterações, com os campos conferidos. Sem id não há evento; `completo` diz se ele pode ser aplicado. */
function lerEventoAlterado(item: unknown): EventoLido | undefined {
  const bruto = item as Partial<EventoGoogleBruto> | null | undefined;
  if (typeof bruto?.id !== 'string' || !bruto.id) return undefined;
  const texto = (valor: unknown) => (typeof valor === 'string' && valor ? valor : undefined);
  const inicio = lerMomento(bruto.start), fim = lerMomento(bruto.end), htmlLink = texto(bruto.htmlLink);
  return {
    evento: {
      id: bruto.id,
      status: bruto.status as string,
      octaclinConsultaId: texto(bruto.extendedProperties?.private?.octaclinConsultaId),
      inicioEm: instanteMarcado(inicio),
      fimEm: instanteMarcado(fim),
      ...(htmlLink ? { htmlLink } : {})
    },
    // O excluído pode vir só com id e situação.
    completo: SITUACOES_EVENTO_GOOGLE.includes(bruto.status as string) && (bruto.status === 'cancelled' || intervaloLegivel(inicio, fim))
  };
}

/** R4-779-14: o Google manda exatamente um: o da página seguinte ou, só na última, o de sincronização. */
function tokensDaPaginaValidos({ nextPageToken, nextSyncToken }: RespostaListaEventosGoogle): boolean {
  if ((nextPageToken === undefined) === (nextSyncToken === undefined)) return false;
  const token: unknown = nextPageToken ?? nextSyncToken;
  return typeof token === 'string' && token !== '';
}

function textoComparavel(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

/**
 * R4-709-15/45: o evento recuperado pelo 409 tem o conteúdo que esta chamada pediria (intervalo, local, instruções na
 * descrição e convidado). Campo ausente equivale a texto vazio; e-mail sem diferença de caixa. O título fica fora: é
 * fixado na criação da consulta, nenhuma escrita o altera, e a criação e o reprocessamento o formatam de modo
 * diferente (comparar geraria divergência falsa entre dois POSTs da mesma consulta).
 * R4-798-10: o fuso é parte do conteúdo. Ausente ou escrito de outro modo pelo Google, não há prova de igualdade.
 */
function conteudoRecuperadoConfere(evento: EventoGoogleBruto, entrada: CriarEventoGoogleEntrada): boolean {
  const mesmoMomento = (bruto: unknown, esperado: Date) =>
    instanteMarcado(lerMomento(bruto))?.getTime() === esperado.getTime() && (bruto as { timeZone?: unknown }).timeZone === entrada.timezone;
  const convidado = textoComparavel(entrada.emailConvidado).toLowerCase();
  const convidados = (evento.attendees ?? []).map((pessoa) => textoComparavel(pessoa?.email).toLowerCase());
  return (
    mesmoMomento(evento.start, entrada.inicioEm) &&
    mesmoMomento(evento.end, entrada.fimEm) &&
    textoComparavel(evento.description) === textoComparavel(entrada.descricao) &&
    textoComparavel(evento.location) === textoComparavel(entrada.local) &&
    (!convidado || convidados.includes(convidado))
  );
}

/**
 * R4-798-03: o evento lido já é o que o PATCH escreveria. Uma atualização aceita cuja resposta se perdeu termina aqui, sem avisar os
 * convidados outra vez. Na dúvida (texto que o Google reformatou, outro convidado na lista), é diferente, e o PATCH sai.
 */
function eventoEmDia(evento: EventoGoogleBruto, entrada: CriarEventoGoogleEntrada): boolean {
  const convidados = Array.isArray(evento.attendees) ? evento.attendees.length : 0;
  return (
    evento.status === 'confirmed' &&
    evento.extendedProperties?.private?.octaclinConsultaId === entrada.consultaId &&
    textoComparavel(evento.summary) === textoComparavel(entrada.resumo) &&
    convidados === (textoComparavel(entrada.emailConvidado) ? 1 : 0) &&
    conteudoRecuperadoConfere(evento, entrada)
  );
}

/** Id determinístico do evento que o OctaClin cria para a consulta (o mesmo usado no POST idempotente). */
/**
 * R4-709-29: o evento da consulta (id determinístico) existe cancelado no Google. Não é reprocessável: o OctaClin não
 * recria nem restaura o evento por conta própria.
 */
export const MOTIVO_EVENTO_GOOGLE_CANCELADO = 'evento_google_cancelado';

/** R4-798-01: erro fixo do cancelamento que depende de uma conta que não é a conectada hoje. */
export const ERRO_OUTRA_CONTA_GOOGLE = 'O evento pode estar em outra conta do Google; conecte a conta anterior ou confira nela.';

export function identificadorEventoGoogleDaConsulta(consultaId: string): string {
  return `octaclin${createHash('sha256').update(consultaId).digest('hex')}`;
}

/**
 * R4-779-04: identifica a agenda real por trás de `primary` ou do id configurado, sem guardar o id (que é o e-mail da conta).
 * Leva a consulta no hash: serve para comparar envios da mesma consulta, não para juntar consultas da mesma conta.
 */
export function marcaDestinoGoogle(consultaId: string, idRealDoCalendario: string): string {
  return createHash('sha256').update(`${consultaId}:${idRealDoCalendario}`).digest('hex');
}

@Injectable()
export class ServicoGoogleCalendar {
  async criarEvento(entrada: CriarEventoGoogleEntrada): Promise<ResultadoGoogleCalendar> {
    const configuracao = this.obterConfiguracao(entrada.credenciais);
    if (!configuracao) return { sincronizado: false, motivo: 'configuracao_ausente' };

    let enviado = false;
    let enviadoEm = '';
    let visto: { destinoComEvento?: string | null } = {};
    try {
      const accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
      // Sem identificar a agenda o evento sai mesmo assim: o destino fica desconhecido e a remoção pede conferência.
      const destino = entrada.confirmarVigencia
        ? await this.lerDestino(entrada.consultaId, configuracao.calendarId, accessToken).catch(() => null)
        : undefined;
      const bloqueio = await this.conferirAntesDoEnvio(entrada, destino);
      if (bloqueio) return bloqueio;
      const eventId = this.identificadorEvento(entrada.consultaId);
      // R4-709-49: daqui em diante uma falha não prova que o evento deixou de ser criado.
      enviado = true;
      // R4-709-65: instante em que o POST sai; o resultado pode ser gravado muito depois.
      enviadoEm = new Date().toISOString();
      const resposta = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(configuracao.calendarId)}/events?sendUpdates=all`,
        {
          ...opcoesSegurasFetchExterno(),
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(this.montarCorpoEvento(entrada, eventId))
        }
      );
      if (resposta.status === 409) {
        const recuperado = await this.recuperarEventoCriado(configuracao.calendarId, eventId, entrada, accessToken, () => {
          visto = { destinoComEvento: destino ?? null };
        });
        if (recuperado.sincronizado) return { ...recuperado, ...visto };
        return destino && recuperado.motivo === MOTIVO_EVENTO_GOOGLE_CANCELADO ? { ...recuperado, destinoSemEvento: destino } : recuperado;
      }
      const criado = await this.lerRespostaEvento(resposta, configuracao.calendarId, 'criar evento');
      return criado.sincronizado ? { ...criado, criadoAgora: true, destinoComEvento: destino ?? null } : criado;
    } catch (erro) {
      return {
        sincronizado: false,
        motivo: 'falha_google_calendar',
        erro: erro instanceof Error ? erro.message : 'Falha desconhecida ao sincronizar Google Calendar.',
        ...marcaDeRevogada(erro),
        ...(enviado ? { envioIncerto: true as const, envioIniciadoEm: enviadoEm } : {}),
        ...visto
      };
    }
  }

  /**
   * R4-709-49: consulta cancelada sem vínculo cujo POST pode ter criado o evento (resposta perdida). Lê o evento de id
   * determinístico no calendário da conexão: ausente, excluído ou de outra consulta → nada a apagar; ativo e da
   * consulta (marcador) → DELETE pelo fluxo de cancelamento, com o aviso decidido no envio. Falha de leitura ou do
   * DELETE continua incerta (a pendência fica e a próxima tentativa confere de novo).
   * R4-779-04: com `vinculo`, confere e apaga o evento vinculado do mesmo modo (ficha eliminada).
   */
  async cancelarEventoDaConsultaSemVinculo(entrada: CancelamentoConferidoEntrada): Promise<ResultadoGoogleCalendar> {
    const configuracao = this.obterConfiguracao(entrada.credenciais);
    if (!configuracao) return { sincronizado: false, motivo: 'configuracao_ausente', envioIncerto: true };
    try {
      const accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
      // R4-798-21: a falha numa agenda não impede conferir a outra que esta credencial alcança. Resolvida uma, a que falhou continua na lista
      // e fica para a próxima tentativa.
      let falha: (ResultadoGoogleCalendar & { sincronizado: false }) | undefined;
      const tentadas: string[] = [];
      for (const local of this.locaisPossiveis(entrada, configuracao.calendarId)) {
        // O evento visto ativo na que falhou é registrado antes de qualquer pergunta sobre a seguinte: a prova dela é mais nova.
        if (falha?.destinoComEvento !== undefined) {
          const { destinoComEvento, ...resto } = falha;
          await entrada.aoVerAtivo?.(destinoComEvento);
          falha = resto;
        }
        const contexto = { tentadas, calendarIdConfigurado: configuracao.calendarId, accessToken };
        const resultado = await this.resolverNoLocal(entrada, local, contexto).catch(falhaDaConferencia);
        if (!resultado) continue;
        if (resultado.sincronizado || resultado.conferidoNoGoogle || resultado.conexaoRevogada || resultado.motivo === 'ficha_indisponivel') return resultado;
        // Uma falha que pode passar vale mais que a falta de permissão: a mesma conta ainda pode resolver.
        if (!falha || falha.outraAgenda || !resultado.outraAgenda) falha = resultado;
        else if (resultado.destinoComEvento !== undefined) await entrada.aoVerAtivo?.(resultado.destinoComEvento);
      }
      return falha ?? { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_OUTRA_CONTA_GOOGLE, outraAgenda: true };
    } catch (erro) {
      return falhaDaConferencia(erro);
    }
  }

  /**
   * R4-798-16: onde o evento pode estar para esta credencial. O vínculo guarda uma agenda só, e outra cópia pode estar na agenda configurada,
   * de um envio sem resposta; nela, o evento é sempre o do id da consulta. Sem `agendas` não há com que comparar, e vale o vínculo.
   */
  private locaisPossiveis({ consultaId, vinculo, agendas }: BuscaDoEventoGoogle, calendarIdConfigurado: string): LocalDoEventoGoogle[] {
    const configurado = { calendarId: calendarIdConfigurado, eventId: this.identificadorEvento(consultaId) };
    return !vinculo ? [configurado] : !agendas || vinculo.calendarId === calendarIdConfigurado ? [vinculo] : [vinculo, configurado];
  }

  /**
   * R4-798-20: a marca da agenda real, se ela está entre as que faltam. `undefined`: nada a conferir nela. `null`: não há lista com que comparar.
   * A agenda do vínculo fora do alcance desta credencial não é dúvida: falta saber só da configurada. Na configurada, a recusa explícita
   * segue como recusa, porque repetir com a mesma conta não a muda (R4-798-25).
   */
  private async identificarLocal(busca: BuscaDoEventoGoogle, local: LocalDoEventoGoogle, calendarIdConfigurado: string, accessToken: string): Promise<string | null | undefined> {
    if (!busca.agendas) return null;
    const agenda = await this.lerDestino(busca.consultaId, local.calendarId, accessToken).catch((erro: unknown) => {
      if ((erro instanceof AgendaInacessivelError || erro instanceof SemPermissaoError) && local.calendarId !== calendarIdConfigurado) return undefined;
      throw erro;
    });
    return agenda && busca.agendas.includes(agenda) ? agenda : undefined;
  }

  /** Se esta credencial alcança alguma das `agendas`. Lança erro quando não dá para saber. */
  async alcancaAlgumaAgenda(busca: BuscaDoEventoGoogle): Promise<boolean> {
    const configuracao = this.obterConfiguracao(busca.credenciais);
    if (!configuracao) throw new InternalServerErrorException('Google Calendar sem configuracao.');
    const accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
    let falha: unknown;
    for (const local of this.locaisPossiveis(busca, configuracao.calendarId)) {
      try {
        if (await this.identificarLocal(busca, local, configuracao.calendarId, accessToken)) return true;
      } catch (erro) {
        if (!(erro instanceof SemPermissaoError)) falha ??= erro;
      }
    }
    if (falha) throw falha;
    return false;
  }

  /** Identifica a agenda, confere o evento nela e apaga o que for da consulta. `undefined`: nada a fazer nela. */
  private async resolverNoLocal(
    entrada: CancelamentoConferidoEntrada, local: LocalDoEventoGoogle,
    { tentadas, calendarIdConfigurado, accessToken }: { tentadas: string[]; calendarIdConfigurado: string; accessToken: string }
  ): Promise<ResultadoGoogleCalendar | undefined> {
    const agenda = await this.identificarLocal(entrada, local, calendarIdConfigurado, accessToken);
    // O vínculo e a agenda configurada podem ser dois nomes da mesma.
    if (agenda === undefined || (agenda && tentadas.includes(agenda))) return undefined;
    if (!agenda) return this.conferirEApagar(entrada, local, accessToken);
    tentadas.push(agenda);
    const resultado = await this.conferirEApagar(entrada, { ...local, agenda }, accessToken);
    return resultado.sincronizado || resultado.conferidoNoGoogle ? { ...resultado, agendaResolvida: agenda } : resultado;
  }

  private async conferirEApagar(entrada: CancelamentoConferidoEntrada, local: LocalDoEventoGoogle, accessToken: string): Promise<ResultadoGoogleCalendar> {
    const { calendarId, eventId, agenda } = local;
    const resposta = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { ...opcoesSegurasFetchExterno(), headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const nadaAApagar = { sincronizado: false as const, motivo: 'evento_google_ausente', conferidoNoGoogle: true as const };
    // Com vínculo, o evento existiu e o cancelamento está cumprido, como no 410 do DELETE.
    const excluido = async (): Promise<ResultadoGoogleCalendar> => ({
      ...(entrada.vinculo ? { sincronizado: true, calendarId, eventId } : nadaAApagar), ...await this.confirmarDestino(entrada.consultaId, local, accessToken)
    });
    // R4-709-54: 404 pode anteceder o fim do POST incerto no Google (o registrador decide pela janela); 410 e o
    // evento cancelado mostram que ele existiu.
    let evento: EventoGoogleBruto | undefined;
    if (resposta.status === 404) {
      // R4-709-58/59/60: o Google também responde 404 a calendário inacessível, o acesso pode voltar entre duas
      // chamadas e o marcador pode ter sido removido ou trocado por fora. A ausência só vale numa observação nova que
      // cubra o id independentemente do marcador: a listagem completa do mesmo calendário de tudo que mudou desde
      // antes do envio incerto (updatedMin, com excluídos). Um evento criado depois desse instante tem `updated`
      // posterior a ele. Sem o momento do envio, listagem não-ok, ilegível, com item sem id, ou maior que o teto de
      // páginas, a conferência é inconclusiva.
      const desde = Date.parse(String(entrada.envioIncertoDesde ?? ''));
      if (!Number.isFinite(desde)) throw new InternalServerErrorException('Momento do envio ausente ao conferir evento Google Calendar.');
      // R4-709-63: updatedMin antigo demais para o Google (410 updatedMinTooLongAgo na primeira página) → a mesma
      // observação sobre o calendário inteiro (com excluídos), no mesmo teto de páginas.
      const listado =
        (await this.listarAlteradosDesde(
          calendarId,
          accessToken,
          new Date(desde - MARGEM_LISTAGEM_ENVIO_INCERTO_MS).toISOString(),
          eventId
        )) ?? (await this.listarAlteradosDesde(calendarId, accessToken, undefined, eventId));
      if (!listado) throw new InternalServerErrorException('Listagem inconclusiva ao conferir evento Google Calendar.');
      if (!listado.evento) return { ...nadaAApagar, eventoNaoEncontrado: true, naoEncontradoEm: listado.observadoEm, ...(agenda ? { agendaConferida: agenda } : {}) };
      evento = listado.evento;
    } else {
      if (resposta.status === 410) return await excluido();
      if (!resposta.ok) throw await falhaDaResposta(resposta, `Falha ao conferir evento Google Calendar: HTTP ${resposta.status}.`);
      evento = (await lerJsonSemConteudoRemoto(resposta)) as EventoGoogleBruto | undefined;
      // R4-709-53: corpo ilegível, vazio ou de outro id não prova nada sobre o evento: conferência inconclusiva.
      if (!evento || typeof evento !== 'object' || evento.id !== eventId) {
        throw new InternalServerErrorException('Resposta ilegivel ao conferir evento Google Calendar.');
      }
    }
    if (evento.status === 'cancelled') return await excluido();
    // R4-779-11: daqui em diante o evento foi visto ativo. Sem o DELETE confirmado, todo resultado leva isso junto.
    const continuaLa = async (falha: { erro?: string; motivo: string; envioIncerto?: true; outraAgenda?: true; conexaoRevogada?: true }) => ({
      ...falha, sincronizado: false as const, destinoComEvento: agenda ?? await this.agendaDoEventoVisto(entrada.consultaId, calendarId, accessToken)
    });
    if (evento.extendedProperties?.private?.octaclinConsultaId !== entrada.consultaId) {
      return await continuaLa({ motivo: 'falha_google_calendar', erro: 'Evento do Google Calendar nao pertence a consulta.' });
    }
    // R4-779-08: o DELETE vale só para a versão em que o marcador foi conferido. Sem ela, ou se mudou, confere de novo depois.
    if (typeof evento.etag !== 'string' || !evento.etag) {
      return await continuaLa({ motivo: 'falha_google_calendar', erro: 'Versao ausente ao conferir evento Google Calendar.', envioIncerto: true });
    }
    const cancelado = await this.cancelarEvento({
      consultaId: entrada.consultaId,
      calendarId,
      eventId,
      agenda,
      versao: evento.etag,
      credenciais: entrada.credenciais,
      decidirAvisoNoEnvio: entrada.decidirAvisoNoEnvio
    });
    return cancelado.sincronizado ? cancelado : await continuaLa({ ...cancelado, envioIncerto: true });
  }

  /**
   * R4-709-60/61: lista, página a página, os eventos do calendário alterados desde `updatedMin` (com excluídos) e
   * procura o id. Toda página precisa ser legível, com `items` em lista e cada item com id; `observadoEm` é o instante
   * da primeira página (o mais conservador para a janela do registrador). Lança erro quando a listagem é inconclusiva.
   * R4-709-63: sem `updatedMin`, lista o calendário inteiro. Devolve `undefined` só quando a primeira página com
   * `updatedMin` recebe 410 com o motivo `updatedMinTooLongAgo` (o chamador repete sem `updatedMin`); qualquer outro
   * 410, corpo ilegível, ou 410 numa página seguinte ou na listagem completa é inconclusivo.
   */
  private async listarAlteradosDesde(
    calendarId: string,
    accessToken: string,
    updatedMin: string | undefined,
    eventId: string
  ): Promise<{ evento?: EventoGoogleBruto; observadoEm: string } | undefined> {
    let observadoEm: string | undefined;
    let pageToken: string | undefined;
    for (let pagina = 0; pagina < MAX_PAGINAS_LISTAGEM_ENVIO_INCERTO; pagina += 1) {
      const parametros = new URLSearchParams(updatedMin ? { updatedMin } : {});
      parametros.set('showDeleted', 'true');
      parametros.set('maxResults', '250');
      if (pageToken) parametros.set('pageToken', pageToken);
      const resposta = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${parametros.toString()}`,
        { ...opcoesSegurasFetchExterno(), headers: { Authorization: `Bearer ${accessToken}` } }
      );
      observadoEm ??= new Date(Date.now()).toISOString();
      if (resposta.status === 410 && updatedMin && pagina === 0 && (await updatedMinAntigoDemais(resposta))) return undefined;
      if (!resposta.ok) throw await falhaDaResposta(resposta, `Calendario nao confirmado ao conferir evento Google Calendar: HTTP ${resposta.status}.`);
      const corpo = (await lerJsonSemConteudoRemoto(resposta)) as RespostaListaEventosGoogle | undefined;
      const itens = corpo && typeof corpo === 'object' && Array.isArray(corpo.items) ? (corpo.items as unknown[]) : undefined;
      // R4-779-11: um item quebrado tira o valor da página como prova de ausência, não o do evento ativo que está nela.
      const ativo = (itens as Array<EventoGoogleBruto | null> | undefined)?.find((item) => eventoAtivo(item, eventId));
      if (ativo) return { evento: ativo, observadoEm };
      const proxima = corpo?.nextPageToken;
      if (
        !itens ||
        !itens.every((item) => Boolean(item) && typeof item === 'object' && typeof (item as EventoGoogleBruto).id === 'string' && (item as EventoGoogleBruto).id !== '') ||
        (proxima !== undefined && (typeof proxima !== 'string' || proxima === ''))
      ) {
        throw new InternalServerErrorException('Listagem inconclusiva ao conferir evento Google Calendar.');
      }
      const evento = (itens as EventoGoogleBruto[]).find((item) => item.id === eventId);
      if (evento) return { evento, observadoEm };
      if (proxima === undefined) return { observadoEm };
      pageToken = proxima;
    }
    throw new InternalServerErrorException('Listagem longa demais ao conferir evento Google Calendar.');
  }

  async atualizarEvento(entrada: AtualizarEventoGoogleEntrada): Promise<ResultadoGoogleCalendar> {
    const configuracao = this.obterConfiguracao(entrada.credenciais, entrada.calendarId);
    if (!configuracao) return { sincronizado: false, motivo: 'configuracao_ausente' };

    let accessToken = '';
    // R4-779-11: a última resposta que identificou o evento o mostrou ativo. Uma que não o identifica não muda isso.
    let visto = false;
    const aoLer = (evento: RespostaEventoGoogle) => { if (evento.id === entrada.eventId) visto = evento.status !== 'cancelled'; };
    const enviar = async (): Promise<ResultadoGoogleCalendar> => {
      accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
      const urlEvento = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(entrada.calendarId)}/events/${encodeURIComponent(entrada.eventId)}`;
      const condicional = Boolean(entrada.confirmarVigencia);
      for (let tentativa = 1; ; tentativa += 1) {
        const atual = condicional ? await this.lerEventoComVersao(urlEvento, accessToken, aoLer) : undefined;
        if (atual && eventoEmDia(atual, entrada)) {
          return { sincronizado: true, calendarId: entrada.calendarId, eventId: entrada.eventId, ...(atual.htmlLink ? { htmlLink: atual.htmlLink } : {}) };
        }
        const bloqueio = await this.conferirAntesDoEnvio(entrada);
        if (bloqueio) return bloqueio;
        const resposta = await fetch(`${urlEvento}?sendUpdates=all`, {
          ...opcoesSegurasFetchExterno(),
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            ...(atual ? { 'If-Match': atual.etag } : {})
          },
          body: JSON.stringify(this.montarCorpoEvento(entrada))
        });
        if (condicional && resposta.status === 412 && tentativa < TENTATIVAS_PATCH_CONDICIONAL) continue;
        return await this.lerRespostaEvento(resposta, entrada.calendarId, 'atualizar evento', aoLer);
      }
    };
    const resultado = await enviar().catch(async (erro: unknown): Promise<ResultadoGoogleCalendar> => {
      const falha = { sincronizado: false as const, motivo: 'falha_google_calendar' };
      if (entrada.agendas && erro instanceof EventoNaoEncontradoError) {
        // R4-798-16: a agenda do vínculo fora do alcance de uma credencial que usa outra agenda também é de outra conta.
        const deOutra = await this.lerDestino(entrada.consultaId, entrada.calendarId, accessToken).then(
          (agenda) => !entrada.agendas?.includes(agenda),
          (motivo: unknown) => motivo instanceof SemPermissaoError || (motivo instanceof AgendaInacessivelError && configuracao.calendarId !== entrada.calendarId)
        );
        if (deOutra) return { ...falha, erro: ERRO_OUTRA_CONTA_GOOGLE, outraAgenda: true };
      }
      return { ...falha, erro: erro instanceof Error ? erro.message : 'Falha desconhecida ao atualizar Google Calendar.', ...marcaDeRevogada(erro), ...deOutraConta(erro) };
    });
    return visto ? { ...resultado, destinoComEvento: await this.agendaDoEventoVisto(entrada.consultaId, entrada.calendarId, accessToken) } : resultado;
  }

  /**
   * R4-691-44 / R4-709-48: conferências imediatamente antes do POST ou do PATCH. A releitura da ficha vem antes e a
   * decisão sob o lock ficha → consulta (que também vê a ficha) é a última espera de banco antes do envio: uma
   * mudança gravada durante a releitura (exclusão, remarcação, cancelamento, ficha) é vista pela decisão.
   */
  private async conferirAntesDoEnvio(entrada: CriarEventoGoogleEntrada, destino?: string | null): Promise<ResultadoGoogleCalendar | undefined> {
    if (entrada.confirmarNoEnvio && !(await entrada.confirmarNoEnvio())) return { sincronizado: false, motivo: 'ficha_indisponivel' };
    if (!entrada.confirmarVigencia) return undefined;
    const decisao = await entrada.confirmarVigencia(destino);
    if (decisao === 'vigente') return undefined;
    return { sincronizado: false, motivo: decisao === 'ficha_indisponivel' ? 'ficha_indisponivel' : 'remarcacao_superada' };
  }

  /** Id real da agenda (é o e-mail da conta): só em memória, para calcular a marca de várias consultas com uma leitura. */
  async lerAgenda(credenciais?: CredenciaisGoogleCalendar, calendarId?: string): Promise<string> {
    const configuracao = this.obterConfiguracao(credenciais, calendarId);
    if (!configuracao) throw new InternalServerErrorException('Google Calendar sem configuracao.');
    const accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
    return this.lerIdDaAgenda(calendarId ?? configuracao.calendarId, accessToken);
  }

  /**
   * R4-779-05: identifica a configuração da agenda compartilhada em uso. Qualquer troca (cliente, credencial ou agenda) muda o valor.
   * Ausente: ela não está configurada por inteiro.
   */
  versaoDaAgendaCompartilhada(): Buffer | undefined {
    const configuracao = this.obterConfiguracao();
    if (!configuracao) return undefined;
    const { clientId, clientSecret, refreshToken, calendarId } = configuracao;
    return createHash('sha256').update(JSON.stringify(['agenda-compartilhada', clientId, clientSecret, refreshToken, calendarId])).digest();
  }

  /** A agenda em que a exclusão acabou de ser confirmada, com a mesma credencial. Só vale para o id que o OctaClin envia. */
  private async confirmarDestino(
    consultaId: string, { calendarId, eventId, agenda }: LocalDoEventoGoogle, accessToken: string
  ): Promise<{ destinoSemEvento?: string }> {
    if (eventId !== this.identificadorEvento(consultaId)) return {};
    if (agenda) return { destinoSemEvento: agenda };
    return this.lerDestino(consultaId, calendarId, accessToken).then((destinoSemEvento) => ({ destinoSemEvento }), () => ({}));
  }

  /** R4-779-11: a agenda em que o evento acabou de ser visto ativo, com a mesma credencial. Nula: não deu para identificá-la. */
  private agendaDoEventoVisto(consultaId: string, calendarId: string, accessToken: string): Promise<string | null> {
    return this.lerDestino(consultaId, calendarId, accessToken).catch(() => null);
  }

  private async lerDestino(consultaId: string, calendarId: string, accessToken: string): Promise<string> {
    return marcaDestinoGoogle(consultaId, await this.lerIdDaAgenda(calendarId, accessToken));
  }

  private async lerIdDaAgenda(calendarId: string, accessToken: string): Promise<string> {
    const resposta = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}`,
      { ...opcoesSegurasFetchExterno(), headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const corpo = resposta.ok ? ((await lerJsonSemConteudoRemoto(resposta)) as { id?: unknown } | undefined) : undefined;
    // `primary` de volta seria o apelido, não a agenda: serviria a qualquer conta.
    if (typeof corpo?.id !== 'string' || !corpo.id.trim() || corpo.id === 'primary') {
      const mensagem = `Falha ao identificar agenda Google Calendar: HTTP ${resposta.status}.`;
      throw resposta.status === 404 ? new AgendaInacessivelError(mensagem) : await falhaDaResposta(resposta, mensagem);
    }
    return corpo.id;
  }

  /** R4-691-43: o evento com a etag atual, para o PATCH condicional. Sem etag, a escrita não é feita. */
  private async lerEventoComVersao(
    urlEvento: string, accessToken: string, aoLer: (evento: RespostaEventoGoogle) => void
  ): Promise<EventoGoogleBruto & { etag: string }> {
    const resposta = await fetch(urlEvento, {
      ...opcoesSegurasFetchExterno(),
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const falha = new (resposta.status === 404 ? EventoNaoEncontradoError : InternalServerErrorException)(`Falha ao ler versao do evento Google Calendar: HTTP ${resposta.status}.`);
    // R4-709-05: status antes do corpo; corpo que não é JSON vira a mesma mensagem fixa, sem conteúdo remoto.
    if (!resposta.ok) throw resposta.status === 404 ? falha : await falhaDaResposta(resposta, falha.message);
    const corpo = (await lerJsonSemConteudoRemoto(resposta)) as EventoGoogleBruto | undefined;
    if (corpo && typeof corpo === 'object') aoLer(corpo);
    if (typeof corpo?.etag !== 'string' || !corpo.etag) throw falha;
    return corpo as EventoGoogleBruto & { etag: string };
  }

  async cancelarEvento(entrada: CancelarEventoGoogleEntrada): Promise<ResultadoGoogleCalendar> {
    const configuracao = this.obterConfiguracao(entrada.credenciais, entrada.calendarId);
    if (!configuracao) return { sincronizado: false, motivo: 'configuracao_ausente' };

    try {
      const accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
      const decisao = entrada.decidirAvisoNoEnvio ? await entrada.decidirAvisoNoEnvio() : 'notificar';
      if (decisao === 'abortar') return { sincronizado: false, motivo: 'ficha_indisponivel' };
      const silencioso = decisao === 'silencioso' || entrada.notificarConvidados === false;
      const resposta = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(entrada.calendarId)}/events/${encodeURIComponent(entrada.eventId)}?sendUpdates=${silencioso ? 'none' : 'all'}`,
        {
          ...opcoesSegurasFetchExterno(),
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}`, ...(entrada.versao ? { 'If-Match': entrada.versao } : {}) }
        }
      );
      // R4-798-01: não está na agenda do vínculo com esta credencial. Não prova nada sozinho; quem chama confere.
      if (resposta.status === 404) {
        return { sincronizado: false, motivo: 'falha_google_calendar', erro: 'Falha ao cancelar evento Google Calendar: HTTP 404.', eventoNaoEncontrado: true };
      }
      if (!resposta.ok && resposta.status !== 410) {
        throw await falhaDaResposta(resposta, `Falha ao cancelar evento Google Calendar: HTTP ${resposta.status}.`);
      }
      return {
        sincronizado: true, calendarId: entrada.calendarId, eventId: entrada.eventId,
        ...(entrada.consultaId ? await this.confirmarDestino(entrada.consultaId, entrada, accessToken) : {})
      };
    } catch (erro) {
      return {
        sincronizado: false,
        motivo: 'falha_google_calendar',
        erro: erro instanceof Error ? erro.message : 'Falha desconhecida ao cancelar Google Calendar.',
        ...marcaDeRevogada(erro),
        ...deOutraConta(erro)
      };
    }
  }

  /** `aoLerPagina` recebe cada página antes de a seguinte ser pedida: o que ela mostrou vale mesmo que a lista falhe depois (R4-779-11). */
  async listarEventosAlterados(
    credenciais: CredenciaisGoogleCalendar,
    syncToken?: string,
    aoLerPagina?: (eventos: EventoGoogleAlterado[]) => Promise<void>
  ): Promise<{
    eventos: EventoGoogleAlterado[];
    proximoSyncToken?: string;
    janelaInicial?: JanelaSincronizacaoGoogleCalendar;
  }> {
    const accessToken = await this.obterAccessToken(credenciais.clientId, credenciais.clientSecret, credenciais.refreshToken);
    const eventos: EventoGoogleAlterado[] = [];
    let proximoSyncToken: string | undefined;
    let pageToken: string | undefined;
    const agora = new Date();
    const janelaInicial = syncToken
      ? undefined
      : {
          inicioEm: new Date(agora.getTime() - JANELA_INICIAL_SINCRONIZACAO_DIAS * 24 * 60 * 60 * 1000),
          fimEm: new Date(agora.getTime() + HORIZONTE_INICIAL_SINCRONIZACAO_DIAS * 24 * 60 * 60 * 1000)
        };

    do {
      const parametros = new URLSearchParams({ showDeleted: 'true', singleEvents: 'true' });
      if (syncToken) {
        parametros.set('syncToken', syncToken);
      } else if (janelaInicial) {
        parametros.set('timeMin', janelaInicial.inicioEm.toISOString());
        parametros.set('timeMax', janelaInicial.fimEm.toISOString());
      }
      if (pageToken) parametros.set('pageToken', pageToken);

      const resposta = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(credenciais.calendarId)}/events?${parametros.toString()}`,
        { ...opcoesSegurasFetchExterno(), headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!resposta.ok) {
        if (resposta.status === 410) throw new SyncTokenExpiradoError();
        throw new InternalServerErrorException(`Falha ao listar eventos alterados: HTTP ${resposta.status}.`);
      }

      const corpo = (await lerJsonSemConteudoRemoto(resposta)) as RespostaListaEventosGoogle | null | undefined;
      const itens: unknown = corpo?.items;
      const lidos = Array.isArray(itens) ? itens.map(lerEventoAlterado) : [];
      // R4-779-11: observar é tolerante, porque basta o id para saber que o evento está lá.
      await aoLerPagina?.(lidos.flatMap((lido) => (lido ? [lido.evento] : [])));
      // R4-779-13: agir é estrito. Uma página que não se lê por inteiro derruba a lista, e o chamador mantém o token.
      if (!corpo || !Array.isArray(itens) || !lidos.every((lido) => lido?.completo) || !tokensDaPaginaValidos(corpo)) {
        throw new InternalServerErrorException('Listagem ilegivel ao sincronizar Google Calendar.');
      }
      eventos.push(...lidos.map((lido) => (lido as EventoLido).evento));

      proximoSyncToken = corpo.nextSyncToken;
      pageToken = corpo.nextPageToken;
    } while (pageToken);

    return { eventos, proximoSyncToken, janelaInicial };
  }

  async criarCanalWatch(
    credenciais: CredenciaisGoogleCalendar,
    canalId: string,
    urlWebhook: string,
    token: string
  ): Promise<{ recursoId: string; expiraEm: Date }> {
    const accessToken = await this.obterAccessToken(credenciais.clientId, credenciais.clientSecret, credenciais.refreshToken);
    const resposta = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(credenciais.calendarId)}/events/watch`,
      {
        ...opcoesSegurasFetchExterno(),
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: canalId, type: 'web_hook', address: urlWebhook, token })
      }
    );
    const corpo = (await resposta.json()) as { resourceId?: string; expiration?: string; error?: { message?: string } };
    if (!resposta.ok || !corpo.resourceId) {
      throw new InternalServerErrorException(`Falha ao criar canal de watch: HTTP ${resposta.status}.`);
    }
    return { recursoId: corpo.resourceId, expiraEm: new Date(Number(corpo.expiration ?? Date.now())) };
  }

  async pararCanalWatch(credenciais: CredenciaisGoogleCalendar, canalId: string, recursoId: string): Promise<void> {
    const accessToken = await this.obterAccessToken(credenciais.clientId, credenciais.clientSecret, credenciais.refreshToken);
    await fetch('https://www.googleapis.com/calendar/v3/channels/stop', {
      ...opcoesSegurasFetchExterno(),
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: canalId, resourceId: recursoId })
    });
  }

  private obterConfiguracao(credenciais?: CredenciaisGoogleCalendar, calendarIdPreferencial?: string) {
    if (credenciais) return credenciais;

    const clientId = textoEnv(process.env.GOOGLE_CALENDAR_CLIENT_ID);
    const clientSecret = textoEnv(process.env.GOOGLE_CALENDAR_CLIENT_SECRET);
    const refreshToken = textoEnv(process.env.GOOGLE_CALENDAR_REFRESH_TOKEN);
    const calendarId = calendarIdPreferencial ?? textoEnv(process.env.GOOGLE_CALENDAR_ID) ?? 'primary';

    if (!clientId || !clientSecret || !refreshToken) {
      return undefined;
    }

    return { clientId, clientSecret, refreshToken, calendarId };
  }

  private montarCorpoEvento(entrada: CriarEventoGoogleEntrada, eventId?: string) {
    const emailConvidado = entrada.emailConvidado?.trim();
    return {
      ...(eventId ? { id: eventId } : {}),
      summary: entrada.resumo,
      description: entrada.descricao,
      location: entrada.local,
      ...(emailConvidado ? { attendees: [{ email: emailConvidado }] } : {}),
      start: { dateTime: entrada.inicioEm.toISOString(), timeZone: entrada.timezone },
      end: { dateTime: entrada.fimEm.toISOString(), timeZone: entrada.timezone },
      extendedProperties: { private: { octaclinConsultaId: entrada.consultaId } }
    };
  }

  private identificadorEvento(consultaId: string): string {
    return identificadorEventoGoogleDaConsulta(consultaId);
  }

  private async recuperarEventoCriado(
    calendarId: string,
    eventId: string,
    entrada: CriarEventoGoogleEntrada,
    accessToken: string,
    aoVerAtivo: () => void
  ): Promise<ResultadoGoogleCalendar> {
    const consultaId = entrada.consultaId;
    const resposta = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { ...opcoesSegurasFetchExterno(), headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const evento = (await resposta.json()) as EventoGoogleBruto & { error?: { message?: string } };
    if (!resposta.ok) {
      throw new InternalServerErrorException(
        `Falha ao recuperar evento Google Calendar idempotente: HTTP ${resposta.status}.`
      );
    }
    // R4-779-11: vale mesmo que o marcador tenha sido trocado: o id é o da consulta.
    if (eventoAtivo(evento, eventId)) aoVerAtivo();
    const marcador = evento.extendedProperties?.private?.octaclinConsultaId;
    // R4-709-24/29: evento cancelado no Google não é um evento ativo da consulta: sem vínculo e com resultado
    // próprio, não reprocessável (o mesmo id continua cancelado; repetir o POST só repete o 409).
    // R4-709-46: o Google pode devolver o registro excluído só com id e status. Sem marcador, a correlação é o id
    // determinístico exato, lido no calendário autorizado desta chamada; marcador presente e divergente continua falha.
    if (evento.status === 'cancelled' && (marcador === consultaId || (marcador === undefined && evento.id === eventId))) {
      return { sincronizado: false, motivo: MOTIVO_EVENTO_GOOGLE_CANCELADO };
    }
    if (marcador !== consultaId) {
      throw new InternalServerErrorException(
        'Falha ao recuperar evento Google Calendar idempotente: evento existente nao pertence a consulta.'
      );
    }
    if (evento.status === 'cancelled') return { sincronizado: false, motivo: MOTIVO_EVENTO_GOOGLE_CANCELADO };
    // R4-709-15/45: o 409 só prova que o evento existe. O conteúdo pedido por esta chamada não foi escrito; sem o
    // mesmo intervalo, local, instruções (descrição) e convidado, o resultado não pode ser publicado como
    // sincronizado: o vínculo vale e o conteúdo fica para o PATCH condicional (falha reprocessável).
    const confere = conteudoRecuperadoConfere(evento, entrada);
    return {
      sincronizado: true,
      calendarId,
      eventId: evento.id,
      htmlLink: evento.htmlLink,
      ...(confere ? {} : { conteudoDivergente: true as const })
    };
  }

  private async lerRespostaEvento(
    resposta: Response, calendarId: string, acao: string, aoLer?: (evento: RespostaEventoGoogle) => void
  ): Promise<ResultadoGoogleCalendar> {
    const falha = new InternalServerErrorException(`Falha ao ${acao} Google Calendar: HTTP ${resposta.status}.`);
    // R4-709-05: status antes do corpo; corpo que não é JSON vira a mesma mensagem fixa, sem conteúdo remoto.
    if (!resposta.ok) throw await falhaDaResposta(resposta, falha.message);
    const corpo = (await lerJsonSemConteudoRemoto(resposta)) as RespostaEventoGoogle | undefined;
    if (!corpo?.id) throw falha;
    aoLer?.(corpo);
    return { sincronizado: true, calendarId, eventId: corpo.id, htmlLink: corpo.htmlLink };
  }

  private async obterAccessToken(clientId: string, clientSecret: string, refreshToken: string): Promise<string> {
    const tokenUri = endpointTokenGoogleSeguro(textoEnv(process.env.GOOGLE_CALENDAR_TOKEN_URI));
    const resposta = await fetch(tokenUri, {
      ...opcoesSegurasFetchExterno(),
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      })
    });
    const corpo = (await resposta.json()) as RespostaTokenGoogle;

    if (!resposta.ok || !corpo.access_token) {
      if (corpo.error === 'invalid_grant') throw new TokenRevogadoError();
      throw new InternalServerErrorException(`Falha ao renovar token Google Calendar: HTTP ${resposta.status}.`);
    }

    return corpo.access_token;
  }
}
