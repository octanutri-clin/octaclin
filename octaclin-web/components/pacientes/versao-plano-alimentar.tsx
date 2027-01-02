'use client';

/** Resumo de uma versão do plano e o que o paciente registrou nela. */
import { Botao } from '@/components/ui/botao';
import type {
  AcompanhamentoVersaoPlanoApi,
  PlanoAlimentarApi,
  ResumoNutricionalPlanoApi,
  VersaoPlanoAlimentarApi
} from '@/lib/plano-alimentar-api';
import { localizarAtivacaoRefeicao } from '@/lib/ativacao-plano';
import { novasPreferenciasApresentacaoPlano } from '@/lib/preferencias-apresentacao-plano';
import { formatarData, formatarNumero } from './formulario-plano-alimentar';

export function ResumoMacrosVersao({ rotulo, numero, resumo }: { rotulo: string; numero: number; resumo?: ResumoNutricionalPlanoApi }) {
  const metricas = [
    { nome: 'Energia', valor: resumo?.energiaKcal, unidade: 'kcal', casas: 0 },
    { nome: 'Proteínas', valor: resumo?.proteinasG, unidade: 'g', casas: 1 },
    { nome: 'Carboidratos', valor: resumo?.carboidratosG, unidade: 'g', casas: 1 },
    { nome: 'Gorduras', valor: resumo?.gordurasG, unidade: 'g', casas: 1 }
  ];
  const rotuloEstado = resumo?.estado === 'completo'
    ? 'Totais salvos dos alimentos previstos'
    : resumo?.estado === 'incompleto'
      ? 'Dados incompletos'
      : resumo?.estado === 'sem_snapshot'
        ? 'Sem resumo salvo'
        : 'Resumo indisponível';

  return (
    <div className="mt-2 rounded-md border border-linha bg-white px-3 py-2 text-xs text-tinta">
      <p className="font-semibold">{rotulo} v{numero} · Salvo</p>
      <p className="mt-1 text-texto-suave">{rotuloEstado}</p>
      <p className="mt-1 text-texto-suave">Resumo salvo da versão; pode incluir refeições atualmente ocultas. Os totais ativos aparecem no plano selecionado.</p>
      {resumo?.estado === 'completo' || resumo?.estado === 'incompleto' ? (
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
          {metricas.map((metrica) => {
            const valorValido = typeof metrica.valor === 'number' && Number.isFinite(metrica.valor) && metrica.valor >= 0;
            return (
              <div key={metrica.nome}>
                <dt className="text-texto-suave">{metrica.nome}</dt>
                <dd className="font-medium">{valorValido ? formatarNumero(metrica.valor, metrica.casas) : '—'} {metrica.unidade}</dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </div>
  );
}

export function ControleAtivacao({ rotulo, ativo, desabilitado, aoAlternar }: { rotulo: string; ativo: boolean; desabilitado?: boolean; aoAlternar: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ativo}
      aria-label={`${rotulo}: ${ativo ? 'visível para o paciente' : 'oculto do paciente'}`}
      disabled={desabilitado}
      onClick={aoAlternar}
      className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-tinta focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span aria-hidden="true" className={`relative h-6 w-11 rounded-full transition-colors ${ativo ? 'bg-primaria' : 'bg-texto-suave'}`}>
        <span className={`absolute left-0 top-1 h-4 w-4 rounded-full bg-white transition-transform ${ativo ? 'translate-x-6' : 'translate-x-1'}`} />
      </span>
      <span>{ativo ? 'Visível' : 'Oculto'}</span>
    </button>
  );
}

export function ResumoVersao({ plano, versao, podeAlterarVisibilidade = false, aoAlternarRefeicao, operacaoPendente = false }: {
  plano: PlanoAlimentarApi;
  versao: VersaoPlanoAlimentarApi;
  podeAlterarVisibilidade?: boolean;
  aoAlternarRefeicao?: (identidadeId: string, ativo: boolean) => void;
  operacaoPendente?: boolean;
}) {
  const preferencias = versao.preferenciasApresentacao?.profissional ?? {
    ...novasPreferenciasApresentacaoPlano().profissional,
    substituicoesExpandidas: true
  };
  return (
    <article className={`grid rounded-md border border-linha bg-white ${preferencias.modoCompacto ? 'gap-3 p-3' : 'gap-5 p-5'}`}>
      <header className="border-b border-linha pb-4">
        <p className="text-xs font-semibold uppercase text-primaria">Plano alimentar</p>
        <h2 className="mt-1 text-xl font-semibold text-tinta">{plano.titulo}</h2>
        <p className="mt-1 text-sm text-texto-suave">
          Versão {versao.numero} - {versao.status === 'publicada' ? `publicada em ${formatarData(versao.publicadaEm)}` : versao.status === 'descartada' ? `descartada em ${formatarData(versao.descartadaEm)}` : 'rascunho em consulta'}
        </p>
      </header>
      {versao.apresentacaoEstado === 'indisponivel' ? (
        <p role="alert" className="rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm text-alerta-forte">As preferências de apresentação desta versão não puderam ser lidas. A versão clínica continua disponível para o profissional; use a prévia autorizada do paciente somente após reconferir a configuração.</p>
      ) : null}
      <section>
        <h3 className="text-sm font-semibold text-tinta">Objetivo</h3>
        <p className="mt-1 whitespace-pre-wrap text-sm text-texto-suave">{versao.objetivos}</p>
      </section>
      {versao.calculo && preferencias.macros ? (
        <section className="grid gap-3 rounded-md bg-superficie p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-xs text-texto-suave">Meta energética</p><p className="text-lg font-semibold text-tinta">{formatarNumero(versao.calculo.metaEnergeticaKcal)} kcal</p></div>
          <div><p className="text-xs text-texto-suave">Carboidratos</p><p className="text-lg font-semibold text-tinta">{formatarNumero(versao.calculo.metasMacronutrientes.carboidratosG, 1)} g</p></div>
          <div><p className="text-xs text-texto-suave">Proteínas</p><p className="text-lg font-semibold text-tinta">{formatarNumero(versao.calculo.metasMacronutrientes.proteinasG, 1)} g</p></div>
          <div><p className="text-xs text-texto-suave">Gorduras</p><p className="text-lg font-semibold text-tinta">{formatarNumero(versao.calculo.metasMacronutrientes.gordurasG, 1)} g</p></div>
        </section>
      ) : null}
      <div className="grid gap-4">
        {versao.refeicoes.map((refeicao) => (
          <section key={refeicao.id} className="break-inside-avoid border-t border-linha pt-4 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <h3 className="text-base font-semibold text-tinta">{refeicao.nome}</h3>
                {preferencias.horario && refeicao.horarioLocal ? <p className="text-sm text-texto-suave">{refeicao.horarioLocal.slice(0, 5)}</p> : null}
              </div>
              {podeAlterarVisibilidade && versao.id === plano.current?.id ? (() => {
                const estado = localizarAtivacaoRefeicao(versao, refeicao.id);
                return estado ? <ControleAtivacao rotulo={`Visibilidade da refeição ${refeicao.nome || 'sem nome'}`} ativo={estado.ativa} desabilitado={operacaoPendente || !aoAlternarRefeicao} aoAlternar={() => aoAlternarRefeicao?.(estado.identidadeId, !estado.ativa)} />
                  : <span className="text-xs text-alerta-forte">Estado de visibilidade indisponível</span>;
              })() : null}
            </div>
            {preferencias.orientacoes && refeicao.orientacoes ? <p className="mt-1 whitespace-pre-wrap text-sm text-texto-suave">{refeicao.orientacoes}</p> : null}
            <ul className="mt-3 grid gap-2">
              {refeicao.itens.map((item) => (
                <li key={item.id} className="text-sm text-tinta">
                  <span className="font-medium">{item.descricao}</span>{preferencias.medidasCaseiras ? ` - ${formatarNumero(item.quantidade, 1)} ${item.unidade}` : ''} ({formatarNumero(item.porcaoGramas, 1)} g)
                  {item.substituicoes.length ? (
                    <details className="mt-1 pl-3 text-xs text-texto-suave" open={preferencias.substituicoesExpandidas || undefined}>
                      <summary className="cursor-pointer">Substituições ({item.substituicoes.length})</summary>
                      <p className="mt-1">{item.substituicoes.map((substituicao) => `${substituicao.descricao} (${preferencias.medidasCaseiras ? `${formatarNumero(substituicao.quantidade, 1)} ${substituicao.unidade}; ` : ''}${formatarNumero(substituicao.porcaoGramas, 1)} g)`).join(' · ')}</p>
                    </details>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {preferencias.orientacoes && versao.observacoes ? <section className="border-t border-linha pt-4"><h3 className="text-sm font-semibold text-tinta">Observações</h3><p className="mt-1 whitespace-pre-wrap text-sm text-texto-suave">{versao.observacoes}</p></section> : null}
    </article>
  );
}

export type GrupoPaginacaoAcompanhamento = 'checkins' | 'questionarios' | 'escolhas';

export interface PaginasAcompanhamento {
  checkins: number;
  questionarios: number;
  escolhas: number;
}

export const paginasIniciaisAcompanhamento: PaginasAcompanhamento = {
  checkins: 1,
  questionarios: 1,
  escolhas: 1
};

export function ControlesPaginacaoAcompanhamento({
  rotulo,
  pagina,
  limite,
  total,
  aoMudarPagina
}: {
  rotulo: string;
  pagina: number;
  limite: number;
  total: number;
  aoMudarPagina: (pagina: number) => void;
}) {
  if (total <= limite) return null;
  const temProxima = pagina * limite < total;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Botao
        type="button"
        variante="fantasma"
        tamanho="sm"
        aria-label={`Página anterior de ${rotulo}`}
        disabled={pagina <= 1}
        onClick={() => aoMudarPagina(pagina - 1)}
      >
        Anterior
      </Botao>
      <span className="text-xs text-texto-suave">Página {pagina}</span>
      <Botao
        type="button"
        variante="fantasma"
        tamanho="sm"
        aria-label={`Próxima página de ${rotulo}`}
        disabled={!temProxima}
        onClick={() => aoMudarPagina(pagina + 1)}
      >
        Próxima
      </Botao>
    </div>
  );
}

export function PainelAcompanhamentoVersao({
  acompanhamento,
  aoMudarPagina
}: {
  acompanhamento: AcompanhamentoVersaoPlanoApi;
  aoMudarPagina: (grupo: GrupoPaginacaoAcompanhamento, pagina: number) => void;
}) {
  const { checkins, questionariosSemResposta, escolhas, periodo, versao } = acompanhamento;
  return (
    <section className="grid gap-4 rounded-md border border-linha bg-white p-4" aria-labelledby={`acompanhamento-versao-${versao.numero}`}>
      <div>
        <h3 id={`acompanhamento-versao-${versao.numero}`} className="text-base font-semibold text-tinta">
          Acompanhamento factual da versão {versao.numero}
        </h3>
        <p className="mt-1 text-sm text-texto-suave">
          Registros entre {formatarData(periodo.inicioEm)} e {periodo.fimExclusivoEm ? formatarData(periodo.fimExclusivoEm) : 'o momento da consulta'} enquanto esta versão estava publicada.
        </p>
        <p className="mt-2 rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm text-alerta-forte">
          Check-ins, ausências de resposta e trocas são fatos registrados; não comprovam consumo real, cumprimento do plano ou relação de causa com esta versão.
        </p>
      </div>

      <section className="grid gap-2 border-t border-linha pt-3">
        <h4 className="text-sm font-semibold text-tinta">Check-ins declarados</h4>
        {!checkins.itens.length ? <p className="text-sm text-texto-suave">Nenhum check-in registrado nesta janela.</p> : (
          <ul className="grid gap-2">
            {checkins.itens.map((checkin) => (
              <li key={checkin.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-tinta">
                  {checkin.dadoIndisponivel
                    ? 'Registro indisponível para leitura'
                    : typeof checkin.adesaoPlano === 'number'
                    ? `${formatarNumero(checkin.adesaoPlano)}% declarado pelo paciente`
                    : 'Percentual não informado'}
                </span>
                <span className="text-xs text-texto-suave">{formatarData(checkin.registradoEm)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-texto-suave">Mostrando {checkins.itens.length} de {checkins.total} registros.</p>
        <ControlesPaginacaoAcompanhamento
          rotulo="check-ins"
          pagina={checkins.pagina}
          limite={checkins.limite}
          total={checkins.total}
          aoMudarPagina={(pagina) => aoMudarPagina('checkins', pagina)}
        />
      </section>

      <section className="grid gap-2 border-t border-linha pt-3">
        <h4 className="text-sm font-semibold text-tinta">Questionários sem resposta finalizada</h4>
        {!questionariosSemResposta.itens.length ? <p className="text-sm text-texto-suave">Nenhum envio com data registrado nesta janela.</p> : (
          <ul className="grid gap-2">
            {questionariosSemResposta.itens.map((envio) => (
              <li key={envio.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-tinta">{envio.titulo ?? 'Questionário sem título'} — {envio.status}</span>
                <span className="text-xs text-texto-suave">{envio.enviadoEm ? formatarData(envio.enviadoEm) : 'Data de envio não informada'}</span>
              </li>
            ))}
          </ul>
        )}
        {questionariosSemResposta.semReferenciaTemporal > 0 ? (
          <p className="text-sm text-texto-suave">
            {questionariosSemResposta.semReferenciaTemporal} {questionariosSemResposta.semReferenciaTemporal === 1 ? 'envio sem data de envio não foi atribuído' : 'envios sem data de envio não foram atribuídos'} a esta versão.
          </p>
        ) : null}
        <p className="text-xs text-texto-suave">Mostrando {questionariosSemResposta.itens.length} de {questionariosSemResposta.total} envios datados.</p>
        <ControlesPaginacaoAcompanhamento
          rotulo="questionários"
          pagina={questionariosSemResposta.pagina}
          limite={questionariosSemResposta.limite}
          total={questionariosSemResposta.total}
          aoMudarPagina={(pagina) => aoMudarPagina('questionarios', pagina)}
        />
      </section>

      <section className="grid gap-2 border-t border-linha pt-3">
        <h4 className="text-sm font-semibold text-tinta">Trocas registradas pelo paciente</h4>
        {!escolhas.itens.length ? <p className="text-sm text-texto-suave">Nenhuma troca foi registrada para esta versão.</p> : (
          <ol className="grid gap-2">
            {escolhas.itens.map((escolha) => (
              <li key={escolha.id} className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-tinta"><span className="font-medium">{escolha.refeicaoNome}:</span> {escolha.itemDescricao}</p>
                  <p className="text-sm text-texto-suave">{escolha.retornouAoPrincipal ? 'Voltou ao alimento principal.' : `Escolheu ${escolha.substituicaoDescricao ?? 'uma substituição indisponível'}.`}</p>
                </div>
                <p className="text-xs text-texto-suave">{formatarData(escolha.criadoEm)}</p>
              </li>
            ))}
          </ol>
        )}
        <p className="text-xs text-texto-suave">Mostrando {escolhas.itens.length} de {escolhas.total} escolhas.</p>
        <ControlesPaginacaoAcompanhamento
          rotulo="trocas"
          pagina={escolhas.pagina}
          limite={escolhas.limite}
          total={escolhas.total}
          aoMudarPagina={(pagina) => aoMudarPagina('escolhas', pagina)}
        />
      </section>
    </section>
  );
}
