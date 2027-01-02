'use client';

import { useEffect, useRef, useState } from 'react';
import { ArchiveRestore, Download } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Campo, Rotulo } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import type { PacienteResumo } from '@/lib/cadastros-api';

function formatarData(valor?: string) {
  if (!valor) return '-';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(data);
}

/** "Jose" encontra "José". */
function paraBusca(valor: string) {
  return valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

interface LixeiraPacientesProps {
  aberta: boolean;
  pacientes: PacienteResumo[];
  /** Quantos há na lixeira, contando os que ainda não vieram. */
  total: number;
  carregandoMais: boolean;
  erro: string | null;
  aoCarregarMais: (todos: boolean) => void;
  podeGerenciar: boolean;
  restaurandoId: string | null;
  aoFechar: () => void;
  aoRestaurar: (paciente: PacienteResumo) => void;
  aoExportar?: (paciente: PacienteResumo) => void;
}

export function LixeiraPacientes(props: LixeiraPacientesProps) {
  return (
    <Modal aberto={props.aberta} aoFechar={props.aoFechar} titulo="Lixeira de pacientes" descricao="Restaure cadastros arquivados sem perder prontuário, agenda ou vínculos.">
      <ConteudoLixeira {...props} />
    </Modal>
  );
}

function ConteudoLixeira({ pacientes, total, carregandoMais, erro, podeGerenciar, restaurandoId, aoCarregarMais, aoRestaurar, aoExportar }: LixeiraPacientesProps) {
  const [busca, setBusca] = useState('');
  const listaRef = useRef<HTMLUListElement>(null);
  const focarAPartirDe = useRef<number | null>(null);
  const termo = paraBusca(busca);
  const faltam = total > pacientes.length;
  const visiveis = termo ? pacientes.filter((paciente) => paraBusca(paciente.nome).includes(termo)) : pacientes;

  useEffect(() => {
    if (termo && faltam && !carregandoMais && !erro && !restaurandoId) aoCarregarMais(true);
  }, [termo, faltam, carregandoMais, erro, restaurandoId, aoCarregarMais]);

  // Quem usa o teclado continua do primeiro nome novo, e não do topo do diálogo.
  useEffect(() => {
    const indice = focarAPartirDe.current;
    if (indice === null || pacientes.length <= indice) return;
    focarAPartirDe.current = null;
    (listaRef.current?.children[indice] as HTMLElement | undefined)?.focus();
  }, [pacientes.length]);

  if (!total && !pacientes.length) return <p className="py-8 text-center text-sm text-texto-suave">Nenhum paciente arquivado.</p>;

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Rotulo htmlFor="busca-lixeira">Buscar por nome</Rotulo>
        <Campo id="busca-lixeira" type="search" autoComplete="off" maxLength={120} value={busca} onChange={(evento) => setBusca(evento.target.value)} />
      </div>
      <p role="status" className="text-xs text-texto-suave">
        {termo
          ? faltam && !erro ? 'Procurando em toda a lixeira…' : `${visiveis.length} de ${total} com esse nome${faltam ? `. Só ${pacientes.length} foram conferidos` : ''}`
          : `Mostrando ${pacientes.length} de ${total}`}
      </p>
      {visiveis.length ? (
        <ul ref={listaRef} className="grid max-h-[50vh] gap-2 overflow-y-auto">
          {visiveis.map((paciente) => (
            <li key={paciente.id} tabIndex={-1} className="flex flex-wrap items-center gap-3 rounded-md border border-linha p-3">
              <div className="min-w-0 flex-1 basis-full sm:basis-0">
                <p className="truncate text-sm font-semibold text-texto-forte">{paciente.nome}</p>
                <p className="text-xs text-texto-suave">Arquivado em {formatarData(paciente.arquivadoEm ?? undefined)}</p>
              </div>
              {aoExportar ? <Botao type="button" tamanho="sm" onClick={() => aoExportar(paciente)} aria-label={`Exportar ficha de ${paciente.nome}`}><Download size={14} /> Exportar ficha</Botao> : null}
              {podeGerenciar ? <Botao type="button" tamanho="sm" onClick={() => aoRestaurar(paciente)} carregando={restaurandoId === paciente.id} disabled={carregandoMais}><ArchiveRestore size={14} /> Restaurar</Botao> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {erro ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-perigo-borda bg-perigo-suave px-3 py-2 text-sm text-perigo">
          {erro}
          <Botao type="button" tamanho="sm" onClick={() => aoCarregarMais(Boolean(termo))}>Tentar novamente</Botao>
        </div>
      ) : faltam && !termo ? (
        <Botao type="button" carregando={carregandoMais} disabled={Boolean(restaurandoId)} onClick={() => { focarAPartirDe.current = pacientes.length; aoCarregarMais(false); }}>Carregar mais</Botao>
      ) : null}
    </div>
  );
}
