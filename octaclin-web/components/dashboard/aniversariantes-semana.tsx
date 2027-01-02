'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useEffect, useRef, useState } from 'react';
import { Cake } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Aviso } from '@/components/ui/feedback';
import { aniversariantesDosProximosDias, type Aniversariante } from '@/lib/aniversarios';
import { listarPacientes, type PacienteResumo } from '@/lib/cadastros-api';
import { dataCivilDeHoje } from '@/lib/data-civil';
import { mensagemErro } from '@/lib/erros-interface';

const POR_PAGINA = 100;
/** Acima disto a busca para e avisa, em vez de ler a clínica inteira sem fim. */
const MAXIMO_DE_PAGINAS = 30;

interface Resultado { lista: Aniversariante<PacienteResumo>[]; semData: number; incompleta: boolean }

const quando = (item: Aniversariante<PacienteResumo>) => item.emDias === 0 ? 'Hoje' : item.emDias === 1 ? 'Amanhã'
  : new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(`${item.dia}T00:00:00.000Z`));

/** Só procura quando a pessoa pede: o nascimento vem da lista de pacientes, que é lida por páginas. */
export function AniversariantesSemana({ profissionalId }: { profissionalId?: string }) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [procurando, setProcurando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const ativo = useRef(true);
  useEffect(() => {
    ativo.current = true;
    return () => { ativo.current = false; };
  }, []);

  async function procurar() {
    setProcurando(true);
    setErro(null);
    try {
      const pessoas = new Map<string, PacienteResumo>();
      let total = Infinity;
      let pagina = 0;
      while (ativo.current && pagina < MAXIMO_DE_PAGINAS && pagina * POR_PAGINA < total) {
        pagina += 1;
        const resposta = await listarPacientes({ pagina, limite: POR_PAGINA, profissionalId });
        total = resposta.total;
        resposta.itens.forEach((paciente) => pessoas.set(paciente.id, paciente));
        if (!resposta.itens.length) break;
      }
      if (!ativo.current) return;
      const lidos = [...pessoas.values()];
      setResultado({
        lista: aniversariantesDosProximosDias(lidos, dataCivilDeHoje()),
        semData: lidos.filter((paciente) => !paciente.dataNascimento).length,
        incompleta: pagina * POR_PAGINA < total
      });
    } catch (erroAtual) {
      if (ativo.current) setErro(mensagemErro(erroAtual, 'Não foi possível procurar os aniversariantes.'));
    } finally {
      if (ativo.current) setProcurando(false);
    }
  }

  return (
    <section aria-labelledby="aniversariantes-titulo" className="grid gap-3 border-y border-linha py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 id="aniversariantes-titulo" className="text-base font-semibold text-tinta">Aniversariantes da semana</h3>
          <p className="text-sm text-texto-suave">De hoje até os próximos seis dias.</p>
        </div>
        <Botao type="button" onClick={() => void procurar()} disabled={procurando}>
          <Cake size={16} aria-hidden="true" />
          {procurando ? 'Procurando' : resultado ? 'Procurar de novo' : 'Ver aniversariantes'}
        </Botao>
      </div>
      {erro ? <Aviso variante="erro" mensagem={erro} /> : null}
      <div role="status" className="text-sm">
        {resultado ? (
          <>
            {resultado.lista.length ? (
              <ul className="divide-y divide-linha border-y border-linha">
                {resultado.lista.map((item) => (
                  <li key={item.pessoa.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/pacientes/${item.pessoa.id}` as Route} className="inline-flex min-h-11 min-w-0 items-center break-words font-medium text-primaria-forte hover:underline">{item.pessoa.nome}</Link>
                    <span className="text-texto-suave"><span className="inline-block first-letter:uppercase">{quando(item)}</span>, faz {item.idade} {item.idade === 1 ? 'ano' : 'anos'}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-texto-suave">Ninguém faz aniversário nesta semana.</p>}
            {resultado.semData ? <p className="mt-2 text-xs text-texto-suave">{resultado.semData === 1 ? '1 ficha está' : `${resultado.semData} fichas estão`} sem data de nascimento e não {resultado.semData === 1 ? 'entra' : 'entram'} na busca.</p> : null}
            {resultado.incompleta ? <p className="mt-2 text-xs text-texto-suave">A busca parou em {POR_PAGINA * MAXIMO_DE_PAGINAS} fichas. Pode faltar alguém.</p> : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
