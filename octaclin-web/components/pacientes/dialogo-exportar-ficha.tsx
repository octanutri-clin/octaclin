'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { reautenticar } from '@/lib/auth-api';
import { zipCompleto } from '@/lib/zip-completo';
import { CampoSenha } from '@/components/auth/campo-senha';
import { Botao } from '@/components/ui/botao';
import { Rotulo } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { mensagemErroAcao } from '@/lib/erros-interface';

const ERRO = 'Não foi possível exportar a ficha. Nada foi baixado. Tente novamente.';
const INTERROMPIDO = 'O download foi interrompido e nada foi salvo. Tente novamente.';

interface Props {
  paciente: { id: string; nome: string } | null;
  aoFechar: () => void;
  aoConcluir: (mensagem: string) => void;
}

/** Quem pode ver o botão. O backend confere de novo: papel, carteira e senha. */
export function podeExportarFicha(papel: string | null | undefined, permissoes: string[]) {
  return (papel === 'Professional' || papel === 'SuperAdmin') && permissoes.includes('pacientes.gerenciar');
}

/** Dia e hora do aparelho distinguem duas exportações. O nome do paciente fica fora: o arquivo passa por pastas e e-mails. */
function nomeDoArquivo(agora: Date) {
  const dois = (valor: number) => String(valor).padStart(2, '0');
  return `ficha-paciente-${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}-${dois(agora.getHours())}h${dois(agora.getMinutes())}.zip`;
}

async function baixar(pacienteId: string, signal: AbortSignal) {
  const resposta = await fetch(`/api/pacientes/${encodeURIComponent(pacienteId)}/exportacao`, { method: 'POST', cache: 'no-store', signal });
  if (!resposta.ok) {
    const corpo = (await resposta.json().catch(() => null)) as { mensagem?: unknown } | null;
    throw new Error(typeof corpo?.mensagem === 'string' ? corpo.mensagem : ERRO);
  }
  // Conexão que cai no meio faz `blob()` falhar; corte ou estrago que chega como fim normal só aparece conferindo o próprio ZIP.
  const arquivo = await resposta.blob().catch(() => { throw new Error(INTERROMPIDO); });
  if (!(await zipCompleto(arquivo, signal))) throw new Error(INTERROMPIDO);
  signal.throwIfAborted();
  const nome = nomeDoArquivo(new Date());
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = nome;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
  return nome;
}

export function DialogoExportarFicha({ paciente, aoFechar, aoConcluir }: Props) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string>();
  const [preparando, setPreparando] = useState(false);
  const emVoo = useRef<AbortController | null>(null);
  const botaoCancelar = useRef<HTMLButtonElement>(null);
  useEffect(() => () => emVoo.current?.abort(), []);
  // O campo de senha some durante a espera; sem isto, o foco do teclado sairia do diálogo.
  useEffect(() => { if (preparando) botaoCancelar.current?.focus(); }, [preparando]);

  function fechar() {
    emVoo.current?.abort();
    emVoo.current = null;
    setSenha('');
    setErro(undefined);
    setPreparando(false);
    aoFechar();
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!paciente || emVoo.current) return;
    const controle = new AbortController();
    emVoo.current = controle;
    setErro(undefined);
    setPreparando(true);
    try {
      await reautenticar(senha);
      controle.signal.throwIfAborted();
      const nome = await baixar(paciente.id, controle.signal);
      fechar();
      aoConcluir(`A ficha de ${paciente.nome} foi baixada como ${nome}. Entregue só ao paciente ou a quem ele autorizou.`);
    } catch (falha) {
      if (controle.signal.aborted) return;
      emVoo.current = null;
      setPreparando(false);
      setErro(falha instanceof TypeError ? 'A conexão falhou e nada foi baixado. Tente novamente.' : mensagemErroAcao(falha, ERRO));
    }
  }

  return (
    <Modal
      aberto={paciente !== null}
      // Durante a espera, um clique fora ou Esc não descarta a exportação; só o botão de cancelar.
      aoFechar={() => { if (!preparando) fechar(); }}
      titulo="Exportar ficha completa"
      descricao={paciente ? `Baixe a ficha de ${paciente.nome} em um arquivo ZIP, com PDF, dados e anexos.` : undefined}
    >
      <form className="grid gap-4" onSubmit={enviar}>
        <p className="text-sm text-texto-suave">
          Entra só o que já foi salvo. Se algo não puder ser incluído, o arquivo LEIA-ME, dentro do ZIP, diz o que faltou.
        </p>
        <p className="text-sm text-texto-suave">
          Se o paciente só quer ler ou imprimir, entregue apenas o <strong className="text-tinta">ficha.pdf</strong>, que está dentro do ZIP. Se ele pediu a cópia completa, entregue o ZIP inteiro.
        </p>
        {preparando ? (
          <p role="status" className="text-sm text-tinta">Preparando o arquivo. Pode levar alguns minutos; mantenha esta página aberta.</p>
        ) : (
          <div className="grid gap-1.5">
            <Rotulo htmlFor="senha-exportar-ficha">Confirme sua senha</Rotulo>
            <CampoSenha id="senha-exportar-ficha" value={senha} onChange={(evento) => setSenha(evento.target.value)} autoComplete="current-password" required autoFocus />
          </div>
        )}
        {erro ? <div role="alert" className="text-sm text-perigo">{erro}</div> : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Botao ref={botaoCancelar} type="button" variante="secundario" onClick={fechar}>{preparando ? 'Cancelar exportação' : 'Cancelar'}</Botao>
          <Botao type="submit" variante="primario" carregando={preparando}>{preparando ? 'Preparando' : 'Exportar ficha'}</Botao>
        </div>
      </form>
    </Modal>
  );
}
