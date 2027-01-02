'use client';

/** Um alimento do plano: busca, quantidade e composição. */
import { useEffect, useId, useState } from 'react';
import { Search, Star, Trash2 } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { mensagemFalhaInterface } from '@/lib/erros-interface';
import {
  buscarAlimentosPlanoAlimentar,
  alterarFavoritoAlimento,
  type AlimentoComposicaoApi,
  type AlimentoPersonalizadoApi,
  type FonteCatalogoApi,
  type NutrientesPor100gApi
} from '@/lib/plano-alimentar-api';
import { type MedidaCaseiraAplicadaApi, type MedidaCaseiraReferenciaApi, calcularPesoMedidaCaseira } from '@/lib/medidas-caseiras-plano';
import { CAMPOS_MICRONUTRIENTES_PLANO } from '@/lib/micronutrientes-plano';
import { MedidasCaseirasAlimento } from '@/components/pacientes/medidas-caseiras-alimento';
import { recentesPrimeiro } from '@/lib/alimentos-recentes';
import { useAlimentosRecentes } from '@/components/pacientes/alimentos-recentes';
import { AlimentosPersonalizados } from '@/components/pacientes/alimentos-personalizados';
import { type NumeroFormulario, type AlimentoFormulario, resumoPorcaoAlimento } from './formulario-plano-alimentar';

// A identidade de uma fonte e a tripla `(codigo, versao, baseCodigo)` — e o que
// o indice unico do backend garante. `codigo` sozinho repete: a propria fase
// modela a TBCA 7.3 como duas fontes ativas (bases BD-AIN e BD-B) com o mesmo
// codigo e a mesma versao. Filtrar so por codigo mesclaria as duas em silencio.
export function identificarFonte(fonte: FonteCatalogoApi): string {
  // Serializa em JSON em vez de concatenar: nenhum delimitador escolhido a
  // mao seria comprovadamente impossivel dentro de codigo, versao ou base.
  return JSON.stringify([fonte.codigo, fonte.versao, fonte.baseCodigo ?? '']);
}

export interface EditorAlimentoProps {
  pacienteId: string;
  contextoEdicao: string;
  podeEditar: boolean;
  rotulo: string;
  valor: AlimentoFormulario;
  resumo?: AlimentoFormulario;
  aoAlterar: (valor: AlimentoFormulario) => void;
  aoRemover?: () => void;
  mostrarResumo?: boolean;
}

export function EditorAlimento({ pacienteId, contextoEdicao, podeEditar, rotulo, valor, resumo, aoAlterar, aoRemover, mostrarResumo = true }: EditorAlimentoProps) {
  const id = useId();
  const [busca, setBusca] = useState('');
  // Guarda a fonte escolhida, e nao a chave: assim o efeito de busca depende so
  // da escolha do profissional e nunca de `fontes`, que ele proprio preenche —
  // o que o faria disparar a si mesmo em laco.
  const [fonteSelecionada, setFonteSelecionada] = useState<FonteCatalogoApi | null>(null);
  const [resultados, setResultados] = useState<AlimentoComposicaoApi[]>([]);
  const [fontes, setFontes] = useState<FonteCatalogoApi[]>([]);
  const [total, setTotal] = useState(0);
  const [buscando, setBuscando] = useState(false);
  const [erroBusca, setErroBusca] = useState<string | null>(null);
  const [buscaVisitada, setBuscaVisitada] = useState(false);
  const { recentes, lembrar } = useAlimentosRecentes();
  const idsRecentes = new Set(recentes.map((alimento) => alimento.id));
  const [favoritosEmAtualizacao, setFavoritosEmAtualizacao] = useState<Set<string>>(new Set());

  async function alternarFavorito(alimento: AlimentoComposicaoApi) {
    const novoEstado = !alimento.favorito;
    setFavoritosEmAtualizacao((atual) => new Set(atual).add(alimento.id));
    setErroBusca(null);
    try {
      await alterarFavoritoAlimento('catalogo', alimento.id, novoEstado);
      setResultados((atuais) => atuais
        .map((item) => item.id === alimento.id ? { ...item, favorito: novoEstado } : item)
        .sort((a, b) => Number(b.favorito === true) - Number(a.favorito === true)));
    } catch (erro) {
      setErroBusca(mensagemFalhaInterface(erro, 'Não foi possível atualizar o favorito.'));
    } finally {
      setFavoritosEmAtualizacao((atual) => { const proximo = new Set(atual); proximo.delete(alimento.id); return proximo; });
    }
  }

  useEffect(() => {
    if (busca.trim().length < 2) {
      setResultados([]);
      setTotal(0);
      setErroBusca(null);
      return;
    }
    const controle = new AbortController();
    const temporizador = window.setTimeout(async () => {
      setBuscando(true);
      setErroBusca(null);
      try {
        const pagina = await buscarAlimentosPlanoAlimentar(
          pacienteId,
          {
            busca: busca.trim(),
            pagina: 1,
            limite: 50,
            // Os tres campos vao juntos: mandar so o codigo devolveria todas as
            // versoes e bases daquela fonte misturadas num resultado unico.
            fonteCodigo: fonteSelecionada?.codigo,
            versao: fonteSelecionada?.versao,
            baseCodigo: fonteSelecionada?.baseCodigo
          },
          controle.signal
        );
        setResultados(pagina.itens);
        setTotal(pagina.total);
        // As fontes ativas vem junto do resultado e independem do filtro
        // aplicado, entao o seletor nao se esvazia ao filtrar.
        setFontes(pagina.fontes);
        // Se a fonte escolhida saiu das ativas (foi suspensa ou revogada), o
        // filtro e descartado. Manter valeria um recorte que o seletor nao
        // consegue mais exibir nem limpar.
        setFonteSelecionada((atual) =>
          atual && !pagina.fontes.some((fonte) => identificarFonte(fonte) === identificarFonte(atual))
            ? null
            : atual
        );
      } catch (erro) {
        if (!controle.signal.aborted) {
          setErroBusca(mensagemFalhaInterface(erro, 'Não foi possível buscar os alimentos.'));
        }
      } finally {
        if (!controle.signal.aborted) setBuscando(false);
      }
    }, 350);
    return () => {
      window.clearTimeout(temporizador);
      controle.abort();
    };
  }, [busca, fonteSelecionada, pacienteId]);

  function selecionar(alimento: AlimentoComposicaoApi) {
    if (!alimento.nutrientesPor100g || !alimento.disponivelParaCalculo) return;
    aoAlterar({
      ...valor,
      alimentoComposicaoId: alimento.id,
      alimentoPersonalizado: null,
      descricao: alimento.preparacao ? `${alimento.nome}, ${alimento.preparacao}` : alimento.nome,
      nutrientesPor100g: { ...alimento.nutrientesPor100g },
      micronutrientesPor100g: undefined,
      fonteRotulo: alimento.fonte ? `${alimento.fonte.nome} - ${alimento.fonte.versao}` : 'Catálogo TACO',
      medidaCaseira: null,
      referenciaMedidaCaseira: undefined
    });
    lembrar(alimento);
    setBusca('');
    setResultados([]);
  }

  function alterarNutriente(campo: keyof NutrientesPor100gApi, numero: NumeroFormulario | undefined) {
    aoAlterar({ ...valor, nutrientesPor100g: { ...valor.nutrientesPor100g, [campo]: numero } });
  }

  function alterarQuantidade(quantidade: string) {
    const proximo = { ...valor, quantidade };
    if (valor.medidaCaseira) {
      if (!valor.referenciaMedidaCaseira) proximo.porcaoGramas = '';
      else {
        try { proximo.porcaoGramas = calcularPesoMedidaCaseira(quantidade, valor.referenciaMedidaCaseira.pesoReferenciaGramas, valor.referenciaMedidaCaseira.quantidadeReferencia); }
        catch { proximo.porcaoGramas = ''; }
      }
    }
    aoAlterar(proximo);
  }

  function aplicarMedida(medidaCaseira: MedidaCaseiraAplicadaApi, referenciaMedidaCaseira: MedidaCaseiraReferenciaApi, unidade: string, porcaoGramas: number | '') {
    aoAlterar({ ...valor, medidaCaseira, referenciaMedidaCaseira, unidade, porcaoGramas });
  }

  function selecionarPersonalizado(alimento: AlimentoPersonalizadoApi, aplicacaoId: string) {
    aoAlterar({
      ...valor,
      alimentoComposicaoId: undefined,
      alimentoPersonalizado: { id: alimento.id, revisao: alimento.revisao, aplicacaoId },
      origemComposicaoPersonalizada: {
        baseOrigem: alimento.baseOrigem,
        composicaoOrigem: alimento.composicaoOrigem,
        normalizacaoVersao: 'octaclin-custom-v1',
        referencia: alimento.referenciaComposicao
      },
      descricao: alimento.preparacao ? `${alimento.nome}, ${alimento.preparacao}` : alimento.nome,
      nutrientesPor100g: { ...alimento.nutrientesPor100g },
      micronutrientesPor100g: { ...alimento.micronutrientesPor100g },
      fonteRotulo: 'Alimento personalizado',
      medidaCaseira: null,
      referenciaMedidaCaseira: undefined
    });
  }

  const possuiVinculoBiblioteca = Boolean(valor.alimentoComposicaoId || valor.alimentoPersonalizado);
  const idBiblioteca = valor.alimentoComposicaoId ?? valor.alimentoPersonalizado?.id;
  const origemBiblioteca = valor.alimentoPersonalizado ? 'custom' as const : 'catalogo' as const;

  return (
    <fieldset className="grid min-w-0 gap-3 border-t border-linha pt-3 first:border-t-0 first:pt-0">
      <legend className="sr-only">{rotulo}</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-tinta">{rotulo}</p>
          <p className="text-xs text-texto-suave">
            {valor.alimentoPersonalizado ? 'Alimento personalizado' : valor.alimentoComposicaoId ? valor.fonteRotulo ?? 'Catálogo nutricional' : 'Composição informada manualmente'}
          </p>
        </div>
        {aoRemover ? (
          <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11" onClick={aoRemover} aria-label={`Remover ${rotulo}`}>
            <Trash2 size={15} />
            Remover
          </Botao>
        ) : null}
      </div>

      {valor.alimentoPersonalizado && valor.origemComposicaoPersonalizada ? <details className="rounded border border-linha px-3">
        <summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-primaria">Conferir composição de origem</summary>
        <div className="grid gap-1 pb-3 text-xs text-texto-suave">
          <p>Base original: {valor.origemComposicaoPersonalizada.baseOrigem?.pesoGramas ?? valor.origemComposicaoPersonalizada.baseGramas} g</p>
          {valor.origemComposicaoPersonalizada.normalizacaoVersao ? <p>Normalização: {valor.origemComposicaoPersonalizada.normalizacaoVersao}</p> : null}
          {valor.origemComposicaoPersonalizada.referencia ? <p>Referência informada: {valor.origemComposicaoPersonalizada.referencia}</p> : null}
          {Object.entries(valor.origemComposicaoPersonalizada.composicaoOrigem?.nutrientes ?? valor.origemComposicaoPersonalizada.nutrientes ?? {}).map(([campo, numero]) => <p key={campo}>{campo}: {numero}</p>)}
          {Object.entries(valor.origemComposicaoPersonalizada.composicaoOrigem?.micronutrientes ?? valor.origemComposicaoPersonalizada.micronutrientes ?? {}).map(([campo, numero]) => <p key={campo}>{campo}: {numero}</p>)}
        </div>
      </details> : null}

      <div className="grid gap-2">
        <Rotulo htmlFor={`${id}-busca`}>Buscar no catálogo</Rotulo>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <div className="relative">
            <Search aria-hidden="true" size={16} className="absolute left-3 top-3.5 text-texto-suave" />
            <Campo
              id={`${id}-busca`}
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              onFocus={() => setBuscaVisitada(true)}
              className="pl-9"
              placeholder="Digite pelo menos 2 caracteres"
              autoComplete="off"
            />
          </div>
          {/* Com uma unica fonte ativa o seletor seria uma escolha sem
              alternativa. Mas se ja houver filtro aplicado ele continua a
              vista, senao o filtro seguiria valendo sem controle para limpa-lo. */}
          {fontes.length > 1 || fonteSelecionada ? (
            <div className="grid gap-1">
              <Rotulo htmlFor={`${id}-fonte`} className="sr-only">Fonte do catálogo</Rotulo>
              <Selecao
                id={`${id}-fonte`}
                value={fonteSelecionada ? identificarFonte(fonteSelecionada) : ''}
                onChange={(evento) =>
                  setFonteSelecionada(
                    fontes.find((fonte) => identificarFonte(fonte) === evento.target.value) ?? null
                  )
                }
              >
                <option value="">Todas as fontes</option>
                {fontes.map((fonte) => (
                  <option key={identificarFonte(fonte)} value={identificarFonte(fonte)}>
                    {[fonte.nome, fonte.versao, fonte.baseCodigo].filter(Boolean).join(' ')}
                  </option>
                ))}
              </Selecao>
            </div>
          ) : null}
        </div>
        {buscaVisitada && !busca.trim() && recentes.length ? <div role="group" aria-labelledby={`${id}-recentes`} className="grid gap-1">
          <p id={`${id}-recentes`} className="text-xs text-texto-suave">Usados há pouco neste plano</p>
          <div className="flex flex-wrap gap-2">{recentes.map((alimento) => <Botao key={alimento.id} type="button" tamanho="sm" variante="secundario" className="h-auto min-h-11 max-w-full whitespace-normal text-left" onClick={() => selecionar(alimento)}>
            {[alimento.nome, alimento.preparacao, alimento.fonte ? `${alimento.fonte.nome} ${alimento.fonte.versao}` : null].filter(Boolean).join(' · ')}
          </Botao>)}</div>
        </div> : null}
        {buscando ? <p role="status" className="text-xs text-texto-suave">Buscando no catálogo...</p> : null}
        {erroBusca ? <p role="alert" className="text-xs text-perigo">{erroBusca}</p> : null}
        {resultados.length ? (
          <>
            <p role="status" className="text-xs text-texto-suave">
              {total > resultados.length
                ? `Mostrando ${resultados.length} de ${total} alimentos. Refine a busca para ver os demais.`
                : `${total} alimento${total === 1 ? '' : 's'} encontrado${total === 1 ? '' : 's'}.`}
            </p>
            <ul className="max-h-52 overflow-y-auto rounded-md border border-linha bg-white" aria-label="Resultados da busca de alimentos">
              {recentesPrimeiro(resultados, recentes).map((alimento) => (
                <li key={alimento.id} className="flex items-stretch border-b border-linha last:border-b-0">
                  <button
                    type="button"
                    disabled={!alimento.disponivelParaCalculo}
                    onClick={() => selecionar(alimento)}
                    className="min-h-11 min-w-0 flex-1 px-3 py-2 text-left text-sm hover:bg-superficie-hover disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primaria"
                  >
                    <span className="block font-medium text-tinta">{alimento.nome}</span>
                    <span className="block text-xs text-texto-suave">
                      {/* Fonte e versao sempre visiveis: a mesma preparacao tem
                          valores diferentes entre tabelas, e a escolha e clinica. */}
                      {[alimento.preparacao, alimento.fonte ? `${alimento.fonte.nome} ${alimento.fonte.versao}` : null]
                        .filter(Boolean)
                        .join(' - ') || 'Catálogo nutricional'}
                      {!alimento.disponivelParaCalculo ? ' - composição incompleta' : ''}
                      {idsRecentes.has(alimento.id) ? ' - usado há pouco' : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={alimento.favorito === true}
                    aria-label={`${alimento.favorito ? 'Remover' : 'Adicionar'} ${alimento.nome} ${alimento.favorito ? 'dos' : 'aos'} favoritos`}
                    title={alimento.favorito ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                    disabled={favoritosEmAtualizacao.has(alimento.id)}
                    onClick={() => void alternarFavorito(alimento)}
                    className="min-h-11 min-w-11 px-3 text-primaria hover:bg-superficie-hover disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-primaria"
                  >
                    <Star aria-hidden="true" size={18} fill={alimento.favorito ? 'currentColor' : 'none'} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>

      <AlimentosPersonalizados
        key={`${pacienteId}:${contextoEdicao}:${valor.chaveCliente}`}
        podeEditar={podeEditar}
        contextoSelecao={JSON.stringify([
          valor.alimentoComposicaoId ?? null,
          valor.alimentoPersonalizado?.id ?? null,
          valor.alimentoPersonalizado?.revisao ?? null,
          valor.alimentoPersonalizado?.aplicacaoId ?? null
        ])}
        aoSelecionar={({ alimento, aplicacaoId }) => selecionarPersonalizado(alimento, aplicacaoId)}
      />

      <div className="grid gap-3 sm:grid-cols-3 [&>div]:min-w-0 [&_input]:min-w-0">
        <div className="grid gap-1 sm:col-span-3">
          <Rotulo htmlFor={`${id}-descricao`}>Alimento</Rotulo>
          <Campo
            id={`${id}-descricao`}
            value={valor.descricao}
            onChange={(evento) => aoAlterar({ ...valor, descricao: evento.target.value })}
            disabled={possuiVinculoBiblioteca}
            maxLength={240}
            required
          />
        </div>
        <div className="grid gap-1">
          <Rotulo htmlFor={`${id}-quantidade`}>Quantidade</Rotulo>
          <Campo
            id={`${id}-quantidade`}
            type="text" inputMode="decimal" maxLength={32}
            min="0.001"
            max="10000"
            step="0.001"
            value={valor.quantidade}
            onChange={(evento) => alterarQuantidade(evento.target.value)}
            required
          />
        </div>
        <div className="grid gap-1">
          <Rotulo htmlFor={`${id}-unidade`}>Unidade</Rotulo>
          <Campo
            id={`${id}-unidade`}
            value={valor.unidade}
            onChange={(evento) => aoAlterar({ ...valor, unidade: evento.target.value, medidaCaseira: null, referenciaMedidaCaseira: undefined })}
            maxLength={40}
            required
          />
        </div>
        <div className="grid gap-1">
          <Rotulo htmlFor={`${id}-gramas`}>Porção (g)</Rotulo>
          <Campo
            id={`${id}-gramas`}
            type="text" inputMode="decimal" maxLength={32}
            min="0.001"
            max="10000"
            step="0.001"
            value={valor.porcaoGramas}
            onChange={(evento) => aoAlterar({ ...valor, porcaoGramas: evento.target.value, medidaCaseira: null, referenciaMedidaCaseira: undefined })}
            required
          />
        </div>
      </div>

      {idBiblioteca ? <MedidasCaseirasAlimento
        key={`${origemBiblioteca}:${idBiblioteca}:${pacienteId}:${contextoEdicao}:${valor.chaveCliente}`}
        alimentoId={idBiblioteca}
        origemBiblioteca={origemBiblioteca}
        quantidade={valor.quantidade}
        aplicada={valor.medidaCaseira}
        referenciaAplicada={valor.referenciaMedidaCaseira}
        podeEditar={podeEditar}
        aoAplicar={aplicarMedida}
      /> : null}

      {possuiVinculoBiblioteca ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Item de catalogo nao tem campos editaveis de nutriente, entao a
              porcao calculada e o unico retorno nutricional da linha. */}
          {mostrarResumo ? <p className="text-xs tabular-nums text-texto-suave" aria-label={resumoPorcaoAlimento(resumo ?? valor).acessivel}>{resumoPorcaoAlimento(resumo ?? valor).visual}</p> : <p role="status" className="text-xs text-texto-suave">Resumo nutricional aguardando materialização.</p>}
          <button
            type="button"
            onClick={() => aoAlterar({ ...valor, alimentoComposicaoId: undefined, alimentoPersonalizado: valor.alimentoPersonalizado ? null : undefined, fonteRotulo: undefined, medidaCaseira: null, referenciaMedidaCaseira: undefined })}
            className="flex min-h-11 w-fit items-center text-xs font-semibold text-primaria underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
          >
            Transformar em item manual
          </button>
        </div>
      ) : (
        <fieldset className="grid gap-2 rounded-md bg-superficie p-3">
          <legend className="px-1 text-xs font-semibold uppercase text-texto-suave">Nutrientes por 100 g</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {([
              ['energiaKcal', 'Energia (kcal)'],
              ['proteinasG', 'Proteínas (g)'],
              ['carboidratosG', 'Carboidratos (g)'],
              ['gordurasG', 'Gorduras (g)']
            ] as const).map(([campo, rotuloNutriente]) => (
              <label key={campo} className="grid gap-1 text-xs font-semibold text-texto-suave">
                {rotuloNutriente}
                <Campo
                  type="text" inputMode="decimal" maxLength={32}
                  min="0"
                  step="0.0001"
                  value={valor.nutrientesPor100g[campo] ?? ''}
                  onChange={(evento) =>
                    alterarNutriente(campo, evento.target.value)
                  }
                  required
                />
              </label>
            ))}
          </div>
          {/* Fibras e sodio ficam recolhidos para a linha respirar. Os quatro
              campos acima sao obrigatorios e por isso continuam a vista: um
              campo required escondido reprova o envio sem o profissional ver
              onde. */}
          <details className="mt-1">
            <summary className="flex min-h-11 w-fit cursor-pointer items-center text-xs font-semibold text-primaria focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria">
              Mais nutrientes (opcional)
            </summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {([
                ['fibrasG', 'Fibras (g)'],
                ['sodioMg', 'Sódio (mg)']
              ] as const).map(([campo, rotuloNutriente]) => (
                <label key={campo} className="grid gap-1 text-xs font-semibold text-texto-suave">
                  {rotuloNutriente}
                  <Campo
                    type="text" inputMode="decimal" maxLength={32}
                    min="0"
                    step="0.0001"
                    value={valor.nutrientesPor100g[campo] ?? ''}
                    onChange={(evento) =>
                      alterarNutriente(campo, evento.target.value)
                    }
                  />
                </label>
              ))}
            </div>
          </details>
          <details className="mt-1">
            <summary className="flex min-h-11 w-fit cursor-pointer items-center text-xs font-semibold text-primaria focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria">
              Micronutrientes por 100 g (opcional)
            </summary>
            <p className="mt-1 text-xs text-texto-suave">Informe somente valores conhecidos do alimento manual. Campos vazios permanecem sem valor informado.</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CAMPOS_MICRONUTRIENTES_PLANO.map(({ codigo, rotulo: rotuloMicro, unidade }) => (
                <label key={codigo} className="grid gap-1 text-xs font-semibold text-texto-suave">
                  {rotuloMicro} ({unidade})
                  <Campo
                    type="text" inputMode="decimal" maxLength={32} min="0" step="0.0001"
                    value={valor.micronutrientesPor100g?.[codigo] ?? ''}
                    onChange={(evento) => aoAlterar({ ...valor, micronutrientesPor100g: { ...valor.micronutrientesPor100g, [codigo]: evento.target.value } })}
                  />
                </label>
              ))}
            </div>
          </details>
        </fieldset>
      )}
    </fieldset>
  );
}
