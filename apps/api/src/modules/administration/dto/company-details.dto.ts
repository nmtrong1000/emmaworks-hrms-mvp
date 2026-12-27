import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

const TAX_CODE = /^\d{10}(-\d{3})?$/;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SaveCompanyDetailsDto {
  @ApiProperty({ maxLength: 200, example: 'Công ty TNHH Emmaworks' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  readonly name!: string;

  @ApiProperty({ pattern: TAX_CODE.source, example: '0101234567' })
  @Transform(trim)
  @Matches(TAX_CODE)
  readonly taxCode!: string;

  @ApiProperty({ maxLength: 300, example: '12 Lý Thường Kiệt, Hà Nội' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  readonly address!: string;

  @ApiProperty({ maxLength: 200, example: 'Trần Văn Hùng' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  readonly legalRepresentative!: string;

  @ApiProperty({ maxLength: 200, example: 'Giám đốc' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  readonly legalRepresentativeTitle!: string;
}

/** Every field is null until Admin saves them for the first time. */
export class CompanyDetailsDto {
  @ApiProperty({ nullable: true, type: String })
  readonly name!: string | null;

  @ApiProperty({ nullable: true, type: String })
  readonly taxCode!: string | null;

  @ApiProperty({ nullable: true, type: String })
  readonly address!: string | null;

  @ApiProperty({ nullable: true, type: String })
  readonly legalRepresentative!: string | null;

  @ApiProperty({ nullable: true, type: String })
  readonly legalRepresentativeTitle!: string | null;
}
