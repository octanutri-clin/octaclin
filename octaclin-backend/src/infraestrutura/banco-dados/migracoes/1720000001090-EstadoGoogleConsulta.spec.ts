import { getMetadataArgsStorage } from 'typeorm';
import { criarOpcoesTypeOrm } from '../opcoes-typeorm';
import { AvisoLogicoMensagensNotificacao1720000001089 } from './1720000001089-AvisoLogicoMensagensNotificacao';
import { EstadoGoogleConsulta1720000001090 } from './1720000001090-EstadoGoogleConsulta';
import { AgendaConsultaOrm } from '../../../modulos/agenda/infraestrutura/agenda-consulta.orm';

describe('1090 estado do Google da consulta', () => {
  it('registra uma vez após 1089', () => {
    const ms = criarOpcoesTypeOrm().migrations as unknown[];
    expect(ms.filter(m => m === EstadoGoogleConsulta1720000001090)).toHaveLength(1);
    expect(ms.indexOf(EstadoGoogleConsulta1720000001090)).toBe(ms.indexOf(AvisoLogicoMensagensNotificacao1720000001089) + 1);
  });

  it('up é aditivo (anulável/default 0) e down recusa apagar estado gravado', async () => {
    const consultas: string[] = [];
    const q = {
      isTransactionActive: true,
      query: jest.fn(async (sql: string) => {
        consultas.push(sql);
        if (sql.startsWith('show transaction_isolation')) return [{ transaction_isolation: 'read committed' }];
        if (sql.includes('select exists')) return [{ existe: true }];
        return [];
      })
    };
    const migracao = new EstadoGoogleConsulta1720000001090();
    await migracao.up(q as never);
    const up = consultas.join('\n');
    expect(up).toMatch(/alter table agenda_consultas/);
    expect(up).toMatch(/add column google_resumo jsonb,/);
    expect(up).toMatch(/add column google_resumo_seq bigint not null default 0,/);
    expect(up).toMatch(/add column google_escrita_seq bigint not null default 0;/);
    expect(up).not.toMatch(/update |drop /);

    consultas.length = 0;
    await expect(migracao.down(q as never)).rejects.toThrow(/Rollback recusado/);
    expect(consultas.join('\n')).not.toMatch(/drop column/);
  });

  it('down sem transação ou fora de READ COMMITTED não executa nada destrutivo', async () => {
    const semTransacao = { isTransactionActive: false, query: jest.fn() };
    await expect(new EstadoGoogleConsulta1720000001090().down(semTransacao as never)).rejects.toThrow(/transacao/);
    expect(semTransacao.query).not.toHaveBeenCalled();
    const serializavel = { isTransactionActive: true, query: jest.fn(async () => [{ transaction_isolation: 'serializable' }]) };
    await expect(new EstadoGoogleConsulta1720000001090().down(serializavel as never)).rejects.toThrow(/READ COMMITTED/);
    expect(serializavel.query).toHaveBeenCalledTimes(1);
  });

  it('R4-709-10: o ORM nunca regrava vínculo, resumo ou sequências do Google (só SQL explícito)', () => {
    const colunas = getMetadataArgsStorage().columns.filter((coluna) => coluna.target === AgendaConsultaOrm);
    const protegidas = ['googleCalendarId', 'googleEventId', 'googleEventHtmlLink', 'googleResumo', 'googleResumoSeq', 'googleEscritaSeq'];
    for (const nome of protegidas) {
      const coluna = colunas.find((c) => c.propertyName === nome);
      expect({ nome, update: coluna?.options.update }).toEqual({ nome, update: false });
    }
    for (const nome of ['googleResumo', 'googleResumoSeq', 'googleEscritaSeq']) {
      expect({ nome, insert: colunas.find((c) => c.propertyName === nome)?.options.insert }).toEqual({ nome, insert: false });
    }
  });
});
