'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Abas } from '@/components/ui/abas';
import { classesBotao } from '@/components/ui/botao';
import { Cartao, CartaoConteudo } from '@/components/ui/cartao';
import { obterSessao } from '@/lib/auth-api';
import { GUIA_CLINICA, GUIA_PACIENTE } from '@/lib/guias.gerado';
import { novidadesPara, type PublicoNovidade } from '@/lib/novidades';
import { Guia } from './guia';

/** O conteúdo é público e fixo: o papel só escolhe o que mostrar primeiro. */
function usePublico(): PublicoNovidade | null {
  const [publico, setPublico] = useState<PublicoNovidade | null>(null);
  useEffect(() => {
    void obterSessao()
      .then((sessao) => setPublico(sessao?.papel === 'Patient' ? 'paciente' : 'clinica'))
      .catch(() => setPublico('clinica'));
  }, []);
  return publico;
}

function Moldura({ titulo, outro, children }: { titulo: string; outro: { href: string; rotulo: string }; children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-4xl gap-4 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-tinta">{titulo}</h1>
        <div className="flex flex-wrap gap-2">
          <Link href={outro.href as Route} className={classesBotao()}>{outro.rotulo}</Link>
          <Link href={'/' as Route} prefetch={false} className={classesBotao()}><ArrowLeft size={16} aria-hidden="true" />Voltar ao sistema</Link>
        </div>
      </div>
      {children}
    </main>
  );
}

export function PaginaAjuda() {
  const publico = usePublico();
  const idAbas = useId();
  const [aba, setAba] = useState('clinica');
  return (
    <Moldura titulo="Ajuda" outro={{ href: '/conta/novidades', rotulo: 'O que mudou' }}>
      {publico === 'paciente' ? <Cartao><CartaoConteudo><Guia blocos={GUIA_PACIENTE} /></CartaoConteudo></Cartao> : null}
      {publico === 'clinica' ? (
        <>
          <Abas
            identificador={idAbas}
            rotulo="Guias"
            abas={[{ id: 'clinica', rotulo: 'Guia da clínica' }, { id: 'paciente', rotulo: 'Guia do paciente' }]}
            ativaId={aba}
            aoMudar={setAba}
          />
          {(['clinica', 'paciente'] as const).map((id) => (
            <div key={id} id={`${idAbas}-${id}-painel`} role="tabpanel" aria-labelledby={`${idAbas}-${id}-aba`} hidden={aba !== id}>
              {aba === id ? <Cartao><CartaoConteudo><Guia blocos={id === 'clinica' ? GUIA_CLINICA : GUIA_PACIENTE} /></CartaoConteudo></Cartao> : null}
            </div>
          ))}
        </>
      ) : null}
    </Moldura>
  );
}

const dataExtensa = (data: string) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${data}T00:00:00.000Z`));

export function PaginaNovidades() {
  const publico = usePublico();
  return (
    <Moldura titulo="O que mudou" outro={{ href: '/conta/ajuda', rotulo: 'Ajuda' }}>
      {publico ? novidadesPara(publico).map((grupo) => (
        <Cartao key={grupo.data}>
          <CartaoConteudo className="grid gap-2 text-sm text-tinta">
            <h2 className="text-base font-semibold"><time dateTime={grupo.data}>{dataExtensa(grupo.data)}</time></h2>
            <ul className="grid list-disc gap-1 pl-5">{grupo.itens.map((item) => <li key={item.texto}>{item.texto}</li>)}</ul>
          </CartaoConteudo>
        </Cartao>
      )) : null}
    </Moldura>
  );
}
