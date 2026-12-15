import { CriptografiaDadosSensiveis } from './criptografia-dados-sensiveis';

describe('CriptografiaDadosSensiveis - indice cego', () => {
  const ambienteOriginal = process.env;

  beforeEach(() => {
    process.env = {
      ...ambienteOriginal,
      CRIPTOGRAFIA_CHAVE_AES_256: 'chave-fase-199-com-material-suficiente'
    };
  });

  afterAll(() => {
    process.env = ambienteOriginal;
  });

  it('normaliza acentos e gera hashes compativeis para prefixos pesquisaveis', () => {
    const criptografia = new CriptografiaDadosSensiveis();
    const indice = criptografia.gerarHashesBuscaPii('tenant-1', ['Ana Júlia', 'ana.julia@example.com']);
    const consulta = criptografia.gerarHashesConsultaPii('tenant-1', 'jul');

    expect(consulta).toHaveLength(1);
    expect(indice).toEqual(expect.arrayContaining(consulta));
    expect(JSON.stringify(indice)).not.toContain('ana');
    expect(JSON.stringify(indice)).not.toContain('julia');
  });

  it('isola o mesmo termo entre tenants', () => {
    const criptografia = new CriptografiaDadosSensiveis();

    expect(criptografia.gerarHashesConsultaPii('tenant-1', 'maria')).not.toEqual(
      criptografia.gerarHashesConsultaPii('tenant-2', 'maria')
    );
  });

  it('ignora termos menores que tres caracteres', () => {
    const criptografia = new CriptografiaDadosSensiveis();

    expect(criptografia.gerarHashesConsultaPii('tenant-1', 'de')).toEqual([]);
  });

  it('gera indice exato de perfil com separacao por tenant e campo', () => {
    const criptografia = new CriptografiaDadosSensiveis();
    const hash = criptografia.gerarHashPerfilExato('tenant-1', 'categoria', '  Pré  Consulta ');

    expect(hash).toBe(criptografia.gerarHashPerfilExato('tenant-1', 'categoria', 'pre consulta'));
    expect(hash).not.toBe(criptografia.gerarHashPerfilExato('tenant-2', 'categoria', 'pre consulta'));
    expect(hash).not.toBe(criptografia.gerarHashPerfilExato('tenant-1', 'tag', 'pre consulta'));
    expect(hash).not.toBe(criptografia.gerarHashPerfilExato('tenant-1', 'categoria', 'pre'));
    expect(hash).not.toContain('pre');
    expect(() => criptografia.gerarHashPerfilExato('tenant-1', 'categoria', '  ')).toThrow();
  });

  it('R4-691-39/48: chave cega do aviso de consulta separa tenant, consulta, tipo e versão sem expor a versão', () => {
    const criptografia = new CriptografiaDadosSensiveis();
    const marca = { consultaId: 'consulta-sintetica-1', tipo: 'agendamento' as const, versao: 'a'.repeat(64) };
    const chave = criptografia.gerarChaveAvisoConsulta('tenant-1', marca);

    expect(chave).toBe(criptografia.gerarChaveAvisoConsulta('tenant-1', { ...marca }));
    expect(chave).not.toBe(criptografia.gerarChaveAvisoConsulta('tenant-2', marca));
    expect(chave).not.toBe(criptografia.gerarChaveAvisoConsulta('tenant-1', { ...marca, consultaId: 'consulta-sintetica-2' }));
    expect(chave).not.toBe(criptografia.gerarChaveAvisoConsulta('tenant-1', { ...marca, tipo: 'cancelamento' }));
    expect(chave).not.toBe(criptografia.gerarChaveAvisoConsulta('tenant-1', { ...marca, versao: 'b'.repeat(64) }));
    expect(chave).not.toContain('aaaa');
    expect(chave.length).toBeLessThanOrEqual(64);
  });
});
