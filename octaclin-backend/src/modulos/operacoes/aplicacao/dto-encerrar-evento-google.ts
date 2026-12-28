import { IsString, Matches } from 'class-validator';

export class EncerrarEventoGoogleDto {
  /** O bloqueio que a pessoa viu na lista. */
  @IsString()
  @Matches(/^\d{1,20}$/)
  versao: string;
}
