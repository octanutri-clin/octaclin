import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// A página é um componente de cliente, que não pode exportar metadados.
export const metadata: Metadata = { title: 'Conquistas e círculos | OctaClin' };

export default function LayoutConquistasPortal({ children }: { children: ReactNode }) {
  return children;
}
