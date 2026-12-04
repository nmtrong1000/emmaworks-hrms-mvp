import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** A department of the company (BRD 4.1). */
export class DepartmentDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty()
  readonly name!: string;

  @ApiProperty({ description: 'Employees who belong to it, active or resigned.' })
  readonly employeeCount!: number;
}

/** The body that adds or renames a department. */
export class SaveDepartmentDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly name!: string;
}
