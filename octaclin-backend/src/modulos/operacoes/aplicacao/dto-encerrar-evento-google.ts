import { IsUUID } from 'class-validator';

export class EncerrarEventoGoogleDto {
  /** O bloqueio que a pessoa viu na lista. */
  @IsUUID()
  versao: string;
}
