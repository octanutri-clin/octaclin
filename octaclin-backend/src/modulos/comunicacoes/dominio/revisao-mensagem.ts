import { createHash } from 'node:crypto';

/** Campos do template que definem o que o canal envia (o worker relê o template na hora do envio). */
export interface TemplateRevisado {
  id: string;
  canal: string;
  nome?: string | null;
  codigoExterno?: string | null;
  conteudo?: Record<string, unknown> | null;
}

function ordenarChaves(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ordenarChaves);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.keys(valor as Record<string, unknown>)
        .sort()
        .map((chave) => [chave, ordenarChaves((valor as Record<string, unknown>)[chave])])
    );
  }
  return valor;
}

/**
 * R4-691-26: revisão do template usado ao montar o aviso. O worker renderiza o envio com o template atual;
 * se ele mudou (idioma, parâmetros, código externo, HTML), o aviso gravado não é mais o que sairia e a
 * mensagem é suprimida. R4-691-28: o nome entra porque é o identificador na Meta quando não há código externo
 * e o assunto de reserva do e-mail; renomear também suprime. A ordem das chaves do JSON não altera a revisão;
 * a ordem dos arrays altera.
 * `aprovado` fica de fora: template reprovado já é recusado pelo próprio worker.
 */
export function revisaoTemplateMensagem(template: TemplateRevisado): string {
  const base = [
    'template:v2', template.id, template.canal, template.nome ?? null, template.codigoExterno ?? null,
    ordenarChaves(template.conteudo ?? {})
  ];
  return createHash('sha256').update(JSON.stringify(base)).digest('hex');
}

/**
 * R4-691-24/25: chave de idempotência do substituto de uma mensagem. Depende só do id da mensagem
 * substituída (opaco, sem dado da consulta): cada elo da cadeia tem no máximo um substituto, e quem
 * confere segue a cadeia até o elo atual em vez de criar outro.
 */
export function chaveMensagemSubstituta(mensagemId: string): string {
  return `mensagem-substituta:${mensagemId}`;
}

/** Campos internos de conferência que não voltam para a API. */
export const CAMPOS_INTERNOS_MENSAGEM = ['versaoAviso', 'revisaoTemplate'] as const;
