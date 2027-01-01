import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Matches, Max, Min, ValidateIf } from 'class-validator';
import { MONTH_PATTERN } from '@api/common/datetime/date';

const AMOUNT = /^[1-9][0-9]{0,11}$/;
const MAX_DEPENDANTS = 20;

export class SaveTaxInsuranceDto {
  @ApiProperty({
    example: '2027-04',
    pattern: MONTH_PATTERN.source,
    description: 'The first pay period it applies to; a past one is allowed.',
  })
  @Matches(MONTH_PATTERN)
  readonly fromMonth!: string;

  @ApiProperty({ minimum: 0, maximum: MAX_DEPENDANTS })
  @IsInt()
  @Min(0)
  @Max(MAX_DEPENDANTS)
  readonly dependants!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    pattern: AMOUNT.source,
    example: '20000000',
    description: 'VND per month; null takes it from the contract.',
  })
  @ValidateIf((_object, value) => value !== null)
  @Matches(AMOUNT)
  readonly insuranceSalary!: string | null;
}

/** Of a profile change request, with what the first period has now. */
export class ProposedTaxInsuranceDto extends SaveTaxInsuranceDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Null when the request is no longer pending.',
  })
  readonly currentDependants!: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null: taken from the contract, or the request is no longer pending.',
  })
  readonly currentInsuranceSalary!: string | null;
}

export class TaxInsuranceEntryDto {
  @ApiProperty({ example: '2027-04' })
  readonly fromMonth!: string;

  @ApiProperty()
  readonly dependants!: number;

  @ApiProperty({ type: String, nullable: true, description: 'Null: taken from the contract.' })
  readonly insuranceSalary!: string | null;
}

export class EmployeeTaxInsuranceDto {
  @ApiProperty({ description: 'Of the current pay period.' })
  readonly dependants!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The one that counts: entered by HR, or of the contract; null without either.',
  })
  readonly insuranceSalary!: string | null;

  @ApiProperty({ type: String, nullable: true })
  readonly enteredInsuranceSalary!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Contract salary and the allowances marked for insurance, today.',
  })
  readonly contractInsuranceSalary!: string | null;

  @ApiProperty({ type: [TaxInsuranceEntryDto], description: 'Newest first.' })
  readonly entries!: TaxInsuranceEntryDto[];

  @ApiProperty({
    example: '2027-03',
    description: 'The pay period the employee started in: no entry may be earlier.',
  })
  readonly firstMonth!: string;

  @ApiProperty({ description: 'False for your own and for a role above yours.' })
  readonly canEdit!: boolean;
}
