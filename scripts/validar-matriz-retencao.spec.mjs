import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  CAMINHO_MATRIZ,
  executarGate,
  extrairTabelasComPaciente,
  listarArquivosOrm,
  tabelasCitadasNaMatriz
} from './validar-matriz-retencao.mjs';

function arquivo(caminho, fonte) {
  return { caminho, fonte };
}

test('identifica a tabela da entidade que declara a coluna paciente_id', () => {
  const tabelas = extrairTabelasComPaciente([
    arquivo(
      'octaclin-backend/src/modulos/exemplo/infraestrutura/exemplo.orm.ts',
      "@Entity('registros_exemplo')\nexport class RegistroExemploOrm {\n  @Column({ name: 'paciente_id', type: 'uuid' })\n  pacienteId: string;\n}"
    )
  ]);
  assert.deepEqual(tabelas.map((item) => item.tabela), ['registros_exemplo']);
});

test('aceita a coluna escrita sem espacos e com aspas duplas', () => {
  const tabelas = extrairTabelasComPaciente([
    arquivo('a.orm.ts', '@Entity("compacta")\nexport class A { @Column({name:"paciente_id",type:"uuid"}) pacienteId:string; }')
  ]);
  assert.deepEqual(tabelas.map((item) => item.tabela), ['compacta']);
});

test('separa varias entidades no mesmo arquivo e ignora as que nao tem paciente_id', () => {
  const tabelas = extrairTabelasComPaciente([
    arquivo(
      'b.orm.ts',
      "@Entity('conversas')\nexport class C { @Column({ name: 'paciente_id' }) pacienteId: string; }\n" +
        "@Entity('mensagens')\nexport class M { @Column({ name: 'conversa_id' }) conversaId: string; }"
    )
  ]);
  assert.deepEqual(tabelas.map((item) => item.tabela), ['conversas']);
});

test('reprova tabela com paciente_id ausente da matriz e aceita a citada', () => {
  const arquivos = [
    arquivo('x.orm.ts', "@Entity('citada')\nclass X { @Column({ name: 'paciente_id' }) p: string; }"),
    arquivo('y.orm.ts', "@Entity('esquecida')\nclass Y { @Column({ name: 'paciente_id' }) p: string; }")
  ];
  const { violacoes } = executarGate(arquivos, '| `citada` | mantém | Pergunta |');
  assert.equal(violacoes.length, 1);
  assert.match(violacoes[0], /esquecida/);
  assert.match(violacoes[0], /y\.orm\.ts/);
});

test('so conta nome de tabela entre crases, nao palavra solta no texto', () => {
  const citadas = tabelasCitadasNaMatriz('A tabela esquecida aparece solta; `citada` entre crases.');
  assert.ok(citadas.has('citada'));
  assert.ok(!citadas.has('esquecida'));
});

test('o repositorio real nao tem tabela com paciente_id fora da matriz', () => {
  const arquivos = listarArquivosOrm();
  const { total, violacoes } = executarGate(arquivos, readFileSync(CAMINHO_MATRIZ, 'utf8'));
  assert.ok(total >= 50, `esperava ao menos 50 tabelas com paciente_id, achou ${total}`);
  assert.deepEqual(violacoes, []);
});
