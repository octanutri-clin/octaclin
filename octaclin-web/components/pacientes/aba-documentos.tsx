'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Botao } from '@/components/ui/botao';
import { AreaTexto, Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { AlertaOperacional, BarraCarregamento } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import { ModelosTextoClinico } from './modelos-texto-clinico';
import { formatarValorBRL, listarConsultasAgenda } from '@/lib/agenda-api';
import { useRequisicaoCancelavel } from '@/lib/hooks';
import { useInformarRascunho } from '@/lib/usar-protecao-alteracoes-nao-salvas';
import { mensagemFalhaInterface } from '@/lib/erros-interface';
import {
  DocumentoClinicoApi,
  TipoDocumentoClinicoApi,
  cancelarDocumentoClinico,
  emitirDocumentoClinico,
  enviarDocumentoClinicoPorEmail,
  listarDocumentosClinicos,
  preverDocumentoClinico,
  PreviaDocumentoClinicoApi,
  EncaminhamentoDocumentoEntradaApi
} from '@/lib/prontuario-api';
import { ErroApi } from '@/lib/erro-api';

export interface ConsultaConcluidaOpcao {
  id: string;
  rotulo: string;
}

interface AbaDocumentosProps {
  /** Há algo digitado aqui que ainda não foi salvo. */
  aoAlterarRascunho?: (pendente: boolean) => void;
  pacienteId: string;
  podeGerenciar: boolean;
  podeEmitirEncaminhamento: boolean;
  /** Vem do prontuario ja carregado: nao ha chamada extra so para o seletor. */
  consultasConcluidas: ConsultaConcluidaOpcao[];
}

const ROTULO_TIPO: Record<TipoDocumentoClinicoApi, string> = {
  declaracao_comparecimento: 'Declaração de comparecimento',
  relatorio_alta: 'Relatório de alta',
  recibo_consulta: 'Recibo',
  encaminhamento: 'Encaminhamento'
};

/** Tipos que saem de uma consulta especifica e por isso exigem o seletor. */
const TIPOS_COM_CONSULTA: TipoDocumentoClinicoApi[] = ['declaracao_comparecimento', 'recibo_consulta'];

const MOTIVO_ENVIO: Record<string, string> = {
  contato_ausente: 'Paciente sem e-mail cadastrado ou que optou por não receber e-mail.',
  canal_ausente: 'Nenhum canal de e-mail ativo configurado para a clínica.',
  template_ausente: 'Nenhum template de e-mail cadastrado para a clínica.'
};

const ROTULO_VARIAVEL: Record<string, string> = {
  clinicaDocumento: 'CNPJ/CPF da clínica',
  clinicaEndereco: 'endereço da clínica',
  cidadeEmissao: 'cidade de emissão',
  profissionalRegistro: 'registro do profissional',
  profissionalEspecialidade: 'especialidade do profissional',
  conteudo: 'texto do relatório'
};

function formatarInstante(valor: string) {
  return new Date(valor).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export function AbaDocumentos({ pacienteId, podeGerenciar, podeEmitirEncaminhamento, consultasConcluidas, aoAlterarRascunho }: AbaDocumentosProps) {
  const [documentos, setDocumentos] = useState<DocumentoClinicoApi[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [falhaCarga, setFalhaCarga] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoDocumentoClinicoApi>('declaracao_comparecimento');
  const [consultaId, setConsultaId] = useState('');
  const [conteudo, setConteudo] = useState('');
  const [cidadeEmissao, setCidadeEmissao] = useState('');
  const [documentoACancelar, setDocumentoACancelar] = useState<DocumentoClinicoApi | null>(null);
  const [motivoCancelamento, setMotivoCancelamento] = useState('');
  const [erroCancelamento, setErroCancelamento] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [documentoAbertoId, setDocumentoAbertoId] = useState<string | null>(null);
  const [consultasPagas, setConsultasPagas] = useState<ConsultaConcluidaOpcao[]>([]);
  const [encaminhamento, setEncaminhamento] = useState<EncaminhamentoDocumentoEntradaApi>({
    destinoServico: '', motivoEncaminhamento: ''
  });
  const [previa, setPrevia] = useState<PreviaDocumentoClinicoApi | null>(null);
  const [chaveEmissao, setChaveEmissao] = useState<string | null>(null);
  const [gerandoPrevia, setGerandoPrevia] = useState(false);
  const requisicaoPrevia = useRef(0);
  const requisicaoEmissao = useRef(0);
  const naoSalvo = Boolean(
    conteudo.trim() || motivoCancelamento.trim()
    || Object.values(encaminhamento).some((valor) => typeof valor === 'string' && valor.trim())
  );
  useInformarRascunho(naoSalvo, aoAlterarRascunho);
  const emissaoAtiva = useRef(false);
  const pacienteAtual = useRef(pacienteId);
  const iniciarRequisicao = useRequisicaoCancelavel();

  const carregar = useCallback(async () => {
    const { signal, ehAtual } = iniciarRequisicao();
    setCarregando(true);
    setFalhaCarga(null);
    try {
      const dados = await listarDocumentosClinicos(pacienteId, { signal });
      if (!ehAtual()) return;
      setDocumentos(dados);
    } catch (erroAtual) {
      if (!ehAtual()) return;
      setFalhaCarga(mensagemFalhaInterface(erroAtual, 'Não foi possível carregar os documentos.'));
    } finally {
      if (ehAtual()) setCarregando(false);
    }
  }, [iniciarRequisicao, pacienteId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function invalidarPrevia() {
    requisicaoPrevia.current += 1;
    setPrevia(null);
    setChaveEmissao(null);
  }

  async function gerarPrevia() {
    if (!podeEmitirEncaminhamento || salvando || gerandoPrevia) return;
    setErro(null);
    setSucesso(null);
    setGerandoPrevia(true);
    const numero = ++requisicaoPrevia.current;
    const pacienteRequisicao = pacienteId;
    try {
      const resultado = await preverDocumentoClinico(pacienteRequisicao, {
        tipo: 'encaminhamento', encaminhamento,
        ...(cidadeEmissao.trim() ? { cidadeEmissao: cidadeEmissao.trim() } : {})
      });
      if (numero !== requisicaoPrevia.current || pacienteAtual.current !== pacienteRequisicao) return;
      setPrevia(resultado);
      setChaveEmissao(null);
    } catch (erroAtual) {
      if (numero !== requisicaoPrevia.current || pacienteAtual.current !== pacienteRequisicao) return;
      setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível preparar a prévia.'));
    } finally {
      if (numero === requisicaoPrevia.current) setGerandoPrevia(false);
    }
  }

  async function confirmarEncaminhamento() {
    if (!previa || !podeEmitirEncaminhamento || salvando || emissaoAtiva.current) return;
    emissaoAtiva.current = true;
    const numero = ++requisicaoEmissao.current;
    const pacienteRequisicao = pacienteId;
    const chave = chaveEmissao ?? crypto.randomUUID();
    setChaveEmissao(chave);
    setErro(null);
    setSucesso(null);
    setSalvando(true);
    try {
      const documento = await emitirDocumentoClinico(pacienteId, {
        tipo: 'encaminhamento', encaminhamento, hashPrevia: previa.hashPrevia,
        chaveEmissao: chave, confirmacao: true,
        ...(cidadeEmissao.trim() ? { cidadeEmissao: cidadeEmissao.trim() } : {})
      });
      if (numero !== requisicaoEmissao.current || pacienteAtual.current !== pacienteRequisicao) return;
      setSucesso('Encaminhamento emitido. Confira o documento antes de imprimir.');
      setPrevia(null);
      setChaveEmissao(null);
      setEncaminhamento({ destinoServico: '', motivoEncaminhamento: '' });
      setDocumentoAbertoId(documento.id);
      await carregar();
    } catch (erroAtual) {
      if (numero !== requisicaoEmissao.current || pacienteAtual.current !== pacienteRequisicao) return;
      if (erroAtual instanceof ErroApi && erroAtual.status === 409) {
        invalidarPrevia();
        setErro('Os dados ou o modelo mudaram. Gere uma nova prévia antes de confirmar.');
      } else {
        // Falha incerta conserva prévia e chave para que o retry seja idempotente.
        setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível confirmar a emissão. Tente novamente.'));
      }
    } finally {
      if (numero === requisicaoEmissao.current) {
        emissaoAtiva.current = false;
        setSalvando(false);
      }
    }
  }

  /**
   * Recibo sai de consulta **paga**, nao de consulta concluida: a lista da linha
   * do tempo nao carrega pagamento, entao ela vem da agenda. Consulta de pacote
   * fica de fora — o valor dela foi pago no pacote.
   */
  useEffect(() => {
    if (tipo !== 'recibo_consulta' || consultasPagas.length) return;
    let ativo = true;
    void listarConsultasAgenda()
      .then((consultas) => {
        if (!ativo) return;
        setConsultasPagas(
          consultas
            .filter(
              (consulta) =>
                consulta.pacienteId === pacienteId &&
                consulta.statusPagamento === 'pago' &&
                !consulta.pacoteId
            )
            .map((consulta) => ({
              id: consulta.id,
              rotulo: `${formatarInstante(consulta.inicioEm)} - ${formatarValorBRL(consulta.valorCentavos)}`
            }))
        );
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [consultasPagas.length, pacienteId, tipo]);

  const documentoAberto = useMemo(
    () => documentos.find((documento) => documento.id === documentoAbertoId) ?? null,
    [documentoAbertoId, documentos]
  );

  async function emitir(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (tipo === 'encaminhamento') {
      await gerarPrevia();
      return;
    }
    setErro(null);
    setSucesso(null);
    setSalvando(true);
    try {
      const documento = await emitirDocumentoClinico(pacienteId, {
        tipo,
        ...(TIPOS_COM_CONSULTA.includes(tipo) && consultaId ? { consultaId } : {}),
        ...(tipo === 'relatorio_alta' && conteudo.trim() ? { conteudo: conteudo.trim() } : {}),
        ...(cidadeEmissao.trim() ? { cidadeEmissao: cidadeEmissao.trim() } : {})
      });
      setSucesso(`${ROTULO_TIPO[documento.tipo]} emitida. Confira antes de imprimir.`);
      setConteudo('');
      setDocumentoAbertoId(documento.id);
      await carregar();
    } catch (erroAtual) {
      setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível emitir o documento.'));
    } finally {
      setSalvando(false);
    }
  }

  function abrirCancelamento(documento: DocumentoClinicoApi) {
    setMotivoCancelamento('');
    setErroCancelamento(null);
    setDocumentoACancelar(documento);
  }

  async function cancelar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const documento = documentoACancelar;
    if (!documento || cancelando) return;
    setCancelando(true);
    setErroCancelamento(null);
    setErro(null);
    setSucesso(null);
    try {
      await cancelarDocumentoClinico(pacienteId, documento.id, motivoCancelamento.trim() || undefined);
      setDocumentoACancelar(null);
      setMotivoCancelamento('');
      setSucesso('Documento cancelado. O registro continua no histórico.');
      if (documentoAbertoId === documento.id) setDocumentoAbertoId(null);
      await carregar();
    } catch (erroAtual) {
      setErroCancelamento(mensagemFalhaInterface(erroAtual, 'Não foi possível cancelar o documento.'));
    } finally {
      setCancelando(false);
    }
  }

  async function enviar(documento: DocumentoClinicoApi) {
    setErro(null);
    setSucesso(null);
    try {
      const resultado = await enviarDocumentoClinicoPorEmail(pacienteId, documento.id);
      if (resultado.status === 'pendente') {
        setSucesso('Documento enviado para a fila de e-mail do paciente.');
        await carregar();
        return;
      }
      setErro(MOTIVO_ENVIO[resultado.motivo ?? ''] ?? 'Envio não realizado.');
    } catch (erroAtual) {
      setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível enviar o documento.'));
    }
  }

  const semConsultaConcluida = consultasConcluidas.length === 0;
  const opcoesConsulta = tipo === 'recibo_consulta' ? consultasPagas : consultasConcluidas;

  return (
    <div className="grid gap-4">
      {falhaCarga ? (
        <AlertaOperacional className="nao-imprimir" mensagem={falhaCarga} aoTentarNovamente={() => void carregar()} />
      ) : null}
      {erro ? (
        <p role="alert" className="nao-imprimir rounded-md border border-perigo-borda bg-perigo-suave p-3 text-sm text-perigo-forte">
          {erro}
        </p>
      ) : null}
      {sucesso ? (
        <p role="status" className="nao-imprimir rounded-md border border-sucesso-borda bg-sucesso-suave p-3 text-sm text-sucesso-forte">
          {sucesso}
        </p>
      ) : null}

      {podeGerenciar ? (
        <Cartao className="nao-imprimir">
          <CartaoCabecalho>
            <CartaoTitulo>Emitir documento</CartaoTitulo>
          </CartaoCabecalho>
          <CartaoConteudo>
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={emitir}>
              <label className="grid gap-1">
                <Rotulo>Tipo</Rotulo>
                <Selecao
                  value={tipo}
                  disabled={salvando}
                  onChange={(evento) => {
                    invalidarPrevia();
                    setTipo(evento.target.value as TipoDocumentoClinicoApi);
                    setErro(null);
                  }}
                >
                  <option value="declaracao_comparecimento">Declaração de comparecimento</option>
                  <option value="relatorio_alta">Relatório de alta</option>
                  <option value="recibo_consulta">Recibo</option>
                  {podeEmitirEncaminhamento ? <option value="encaminhamento">Encaminhamento</option> : null}
                </Selecao>
              </label>

              {TIPOS_COM_CONSULTA.includes(tipo) ? (
                <label className="grid gap-1">
                  <Rotulo>Consulta</Rotulo>
                  <Selecao
                    required
                    value={consultaId}
                    disabled={opcoesConsulta.length === 0}
                    aria-describedby="ajuda-consulta-documento"
                    onChange={(evento) => setConsultaId(evento.target.value)}
                  >
                    <option value="">Selecione</option>
                    {opcoesConsulta.map((consulta) => (
                      <option key={consulta.id} value={consulta.id}>
                        {consulta.rotulo}
                      </option>
                    ))}
                  </Selecao>
                </label>
              ) : tipo === 'relatorio_alta' ? (
                <div className="grid gap-3 sm:col-span-2">
                  <label className="grid gap-1">
                    <Rotulo>Texto do relatório</Rotulo>
                    <AreaTexto
                      rows={5}
                      value={conteudo}
                      maxLength={4000}
                      placeholder="Evolução, condutas e orientações de encerramento."
                      onChange={(evento) => setConteudo(evento.target.value)}
                    />
                  </label>
                  <ModelosTextoClinico tipo="relatorio_alta" conteudoAtual={conteudo} aoAplicar={setConteudo} desabilitado={salvando} />
                </div>
              ) : (
                <div className="grid gap-3 sm:col-span-2">
                  <label className="grid gap-1">
                    <Rotulo>Destino ou serviço *</Rotulo>
                    <Campo required maxLength={180} disabled={salvando} value={encaminhamento.destinoServico} onChange={(evento) => {
                      invalidarPrevia(); setEncaminhamento((atual) => ({ ...atual, destinoServico: evento.target.value }));
                    }} />
                  </label>
                  <label className="grid gap-1">
                    <Rotulo>Motivo do encaminhamento *</Rotulo>
                    <AreaTexto required rows={4} maxLength={2000} disabled={salvando} value={encaminhamento.motivoEncaminhamento} onChange={(evento) => {
                      invalidarPrevia(); setEncaminhamento((atual) => ({ ...atual, motivoEncaminhamento: evento.target.value }));
                    }} />
                  </label>
                  <label className="grid gap-1">
                    <Rotulo>Nome do destinatário (opcional)</Rotulo>
                    <Campo maxLength={180} disabled={salvando} value={encaminhamento.destinatarioNome ?? ''} onChange={(evento) => {
                      invalidarPrevia(); setEncaminhamento((atual) => ({ ...atual, destinatarioNome: evento.target.value }));
                    }} />
                  </label>
                  <label className="grid gap-1">
                    <Rotulo>Instituição de destino (opcional)</Rotulo>
                    <Campo maxLength={180} disabled={salvando} value={encaminhamento.instituicaoDestino ?? ''} onChange={(evento) => {
                      invalidarPrevia(); setEncaminhamento((atual) => ({ ...atual, instituicaoDestino: evento.target.value }));
                    }} />
                  </label>
                  <label className="grid gap-1 sm:col-span-2">
                    <Rotulo>Contexto clínico informado pelo profissional (opcional)</Rotulo>
                    <AreaTexto rows={4} maxLength={4000} disabled={salvando} value={encaminhamento.contextoClinico ?? ''} onChange={(evento) => {
                      invalidarPrevia(); setEncaminhamento((atual) => ({ ...atual, contextoClinico: evento.target.value }));
                    }} />
                  </label>
                  <p className="text-xs text-texto-suave sm:col-span-2">
                    O texto não inclui consulta automaticamente. Confira a prévia completa antes de emitir.
                  </p>
                </div>
              )}

              <label className="grid gap-1">
                <Rotulo>Cidade de emissão</Rotulo>
                <Campo
                  value={cidadeEmissao}
                  disabled={salvando}
                  placeholder="Usa a cidade do perfil da empresa"
                  onChange={(evento) => {
                    if (tipo === 'encaminhamento') invalidarPrevia();
                    setCidadeEmissao(evento.target.value);
                  }}
                />
              </label>

              <div className="flex items-end sm:col-span-2">
                <Botao
                  type="submit"
                  variante="primario"
                  carregando={tipo === 'encaminhamento' ? gerandoPrevia : salvando}
                  disabled={salvando || gerandoPrevia || (TIPOS_COM_CONSULTA.includes(tipo) && opcoesConsulta.length === 0)}
                >
                  {tipo === 'encaminhamento' ? (previa ? 'Gerar nova prévia' : 'Gerar prévia completa') : 'Emitir documento'}
                </Botao>
              </div>

              {TIPOS_COM_CONSULTA.includes(tipo) ? (
                <p id="ajuda-consulta-documento" className="text-xs text-texto-suave sm:col-span-2">
                  {tipo === 'recibo_consulta'
                    ? opcoesConsulta.length === 0
                      ? 'Nenhuma consulta com pagamento registrado nos últimos 30 dias. Registre o pagamento na agenda antes de emitir o recibo.'
                      : 'A lista traz apenas consultas com pagamento registrado. Consulta paga por pacote não gera recibo próprio.'
                    : semConsultaConcluida
                      ? 'Nenhuma consulta concluída até agora. A declaração só sai de consulta já concluída.'
                      : 'A lista traz apenas consultas concluídas.'}
                </p>
              ) : null}
            </form>
            {previa ? (
              <section aria-labelledby="previa-encaminhamento" className="mt-5 grid gap-3 rounded-md border border-primaria p-4">
                <h3 id="previa-encaminhamento" className="text-base font-semibold">Prévia completa do encaminhamento</h3>
                <p className="text-sm">Confira todos os dados e o texto antes de confirmar a emissão.</p>
                <article className="grid gap-3 rounded-md border border-linha bg-white p-5 text-sm leading-6">
                  <header className="border-b border-linha pb-3">
                    <p className="font-semibold">{previa.cabecalho?.clinicaNome}</p>
                    {previa.cabecalho?.clinicaDocumento ? <p>{previa.cabecalho.clinicaDocumento}</p> : null}
                    {previa.cabecalho?.clinicaEndereco ? <p>{previa.cabecalho.clinicaEndereco}</p> : null}
                  </header>
                  <h4 className="text-center font-semibold">{previa.titulo}</h4>
                  {previa.paragrafos.map((paragrafo, indice) => <p key={indice} className="whitespace-pre-line">{paragrafo}</p>)}
                </article>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={Boolean(chaveEmissao)} disabled={salvando} onChange={(evento) => {
                    if (evento.target.checked) setChaveEmissao(crypto.randomUUID());
                    else setChaveEmissao(null);
                  }} />
                  <span>Conferi a prévia completa e confirmo a emissão deste encaminhamento.</span>
                </label>
                <Botao type="button" variante="primario" carregando={salvando} disabled={salvando || !chaveEmissao}
                  onClick={() => void confirmarEncaminhamento()}>
                  Confirmar emissão
                </Botao>
              </section>
            ) : null}
          </CartaoConteudo>
        </Cartao>
      ) : null}

      <Cartao className="nao-imprimir">
        <CartaoCabecalho className="flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
          <CartaoTitulo>Documentos emitidos</CartaoTitulo>
          <BarraCarregamento visivel={carregando} rotulo="Carregando documentos" />
        </CartaoCabecalho>
        <CartaoConteudo>
          {documentos.length === 0 && falhaCarga ? (
            <p className="text-sm text-texto-suave">A lista de documentos não foi carregada.</p>
          ) : documentos.length === 0 && !carregando ? (
            <p className="text-sm text-texto-suave">Nenhum documento emitido para este paciente.</p>
          ) : (
            <ul className="grid gap-2">
              {documentos.map((documento) => (
                <li
                  key={documento.id}
                  className="flex flex-col gap-2 rounded-md border border-linha bg-superficie p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-tinta">
                      {documento.titulo}
                      {documento.canceladoEm ? ' (cancelado)' : ''}
                    </p>
                    <p className="text-xs text-texto-suave">
                      {ROTULO_TIPO[documento.tipo]} - emitido em {formatarInstante(documento.emitidoEm)}
                      {documento.enviadoEm ? ` - enviado em ${formatarInstante(documento.enviadoEm)}` : ''}
                    </p>
                    {documento.motivoCancelamento ? (
                      <p className="text-xs text-texto-suave">Motivo: {documento.motivoCancelamento}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Botao
                      type="button"
                      tamanho="sm"
                      onClick={() => setDocumentoAbertoId(documento.id === documentoAbertoId ? null : documento.id)}
                    >
                      {documento.id === documentoAbertoId ? 'Fechar' : 'Ver'}
                    </Botao>
                    {podeGerenciar && documento.podeEnviarPorEmail && !documento.canceladoEm ? (
                      <Botao type="button" tamanho="sm" onClick={() => void enviar(documento)}>
                        Enviar por e-mail
                      </Botao>
                    ) : null}
                    {podeGerenciar && !documento.canceladoEm ? (
                      <Botao type="button" tamanho="sm" variante="perigo" onClick={() => abrirCancelamento(documento)}>
                        Cancelar
                      </Botao>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CartaoConteudo>
      </Cartao>

      <Modal
        aberto={documentoACancelar !== null}
        aoFechar={() => { if (!cancelando) setDocumentoACancelar(null); }}
        titulo="Cancelar documento?"
        descricao={`${documentoACancelar?.titulo ?? ''}: o documento passa a constar como cancelado e continua no histórico. Não dá para desfazer.`}
      >
        <form className="grid gap-4" onSubmit={(evento) => void cancelar(evento)}>
          <div>
            <Rotulo htmlFor="motivo-cancelamento-documento">Motivo (opcional)</Rotulo>
            <AreaTexto
              id="motivo-cancelamento-documento"
              rows={3}
              maxLength={300}
              value={motivoCancelamento}
              onChange={(evento) => setMotivoCancelamento(evento.target.value)}
            />
          </div>
          {erroCancelamento ? <p role="alert" className="text-sm text-perigo">{erroCancelamento}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Botao type="button" disabled={cancelando} onClick={() => setDocumentoACancelar(null)}>
              Voltar
            </Botao>
            <Botao type="submit" variante="perigo" carregando={cancelando}>
              Cancelar documento
            </Botao>
          </div>
        </form>
      </Modal>

      {documentoAberto ? (
        <section aria-label="Visualização do documento" className="grid gap-3">
          <div className="nao-imprimir flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-texto-suave">
              Confira o documento antes de imprimir. A impressão sai só com a folha abaixo.
            </p>
            <Botao type="button" variante="primario" onClick={() => window.print()}>
              Imprimir / salvar PDF
            </Botao>
          </div>

          {documentoAberto.variaveisVazias.length ? (
            <p className="nao-imprimir rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm text-alerta-forte">
              Campos sem valor no cadastro:{' '}
              {documentoAberto.variaveisVazias
                .map((variavel) => ROTULO_VARIAVEL[variavel] ?? variavel)
                .join(', ')}
              . O documento saiu com esses trechos em branco.
            </p>
          ) : null}

          <article className="folha-documento mx-auto w-full max-w-[820px] rounded-md border border-linha bg-white p-10 text-tinta">
            <header className="border-b border-linha pb-4">
              <h2 className="text-lg font-semibold">{documentoAberto.cabecalho?.clinicaNome}</h2>
              {documentoAberto.cabecalho?.clinicaDocumento ? (
                <p className="text-xs text-texto-suave">{documentoAberto.cabecalho.clinicaDocumento}</p>
              ) : null}
              {documentoAberto.cabecalho?.clinicaEndereco ? (
                <p className="text-xs text-texto-suave">{documentoAberto.cabecalho.clinicaEndereco}</p>
              ) : null}
            </header>

            <h1 className="mt-8 text-center text-base font-semibold uppercase tracking-wide">
              {documentoAberto.titulo}
            </h1>

            <div className="mt-8 grid gap-4 text-sm leading-7">
              {documentoAberto.paragrafos.map((paragrafo, indice) => (
                <p key={indice} className="whitespace-pre-line">
                  {paragrafo}
                </p>
              ))}
            </div>

            <footer className="mt-10 border-t border-linha pt-3 text-xs text-texto-suave">
              Documento {documentoAberto.id} emitido em {formatarInstante(documentoAberto.emitidoEm)}.
              {documentoAberto.canceladoEm ? ' CANCELADO.' : ''}
            </footer>
          </article>
        </section>
      ) : null}
    </div>
  );
}
