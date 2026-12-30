import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const diretorioBackend = fileURLToPath(new URL('..', import.meta.url));
const ambiente = {
  ...process.env,
  RLS_TESTCONTAINERS: 'true',
  FOOD04_RLS_TESTCONTAINERS: 'true',
  FOOD06_REGISTRO_TESTCONTAINERS: 'true',
  FOOD06_CATALOGO_TESTCONTAINERS: 'true',
  FOOD06_RESTRICOES_TESTCONTAINERS: 'true'
};

for (const nome of [
  'DATABASE_URL',
  'BANCO_HOST',
  'BANCO_PORTA',
  'BANCO_USUARIO',
  'BANCO_SENHA',
  'BANCO_NOME',
  'BANCO_SSL',
  'BANCO_EXECUTAR_MIGRACOES',
  'RLS_PROVA_BANCO_HOST',
  'RLS_PROVA_BANCO_PORTA',
  'RLS_PROVA_BANCO_USUARIO',
  'RLS_PROVA_BANCO_SENHA',
  'RLS_PROVA_BANCO_NOME'
]) {
  delete ambiente[nome];
}

const argumentosJest = [
  'exec',
  'jest',
  '--runInBand',
  'src/infraestrutura/banco-dados/rls-isolamento-tenant.integracao.spec.ts',
  'src/modulos/gamificacao/aplicacao/piloto-gamificacao.integracao.spec.ts',
  'src/modulos/automacoes/aplicacao/servico-lembretes-agenda.integracao.spec.ts',
  'src/modulos/comunicacoes/aplicacao/servico-comunicacoes.postgres.integracao.spec.ts',
  'src/modulos/pacientes/aplicacao/ficha-em-worker.postgres.integracao.spec.ts',
  'src/modulos/questionarios/aplicacao/copia-pergunta.integracao.spec.ts',
  'src/modulos/questionarios/aplicacao/exportacao-respostas.integracao.spec.ts',
  'src/modulos/pacientes/aplicacao/exportacao-ficha/exportacao-ficha.integracao.spec.ts',
  'src/modulos/questionarios/aplicacao/controle-agendamentos.integracao.spec.ts',
  'src/modulos/pacientes/aplicacao/ultimo-registro-prontuario.postgres.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001088-ControleAgendamentosQuestionario.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001089-AvisoLogicoMensagensNotificacao.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001090-EstadoGoogleConsulta.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001078-GruposSubstituicoes.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001080-MetadadosReceitasNutricionais.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001081-RegistrosAnalisesFactuais.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001083-RestricoesAlimentares.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001084-ConcessoesPermissaoUsuario.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001085-DelegacoesCarteiraEVinculosRepresentacao.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001086-ContaUnicaPaciente.integracao.spec.ts',
  'src/infraestrutura/banco-dados/migracoes/1720000001094-BaseLegalGuardaProntuario.integracao.spec.ts',
  'src/infraestrutura/outbox/purga-outbox.integracao.spec.ts',
  'src/modulos/auth/aplicacao/servico-concessoes-permissao.integracao.spec.ts',
  'src/modulos/pacientes/aplicacao/portal-ciclo-vida.postgres.integracao.spec.ts',
  'src/modulos/mobile/aplicacao/anexos-ficha-eliminada.integracao.spec.ts',
  'src/modulos/pacientes/aplicacao/eliminar-dados-ficha.integracao.spec.ts',
  'src/modulos/agenda/aplicacao/limpeza-agenda.integracao.spec.ts',
  'src/modulos/agenda/aplicacao/remocoes-google.integracao.spec.ts',
  'src/modulos/planos-alimentares/aplicacao/consulta-teor-catalogo.integracao.spec.ts'
];
const windows = process.platform === 'win32';
const comandoPnpm = windows ? (process.env.ComSpec ?? 'cmd.exe') : 'pnpm';
const argumentos = windows
  ? ['/d', '/s', '/c', `pnpm ${argumentosJest.join(' ')}`]
  : argumentosJest;
const processo = spawn(
  comandoPnpm,
  argumentos,
  {
    cwd: diretorioBackend,
    env: ambiente,
    stdio: 'inherit',
    shell: false
  }
);

processo.once('error', (erro) => {
  console.error(`Falha ao iniciar a prova RLS com Testcontainers: ${erro.message}`);
  process.exitCode = 1;
});

processo.once('exit', (codigo, sinal) => {
  if (sinal) {
    console.error(`Prova RLS com Testcontainers interrompida pelo sinal ${sinal}.`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = codigo ?? 1;
});
