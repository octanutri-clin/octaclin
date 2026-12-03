import { ConflictException } from '@nestjs/common';
import { conferenciaPortalDisponivel, exigirConferenciaPortalDisponivel } from './conferencia-portal-disponivel';

// FOOD06 P3-11 (NUX-B2 da P3-9): o portal só aceita informação ou pedido quando o titular do paciente pode conferir. Sintético.
const tenant = '11111111-1111-4111-8111-111111111111';
const paciente = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const g = (linhas: unknown[]) => ({ query: jest.fn(async () => linhas) });

describe('conferência disponível para o portal (P3-11)', () => {
  it('verdadeiro só com titular não arquivado, conta Professional ativa e concessão restricoes.confirmar vigente, travada contra revogação', async () => {
    const com = g([{ ok: 1 }]);
    expect(await conferenciaPortalDisponivel(com as never, tenant, paciente)).toBe(true);
    const [sql, parametros] = (com.query.mock.calls as unknown as Array<[string, unknown[]]>)[0];
    expect(parametros).toEqual([tenant, paciente]);
    const n = sql.replace(/\s+/g, ' ');
    expect(n).toContain('f.id = p.profissional_responsavel_id and f.arquivado_em is null');
    expect(n).toContain("u.ativo and u.role = 'Professional'");
    expect(n).toContain("c.permissao = 'restricoes.confirmar' and c.revogada_em is null");
    expect(n).toContain('where p.tenant_id = $1 and p.id = $2');
    expect(n).toMatch(/for share of c$/);
    expect(sql).not.toContain(tenant); expect(sql).not.toContain(paciente);
    expect(await conferenciaPortalDisponivel(g([]) as never, tenant, paciente)).toBe(false);
  });

  it('exigir: sem conferência disponível é 409 genérico (a tela recarrega e mostra o aviso), sem dizer o motivo', async () => {
    await expect(exigirConferenciaPortalDisponivel(g([{ ok: 1 }]) as never, tenant, paciente)).resolves.toBeUndefined();
    const erro = await exigirConferenciaPortalDisponivel(g([]) as never, tenant, paciente).catch(e => e);
    expect(erro).toBeInstanceOf(ConflictException);
    expect(JSON.stringify(erro.getResponse())).not.toMatch(/concess|permiss|profissional/i);
  });
});
