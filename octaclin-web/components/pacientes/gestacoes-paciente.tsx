'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Botao } from '@/components/ui/botao';
import { Selecao } from '@/components/ui/campo';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { AlertaOperacional } from '@/components/ui/feedback';
import { useInformarRascunho } from '@/lib/usar-protecao-alteracoes-nao-salvas';
import { useDialogos } from '@/components/ui/dialogos';
import { solicitarGestacao, urlGestacoes, type DetalheGestacaoApi, type GestacaoApi, type PaginaGestacoesApi, type ReferenciaGestacaoApi } from '@/lib/gestacoes-paciente-api';
import { FormularioReferenciaGestacao } from './formulario-gestacao';
import { GraficoGestacional } from './grafico-gestacional';
import { mensagemErro, mensagemErroAcao } from '@/lib/erros-interface';
export function GestacoesPaciente({ pacienteId,podeGerenciar,aoAlterarRascunho }: { pacienteId: string; podeGerenciar: boolean; aoAlterarRascunho?: (pendente: boolean) => void }) {
  const [itens,setItens] = useState<GestacaoApi[]>([]),[cursor,setCursor] = useState<string|null>(null);
  const [id,setId] = useState(''),[detalhe,setDetalhe] = useState<DetalheGestacaoApi|null>(null);
  const [nova,setNova] = useState(false),[erro,setErro] = useState(''),[falhaCarga,setFalhaCarga] = useState(false),[ocupado,setOcupado] = useState(false);
  const [digitado,setDigitado] = useState(false);
  useInformarRascunho(digitado,aoAlterarRascunho);
  const { confirmar, dialogos } = useDialogos();
  const montado = useRef(false),selecao = useRef(0),chave = useRef<{ body: string; id: string }|null>(null);
  const base = urlGestacoes(pacienteId);
  const carregar = useCallback(async (mais?: string) => {
    const r = await solicitarGestacao<PaginaGestacoesApi<GestacaoApi>>(`${base}${mais ? '?cursor='+encodeURIComponent(mais) : ''}`);
    if (!montado.current) return;
    setFalhaCarga(false);setItens(anterior => mais ? [...anterior,...r.itens] : r.itens);setCursor(r.proximoCursor);
  },[base]);
  useEffect(() => { montado.current = true;void carregar().catch(() => {if (montado.current) setFalhaCarga(true);});return () => {montado.current = false;selecao.current++;}; },[carregar]);
  async function abrir(escolha: string,mais?: string) {
    const request = ++selecao.current;setId(escolha);setErro('');if (!mais) {setDetalhe(null);setDigitado(false);}
    if (!escolha) return;
    setOcupado(true);
    try {
      const d = await solicitarGestacao<DetalheGestacaoApi>(`${base}/${encodeURIComponent(escolha)}${mais ? '?cursor='+encodeURIComponent(mais) : ''}`);
      if (montado.current && request === selecao.current) setDetalhe(anterior => mais && anterior ? { ...d,avaliacoes: [...anterior.avaliacoes,...d.avaliacoes],seriesReferencia: [...anterior.seriesReferencia,...d.seriesReferencia.filter(s => !anterior.seriesReferencia.some(a => a.numero === s.numero))] } : d);
    } catch (e) {if (montado.current && request === selecao.current) {setDetalhe(null);setErro(mensagemErro(e, 'Não foi possível abrir a gestação.'));}}
    finally {if (montado.current && request === selecao.current) setOcupado(false);}
  }
  async function executar(acao: 'criar'|'referencias'|'encerrar'|'reabrir'|'compartilhamento',referencia?: ReferenciaGestacaoApi) {
    const selecionada = detalhe;
    if (acao !== 'criar' && !selecionada) return;
    const pergunta: Parameters<typeof confirmar>[0] = acao === 'compartilhamento'
      ? selecionada?.compartilhada
        ? { titulo: 'Retirar do portal?',mensagem: 'Todo o acompanhamento gestacional deixa de aparecer no portal.',rotuloConfirmar: 'Retirar do portal' }
        : { titulo: 'Liberar no portal?',mensagem: 'Todas as avaliações atuais e futuras desta gestação ficam liberadas. O paciente também precisará aceitar o termo. Notas internas não serão incluídas.',rotuloConfirmar: 'Liberar no portal',variante: 'primario' }
      : acao === 'referencias'
        ? { titulo: 'Criar uma nova versão da referência?',mensagem: 'Ela vale para as próximas avaliações. O histórico será preservado.',rotuloConfirmar: 'Criar nova versão',variante: 'primario' }
        : acao === 'encerrar'
          ? { titulo: 'Encerrar esta gestação?',mensagem: 'Novos registros ficam bloqueados; o histórico e o compartilhamento autorizado permanecem.',rotuloConfirmar: 'Encerrar gestação' }
          : acao === 'reabrir'
            ? { titulo: 'Reabrir esta gestação?',mensagem: 'Ela volta a aceitar novos registros.',rotuloConfirmar: 'Reabrir gestação',variante: 'primario' }
            : { titulo: 'Abrir esta gestação?',mensagem: 'Ela começa com a referência informada.',rotuloConfirmar: 'Abrir gestação',variante: 'primario' };
    if (!(await confirmar(pergunta))) return;
    setOcupado(true);setErro('');
    try {
      let d: GestacaoApi;
      if (acao === 'criar') {
        const body = JSON.stringify(referencia);
        if (!chave.current || chave.current.body !== body) chave.current = { body,id: crypto.randomUUID() };
        d = await solicitarGestacao<GestacaoApi>(base,'POST',{ confirmar: true,chaveCriacao: chave.current.id,referencia });
        if (!montado.current) return;
        chave.current = null;setNova(false);
      } else {
        d = await solicitarGestacao<GestacaoApi>(`${base}/${encodeURIComponent(selecionada!.id)}/${acao}`,acao === 'compartilhamento' ? 'PUT' : 'POST',{ confirmar: true,versao: selecionada!.versao,...(referencia ? { referencia } : {}),...(acao === 'compartilhamento' ? { compartilhada: !selecionada!.compartilhada } : {}) });
        if (!montado.current) return;
      }
      await carregar();if (montado.current) await abrir(d.id);
    } catch (e) {if (montado.current) setErro(mensagemErroAcao(e, 'Não foi possível concluir. Atualize e confira antes de tentar novamente.'));}
    finally {if (montado.current) setOcupado(false);}
  }
  return <Cartao><CartaoCabecalho><CartaoTitulo>Acompanhamento gestacional</CartaoTitulo></CartaoCabecalho><CartaoConteudo className="grid gap-4">
    {dialogos}
    {erro ? <p role="alert">{erro}</p> : null}
    {falhaCarga ? <AlertaOperacional mensagem="Não foi possível carregar as gestações." aoTentarNovamente={() => void carregar().catch(() => {if (montado.current) setFalhaCarga(true);})}/> : null}
    <div className="flex flex-wrap gap-2"><label className="min-w-60 flex-1">Gestação<Selecao disabled={ocupado} value={id} onChange={e => {setNova(false);void abrir(e.target.value);}}><option value="">Selecione uma gestação</option>{itens.map((g,i) => <option key={g.id} value={g.id}>Gestação {i+1} — {g.status} — {g.criadoEm.slice(0,10)}</option>)}</Selecao></label>
      {podeGerenciar ? <Botao disabled={ocupado} onClick={() => {selecao.current++;setDetalhe(null);setId('');setDigitado(false);setNova(true);}}>Abrir gestação</Botao> : null}
      <Botao disabled={ocupado} onClick={() => void carregar().catch(() => setErro('Não foi possível atualizar.'))}>Atualizar</Botao>
      {cursor ? <Botao disabled={ocupado} onClick={() => void carregar(cursor).catch(() => setErro('Não foi possível carregar mais.'))}>Mais gestações</Botao> : null}
    </div>
    {!itens.length && !nova && !falhaCarga ? <p>Nenhuma gestação registrada. Os registros antigos não são vinculados automaticamente.</p> : null}
    {nova ? <div onChange={() => setDigitado(true)}><FormularioReferenciaGestacao key="nova" ocupado={ocupado} salvar={r => void executar('criar',r)}/></div> : null}
    {detalhe ? <>
      <p>Gestação {detalhe.status}. Referência atual: versão {detalhe.numero}. Portal: {detalhe.compartilhada ? 'liberado, sujeito ao aceite do paciente' : 'não liberado'}.</p>
      {podeGerenciar ? <div className="flex flex-wrap gap-2"><Botao disabled={ocupado} onClick={() => void executar(detalhe.status === 'ativa' ? 'encerrar' : 'reabrir')}>{detalhe.status === 'ativa' ? 'Encerrar gestação' : 'Reabrir gestação'}</Botao><Botao disabled={ocupado} onClick={() => void executar('compartilhamento')}>{detalhe.compartilhada ? 'Retirar do portal' : 'Liberar no portal'}</Botao></div> : null}
      {podeGerenciar && detalhe.status === 'ativa' ? <details onChange={() => setDigitado(true)}><summary>Corrigir peso/altura: criar referência nova</summary><FormularioReferenciaGestacao key={`${detalhe.id}:${detalhe.numero}`} inicial={detalhe.referencia} ocupado={ocupado} salvar={r => void executar('referencias',r)}/></details> : null}
      <GraficoGestacional key={detalhe.id} avaliacoes={detalhe.avaliacoes} series={detalhe.seriesReferencia} parcial={!!detalhe.proximoCursor}/>
      {detalhe.proximoCursor ? <Botao disabled={ocupado} onClick={() => void abrir(detalhe.id,detalhe.proximoCursor!)}>Carregar mais avaliações</Botao> : null}
    </> : null}
  </CartaoConteudo></Cartao>;
}
