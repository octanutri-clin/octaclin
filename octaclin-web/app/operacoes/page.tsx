import type { Metadata } from 'next';
import { ConsoleShell } from '@/components/app/console-shell';
import { PainelOperacoes } from '@/components/operacoes/painel-operacoes';

export const metadata: Metadata = { title: 'Operações | OctaClin' };

export default function OperacoesPage() {
  return (
    <ConsoleShell titulo="Confiabilidade OctaClin" subtitulo="Operações">
      <PainelOperacoes />
    </ConsoleShell>
  );
}
