import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import type { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import type { RegistroAnaliseFactualOrm } from '../infraestrutura/registro-analise-factual.orm';
import { lerRegistroAnaliseFactual, type RegistroAnaliseFactual } from './construtor-analise-factual';

/** O que a linha precisa ter para o envelope ser conferido contra ela. */
export type LinhaRegistroAnalise = Omit<RegistroAnaliseFactualOrm, 'criadoEm'>;

export function campos(v: unknown, permitidos: string[]): Record<string,unknown> {
 if(!v || typeof v !== 'object' || Array.isArray(v) || ![Object.prototype,null].includes(Object.getPrototypeOf(v)) ||
  Reflect.ownKeys(v).some(k => typeof k !== 'string' || !permitidos.includes(k)) ||
  Object.values(Object.getOwnPropertyDescriptors(v)).some(d => !d.enumerable || !Object.hasOwn(d,'value')))
  throw new BadRequestException('Comando inválido.');
 return v as Record<string,unknown>;
}

export function vinculoRegistroAnalise(r: Omit<LinhaRegistroAnalise, 'conteudoCriptografado'>) {
 return {id:r.id,tenantId:r.tenantId,pacienteId:r.pacienteId,profissionalId:r.profissionalId,usuarioId:r.usuarioId,chaveIdempotencia:r.chaveIdempotencia};
}

/** Abre só o envelope que pertence à linha: tipo, versão, confirmação e identidade conferem, ou falha fechada. */
export function abrirEnvelopeRegistroAnalise(crypto: CriptografiaDadosSensiveis, r: LinhaRegistroAnalise): {conteudo:string;confirmacaoOrigem?:string} {
 try {
  const e=campos(JSON.parse(crypto.descriptografar(r.conteudoCriptografado)),['schemaVersao','tipo','vinculo','conteudo','confirmacaoOrigem']);
  const vinculo=campos(e.vinculo,['id','tenantId','pacienteId','profissionalId','usuarioId','chaveIdempotencia']);
  if((e.schemaVersao!==1&&e.schemaVersao!==2)||e.tipo!==`food06-registro-protegido-v${e.schemaVersao}`||typeof e.conteudo!=='string'||
   (e.schemaVersao===1?Object.hasOwn(e,'confirmacaoOrigem'):typeof e.confirmacaoOrigem!=='string'||!e.confirmacaoOrigem||e.confirmacaoOrigem.length>4096)||
   Object.keys(vinculo).length!==6||Object.entries(vinculoRegistroAnalise(r)).some(([k,v])=>vinculo[k]!==v))throw new Error();
  return {conteudo:e.conteudo,...(e.schemaVersao===2?{confirmacaoOrigem:e.confirmacaoOrigem as string}:{})};
 }catch{throw new UnprocessableEntityException('Registro indisponível para conferência.');}
}

/** Leitura única do registro protegido, usada pela tela e pela exportação da ficha (R4-759-07). */
export function decifrarRegistroAnalise(crypto: CriptografiaDadosSensiveis, r: LinhaRegistroAnalise): RegistroAnaliseFactual {
 try{
  const registro=lerRegistroAnaliseFactual(abrirEnvelopeRegistroAnalise(crypto,r).conteudo);
  if(registro.versao.escopo.tenantId!==r.tenantId||registro.versao.escopo.pacienteId!==r.pacienteId)throw new Error();
  return registro;
 }catch{throw new UnprocessableEntityException('Registro indisponível para conferência.');}
}
