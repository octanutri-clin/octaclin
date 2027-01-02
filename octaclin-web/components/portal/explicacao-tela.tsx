'use client';

import { useSyncExternalStore } from 'react';
import { Info } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import type { SecaoPortal } from './apoio-portal-paciente';

/** Guarda só o nome das telas já explicadas, nunca o que a pessoa viu ou escreveu nelas. */
const CHAVE = 'octaclin:portal:telas-explicadas';

const TEXTOS: Partial<Record<SecaoPortal, string>> = {
  inicio: 'Aqui aparece o que fazer agora: a próxima tarefa, a próxima consulta e o seu plano.',
  agenda: 'Suas próximas consultas ficam aqui. Você pode guardar cada uma no calendário do celular ou pedir para desmarcar.',
  plano: 'Este é o plano que a sua nutricionista publicou. Em “Trocas liberadas” você escolhe outra opção já aprovada por ela.',
  checkins: 'Conte como foi o seu dia. Sem internet, o registro fica guardado neste aparelho e é enviado depois.',
  receitas: 'As receitas que a sua nutricionista compartilhou. Abra uma receita para cozinhar com a tela grande.',
  formularios: 'Perguntas que a clínica enviou para conhecer você melhor. Dá para parar e continuar depois.',
  mensagens: 'Converse com a equipe por aqui. A resposta não é imediata. Em uma emergência, ligue 192.',
  perfil: 'Confira os seus contatos e escolha como prefere receber os avisos.',
  privacidade: 'Os documentos que você aceitou e os pedidos sobre os seus dados ficam aqui.'
};

const ouvintes = new Set<() => void>();
let naMemoria: string[] = [];

function lerVistas(): string {
  try {
    return window.localStorage.getItem(CHAVE) ?? naMemoria.join(',');
  } catch {
    return naMemoria.join(',');
  }
}

function marcarVista(secao: SecaoPortal) {
  naMemoria = [...new Set([...lerVistas().split(',').filter(Boolean), secao])];
  try {
    window.localStorage.setItem(CHAVE, naMemoria.join(','));
  } catch {
    // Navegador sem armazenamento: a explicação volta na próxima visita.
  }
  ouvintes.forEach((avisar) => avisar());
}

function assinar(avisar: () => void) {
  ouvintes.add(avisar);
  return () => { ouvintes.delete(avisar); };
}

/** Explicação curta na primeira visita. Some ao tocar em "Entendi" e não volta neste aparelho. */
export function ExplicacaoTela({ secao }: { secao: SecaoPortal }) {
  // No servidor conta como vista: assim nada aparece e some ao carregar.
  const vistas = useSyncExternalStore(assinar, lerVistas, () => null);
  const texto = TEXTOS[secao];
  if (!texto || vistas === null || vistas.split(',').includes(secao)) return null;
  return (
    <aside aria-label="Sobre esta tela" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-linha bg-primaria-suave px-4 py-3 text-sm text-tinta">
      <p className="flex min-w-0 flex-1 basis-56 items-start gap-2 break-words">
        <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-primaria-forte" />
        {texto}
      </p>
      <Botao type="button" tamanho="sm" onClick={() => marcarVista(secao)}>Entendi</Botao>
    </aside>
  );
}
