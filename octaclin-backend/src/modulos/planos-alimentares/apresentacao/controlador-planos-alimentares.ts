import { PreviaMicronutrientesDto, ConfirmarPreviaMicronutrientesDto } from '../aplicacao/dtos-previa-micronutrientes';
import { ContribuicoesMicronutrientesDto } from '../aplicacao/dtos-contribuicoes-micronutrientes';
import { CalculoCombinadoDto } from '../aplicacao/dtos-calculo-combinado';
import { AnaliseMicronutrientesDto } from '../aplicacao/dtos-analise-micronutrientes';
import { AlterarAtivacaoPlanoDto } from '../aplicacao/dtos-ativacao';
import { AplicarCenarioRascunhoDto, CenariosRascunhoDto } from '../aplicacao/dtos-cenarios-rascunho';
import { Body, Controller, Delete, Get, Header, Param, ParseIntPipe, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { Papeis, Permissoes, UsuarioAtual } from '../../auth/apresentacao/decorators';
import { GuardaJwt } from '../../auth/apresentacao/guarda-jwt';
import { GuardaPapeis } from '../../auth/apresentacao/guarda-papeis';
import { GuardaPermissoes } from '../../auth/apresentacao/guarda-permissoes';
import { GuardaChavesProibidasCorpo } from '../../../infraestrutura/http/guarda-chaves-proibidas-corpo';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import {
  AtualizarRascunhoPlanoAlimentarDto,
  BuscarAlimentosDto,
  CriarModeloPlanoAlimentarDto,
  CriarReceitaNutricionalDto,
  CriarPlanoAlimentarDto,
  EditarModeloPlanoAlimentarDto,
  AtualizarReceitaNutricionalDto,
  ListarEscolhasPlanoAlimentarDto,
  ListarAcompanhamentoVersaoPlanoDto,
  ListarModelosPlanoAlimentarDto,
  ListarVersoesModeloPlanoAlimentarDto,
  ListarPlanosAlimentaresDto,
  ListarReceitasNutricionaisDto,
  ConsultarReceitasNutricionaisDto,
  PreverPorcionamentoReceitaDto,
  RestaurarVersaoModeloPlanoAlimentarDto
} from '../aplicacao/dtos';
import { ServicoModelosPlanoAlimentar } from '../aplicacao/servico-modelos-plano-alimentar';
import { ServicoPlanosAlimentares } from '../aplicacao/servico-planos-alimentares';
import { ServicoReceitasNutricionais } from '../aplicacao/servico-receitas-nutricionais';
import { ServicoPorcionamentoReceita } from '../aplicacao/servico-porcionamento-receita';
import { ServicoCompartilhamentoReceitas } from '../aplicacao/servico-compartilhamento-receitas';
import { PrecondicaoEdicaoPlanoDto, PublicacaoPlanoDto, SalvarEdicaoPlanoDto } from '../aplicacao/dtos-edicao-plano';
import { CompartilharReceitasNutricionaisDto } from '../aplicacao/dtos-compartilhamento-receita';

@Controller('pacientes/:pacienteId/planos-alimentares')
@UseGuards(GuardaJwt, GuardaPapeis, GuardaPermissoes)
@Papeis('SuperAdmin', 'Professional')
export class ControladorPlanosAlimentares {
  constructor(private readonly servico: ServicoPlanosAlimentares) {}

  @Get()
  @Permissoes('planos_alimentares.ler')
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Query() consulta: ListarPlanosAlimentaresDto
  ) {
    return this.servico.listar(usuario.tenantId, pacienteId, usuario, consulta);
  }

  @Post()
  @Permissoes('planos_alimentares.gerenciar')
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Body() dados: CriarPlanoAlimentarDto
  ) {
    return this.servico.criar(usuario.tenantId, pacienteId, usuario, dados);
  }

  @Put(':planoId/ativacao')
  @Permissoes('planos_alimentares.gerenciar')
  @Header('Cache-Control', 'private, no-store')
  alterarAtivacao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: AlterarAtivacaoPlanoDto
  ) {
    return this.servico.alterarAtivacao(usuario.tenantId,pacienteId,planoId,usuario,dados);
  }

  @Put(':planoId/refeicoes/:identidadeId/ativacao')
  @Permissoes('planos_alimentares.gerenciar')
  @Header('Cache-Control', 'private, no-store')
  alterarAtivacaoRefeicao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Param('identidadeId', ParseUUIDPipe) identidadeId: string,
    @Body() dados: AlterarAtivacaoPlanoDto
  ) {
    return this.servico.alterarAtivacao(usuario.tenantId,pacienteId,planoId,usuario,dados,identidadeId);
  }

  @Post(':planoId/rascunho/previa-micronutrientes')
  @Papeis('Professional')
  @Permissoes('planos_alimentares.gerenciar')
  @Header('Cache-Control', 'private, no-store')
  preverMicronutrientes(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: PreviaMicronutrientesDto
  ) {
    return this.servico.preverMicronutrientes(usuario.tenantId, pacienteId, planoId, usuario, dados);
  }

  @Post(':planoId/rascunho/cenarios')
  @UseGuards(GuardaChavesProibidasCorpo)
  @Papeis('Professional')
  @Permissoes('planos_alimentares.gerenciar')
  @Header('Cache-Control', 'private, no-store')
  compararCenariosRascunho(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: CenariosRascunhoDto
  ) {
    return this.servico.compararCenariosRascunho(usuario.tenantId, pacienteId, planoId, usuario, dados);
  }

  @Post(':planoId/rascunho/cenarios/aplicar')
  @UseGuards(GuardaChavesProibidasCorpo)
  @Papeis('Professional')
  @Permissoes('planos_alimentares.gerenciar')
  @Header('Cache-Control', 'private, no-store')
  aplicarCenarioRascunho(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: AplicarCenarioRascunhoDto
  ) {
    return this.servico.aplicarCenarioRascunho(usuario.tenantId, pacienteId, planoId, usuario, dados);
  }

  @Post(':planoId/rascunho/previa-micronutrientes/confirmar')
  @Papeis('Professional')
  @Permissoes('planos_alimentares.gerenciar')
  @Header('Cache-Control', 'private, no-store')
  confirmarPreviaMicronutrientes(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: ConfirmarPreviaMicronutrientesDto
  ) {
    return this.servico.confirmarPreviaMicronutrientes(usuario.tenantId, pacienteId, planoId, usuario, dados);
  }

  @Post('analise-micronutrientes/contribuicoes')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  detalharMicronutrientes(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Body() dados: ContribuicoesMicronutrientesDto
  ) {
    return this.servico.detalharMicronutrientes(usuario.tenantId, pacienteId, usuario, dados);
  }

  @Post('analise-micronutrientes')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  analisarMicronutrientes(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Body() dados: AnaliseMicronutrientesDto
  ) {
    return this.servico.analisarMicronutrientes(usuario.tenantId, pacienteId, usuario, dados);
  }

  @Post('calculo-combinado')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  calcularCombinado(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Body() dados: CalculoCombinadoDto
  ) {
    return this.servico.calcularCombinado(usuario.tenantId, pacienteId, usuario, dados);
  }

  @Get(':planoId/selecao-calculo')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  obterSelecaoCalculo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string
  ) {
    return this.servico.obterSelecaoCalculo(usuario.tenantId, pacienteId, planoId, usuario);
  }

  @Get(':planoId')
  @Permissoes('planos_alimentares.ler')
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string
  ) {
    return this.servico.obter(usuario.tenantId, pacienteId, planoId, usuario);
  }

  @Get(':planoId/escolhas-paciente')
  @Permissoes('planos_alimentares.ler')
  listarEscolhasPaciente(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Query() consulta: ListarEscolhasPlanoAlimentarDto
  ) {
    return this.servico.listarEscolhasPaciente(usuario.tenantId, pacienteId, planoId, usuario, consulta);
  }

  @Get(':planoId/versoes/:numero')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  obterVersao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Param('numero', ParseIntPipe) numero: number
  ) {
    return this.servico.obterVersao(usuario.tenantId, pacienteId, planoId, numero, usuario);
  }

  @Get(':planoId/versoes/:numero/apresentacao-paciente')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  obterApresentacaoPaciente(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Param('numero', ParseIntPipe) numero: number
  ) {
    return this.servico.obterApresentacaoPaciente(usuario.tenantId, pacienteId, planoId, numero, usuario);
  }

  @Get(':planoId/versoes/:numero/acompanhamento')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  obterAcompanhamentoVersao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Param('numero', ParseIntPipe) numero: number,
    @Query() consulta: ListarAcompanhamentoVersaoPlanoDto
  ) {
    return this.servico.obterAcompanhamentoVersao(
      usuario.tenantId,
      pacienteId,
      planoId,
      numero,
      usuario,
      consulta
    );
  }

  @Get(':planoId/rascunho')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  obterRascunho(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string
  ) {
    return this.servico.obterRascunho(usuario.tenantId, pacienteId, planoId, usuario);
  }

  @Put(':planoId/rascunho')
  @Permissoes('planos_alimentares.gerenciar')
  @Header('Cache-Control', 'private, no-store')
  atualizarRascunho(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: AtualizarRascunhoPlanoAlimentarDto
  ) {
    return this.servico.atualizarRascunho(usuario.tenantId, pacienteId, planoId, usuario, dados);
  }

  @Put(':planoId/rascunho/edicao')
  @Permissoes('planos_alimentares.gerenciar')
  @Header('Cache-Control', 'private, no-store')
  salvarEdicao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: SalvarEdicaoPlanoDto
  ) {
    return this.servico.salvarEdicaoRascunho(usuario.tenantId, pacienteId, planoId, usuario, dados);
  }

  @Post(':planoId/revisao')
  @Permissoes('planos_alimentares.gerenciar')
  revisar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: PrecondicaoEdicaoPlanoDto = {}
  ) {
    return Object.keys(dados).length
      ? this.servico.revisar(usuario.tenantId, pacienteId, planoId, usuario, dados)
      : this.servico.revisar(usuario.tenantId, pacienteId, planoId, usuario);
  }

  @Post(':planoId/publicacao')
  @UseGuards(GuardaChavesProibidasCorpo)
  @Permissoes('planos_alimentares.gerenciar')
  publicar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string,
    @Body() dados: PublicacaoPlanoDto = {}
  ) {
    return Object.keys(dados).length
      ? this.servico.publicar(usuario.tenantId, pacienteId, planoId, usuario, dados)
      : this.servico.publicar(usuario.tenantId, pacienteId, planoId, usuario);
  }

  @Post(':planoId/nova-versao')
  @Permissoes('planos_alimentares.gerenciar')
  criarNovaVersao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string
  ) {
    return this.servico.criarNovaVersao(usuario.tenantId, pacienteId, planoId, usuario);
  }

  @Post(':planoId/arquivamento')
  @Permissoes('planos_alimentares.gerenciar')
  arquivar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('pacienteId', ParseUUIDPipe) pacienteId: string,
    @Param('planoId', ParseUUIDPipe) planoId: string
  ) {
    return this.servico.arquivar(usuario.tenantId, pacienteId, planoId, usuario);
  }
}

@Controller('planos-alimentares')
@UseGuards(GuardaJwt, GuardaPapeis, GuardaPermissoes)
@Papeis('SuperAdmin', 'Professional')
export class ControladorCatalogoAlimentos {
  constructor(private readonly servico: ServicoPlanosAlimentares) {}

  @Get('alimentos')
  @Permissoes('planos_alimentares.ler')
  buscar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: BuscarAlimentosDto
  ) {
    return this.servico.buscarAlimentos(usuario.tenantId, usuario, consulta);
  }
}

@Controller('planos-alimentares/modelos')
@UseGuards(GuardaJwt, GuardaPapeis, GuardaPermissoes)
@Papeis('SuperAdmin', 'Professional')
export class ControladorModelosPlanoAlimentar {
  constructor(private readonly servico: ServicoModelosPlanoAlimentar) {}

  @Get()
  @Permissoes('planos_alimentares.ler')
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarModelosPlanoAlimentarDto
  ) {
    return this.servico.listar(usuario.tenantId, usuario, consulta);
  }

  @Post()
  @Permissoes('planos_alimentares.gerenciar')
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dados: CriarModeloPlanoAlimentarDto
  ) {
    return this.servico.criar(usuario.tenantId, usuario, dados);
  }

  @Put(':modeloId')
  @Permissoes('planos_alimentares.gerenciar')
  editar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('modeloId', ParseUUIDPipe) modeloId: string,
    @Body() dados: EditarModeloPlanoAlimentarDto
  ) {
    return this.servico.editar(usuario.tenantId, modeloId, usuario, dados);
  }

  @Get(':modeloId/versoes')
  @Permissoes('planos_alimentares.ler')
  listarVersoes(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('modeloId', ParseUUIDPipe) modeloId: string,
    @Query() consulta: ListarVersoesModeloPlanoAlimentarDto
  ) {
    return this.servico.listarVersoes(usuario.tenantId, modeloId, usuario, consulta);
  }

  @Get(':modeloId/versoes/:numero')
  @Permissoes('planos_alimentares.ler')
  obterVersao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('modeloId', ParseUUIDPipe) modeloId: string,
    @Param('numero', ParseIntPipe) numero: number
  ) {
    return this.servico.obterVersao(usuario.tenantId, modeloId, numero, usuario);
  }

  @Post(':modeloId/versoes/:numero/restaurar')
  @Permissoes('planos_alimentares.gerenciar')
  restaurarVersao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('modeloId', ParseUUIDPipe) modeloId: string,
    @Param('numero', ParseIntPipe) numero: number,
    @Body() dados: RestaurarVersaoModeloPlanoAlimentarDto
  ) {
    return this.servico.restaurarVersao(usuario.tenantId, modeloId, numero, usuario, dados.versaoEsperada);
  }

  @Get(':modeloId')
  @Permissoes('planos_alimentares.ler')
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('modeloId', ParseUUIDPipe) modeloId: string
  ) {
    return this.servico.obter(usuario.tenantId, modeloId, usuario);
  }

  @Delete(':modeloId')
  @Permissoes('planos_alimentares.gerenciar')
  arquivar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('modeloId', ParseUUIDPipe) modeloId: string
  ) {
    return this.servico.arquivar(usuario.tenantId, modeloId, usuario);
  }
}

@Controller('planos-alimentares/receitas')
@UseGuards(GuardaJwt, GuardaPapeis, GuardaPermissoes)
@Papeis('SuperAdmin', 'Professional')
export class ControladorReceitasNutricionais {
  constructor(
    private readonly servico: ServicoReceitasNutricionais,
    private readonly compartilhamentos: ServicoCompartilhamentoReceitas,
    private readonly porcionamento: ServicoPorcionamentoReceita
  ) {}

  @Post('consulta')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  consultar(@UsuarioAtual() usuario: UsuarioAutenticado, @Body() dados: ConsultarReceitasNutricionaisDto) {
    return this.servico.consultar(usuario.tenantId, usuario, dados);
  }

  @Post(':receitaId/previa-porcionamento')
  @Permissoes('planos_alimentares.ler')
  @Header('Cache-Control', 'private, no-store')
  preverPorcionamento(@UsuarioAtual() usuario: UsuarioAutenticado, @Param('receitaId', ParseUUIDPipe) receitaId: string,
    @Body() dados: PreverPorcionamentoReceitaDto) {
    return this.porcionamento.prever(usuario.tenantId, receitaId, usuario, dados);
  }

  @Post('compartilhamentos')
  @Permissoes('planos_alimentares.gerenciar')
  compartilhar(@UsuarioAtual() usuario: UsuarioAutenticado, @Body() dados: CompartilharReceitasNutricionaisDto) {
    return this.compartilhamentos.compartilhar(usuario.tenantId, usuario, dados);
  }

  @Get('compartilhamentos/pacientes/:pacienteId/preferencias')
  @Permissoes('planos_alimentares.ler')
  obterPreferenciasPaciente(@UsuarioAtual() usuario: UsuarioAutenticado, @Param('pacienteId', ParseUUIDPipe) pacienteId: string) {
    return this.compartilhamentos.obterConsentimentoParaEnvio(usuario.tenantId, usuario, pacienteId);
  }

  @Get('compartilhamentos/pacientes/:pacienteId')
  @Permissoes('planos_alimentares.ler')
  listarEnviosPaciente(@UsuarioAtual() usuario: UsuarioAutenticado, @Param('pacienteId', ParseUUIDPipe) pacienteId: string) {
    return this.compartilhamentos.listarEnviosProfissional(usuario.tenantId, usuario, pacienteId);
  }

  @Delete('compartilhamentos/:compartilhamentoId')
  @Permissoes('planos_alimentares.gerenciar')
  retirarCompartilhamento(@UsuarioAtual() usuario: UsuarioAutenticado, @Param('compartilhamentoId', ParseUUIDPipe) compartilhamentoId: string) {
    return this.compartilhamentos.retirar(usuario.tenantId, usuario, compartilhamentoId);
  }

  @Get()
  @Permissoes('planos_alimentares.ler')
  listar(@UsuarioAtual() usuario: UsuarioAutenticado, @Query() consulta: ListarReceitasNutricionaisDto) {
    return this.servico.listar(usuario.tenantId, usuario, consulta);
  }

  @Post()
  @Permissoes('planos_alimentares.gerenciar')
  criar(@UsuarioAtual() usuario: UsuarioAutenticado, @Body() dados: CriarReceitaNutricionalDto) {
    return this.servico.criar(usuario.tenantId, usuario, dados);
  }

  @Get(':receitaId')
  @Permissoes('planos_alimentares.ler')
  obter(@UsuarioAtual() usuario: UsuarioAutenticado, @Param('receitaId', ParseUUIDPipe) receitaId: string) {
    return this.servico.obter(usuario.tenantId, receitaId, usuario);
  }

  @Put(':receitaId')
  @Permissoes('planos_alimentares.gerenciar')
  atualizar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('receitaId', ParseUUIDPipe) receitaId: string,
    @Body() dados: AtualizarReceitaNutricionalDto
  ) {
    return this.servico.atualizar(usuario.tenantId, receitaId, usuario, dados);
  }

  @Delete(':receitaId')
  @Permissoes('planos_alimentares.gerenciar')
  arquivar(@UsuarioAtual() usuario: UsuarioAutenticado, @Param('receitaId', ParseUUIDPipe) receitaId: string) {
    return this.servico.arquivar(usuario.tenantId, receitaId, usuario);
  }
}
