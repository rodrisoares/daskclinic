import { IsInt, Max, Min } from 'class-validator';
import { IsDay } from '../clinics/clinics.dto';

/** Até R$ 100.000,00: um zero a mais não passa sem ninguém ver. */
const MAX_CENTS = 10_000_000;

export class CreatePricesDto {
  @IsInt()
  @Min(1)
  @Max(MAX_CENTS)
  baseMonthlyCents: number;

  @IsInt()
  @Min(0)
  @Max(MAX_CENTS)
  seatMonthlyCents: number;

  @IsInt()
  @Min(0)
  @Max(99)
  semiannualDiscountPct: number;

  @IsInt()
  @Min(0)
  @Max(99)
  annualDiscountPct: number;

  @IsDay()
  newClinicsFrom: string;

  @IsDay()
  existingClinicsFrom: string;
}
