import { chaveMensagemSubstituta, revisaoTemplateMensagem } from './revisao-mensagem';

const template = (conteudo: Record<string, unknown>, codigoExterno = 'octaclin_consulta') => ({
  id: '00000000-0000-4000-8000-0000000000t1',
  canal: 'whatsapp' as const,
  codigoExterno,
  conteudo
});

describe('revisão do template e chave do substituto (R4-691-25/26)', () => {
  it('idioma, parâmetros e código externo mudam a revisão do template', () => {
    const base = revisaoTemplateMensagem(template({ idioma: 'pt_BR', parametros: ['nomePaciente', 'dataConsulta'] }));
    expect(revisaoTemplateMensagem(template({ idioma: 'en_US', parametros: ['nomePaciente', 'dataConsulta'] }))).not.toBe(base);
    expect(revisaoTemplateMensagem(template({ idioma: 'pt_BR', parametros: ['dataConsulta', 'nomePaciente'] }))).not.toBe(base);
    expect(revisaoTemplateMensagem(template({ idioma: 'pt_BR', parametros: ['nomePaciente', 'dataConsulta'] }, 'outro'))).not.toBe(base);
  });

  it('a ordem das chaves do JSON não muda a revisão', () => {
    expect(revisaoTemplateMensagem(template({ idioma: 'pt_BR', html: '<p>x</p>' })))
      .toBe(revisaoTemplateMensagem(template({ html: '<p>x</p>', idioma: 'pt_BR' })));
  });

  it('a chave do substituto depende só do id da mensagem substituída, sem dado derivado da consulta', () => {
    const id = '00000000-0000-4000-8000-0000000000m1';
    expect(chaveMensagemSubstituta(id)).toBe(`mensagem-substituta:${id}`);
    expect(chaveMensagemSubstituta(id)).not.toMatch(/[0-9a-f]{64}/);
  });
});
