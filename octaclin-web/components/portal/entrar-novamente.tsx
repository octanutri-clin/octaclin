'use client';

import { usePathname } from 'next/navigation';
import { classesBotao } from '@/components/ui/botao';
import { cn } from '@/lib/utils';

/** Os clientes do portal lançam erros com o status HTTP; 401 quer dizer que a sessão terminou. */
export function ehSessaoEncerrada(erro: unknown): boolean {
  return typeof erro === 'object' && erro !== null && 'status' in erro && erro.status === 401;
}

/** Para os avisos que não repetem o texto do servidor. */
export const SESSAO_ENCERRADA = 'Sua sessão terminou. Entre novamente.';

interface EntrarNovamenteProps {
  /** Numa ação do paciente pode haver texto digitado, que se perde ao sair da tela. */
  avisarTexto?: boolean;
  className?: string;
}

/**
 * Volta a entrar e retorna à mesma tela. O link aponta para a própria página, e não para `/login`: a navegação completa
 * passa pelo middleware, que leva ao login com `redirect` quando não há sessão, ou reabre a tela quando a pessoa já
 * entrou em outra aba. Navegação completa (`<a>`) de propósito: descarta os dados da sessão anterior guardados em memória.
 */
export function EntrarNovamente({ avisarTexto = false, className }: EntrarNovamenteProps) {
  const caminho = usePathname();
  return (
    <div className={cn('grid justify-items-start gap-2', className)}>
      {avisarTexto ? <p>Se você escreveu algo que ainda não enviou, copie o texto antes de entrar.</p> : null}
      <a href={caminho} className={classesBotao({ variante: 'primario' })}>Entrar</a>
    </div>
  );
}
