import { ApiProperty } from '@nestjs/swagger';

export const HealthStatus = { UP: 'UP', DOWN: 'DOWN' } as const;
export type HealthStatus = (typeof HealthStatus)[keyof typeof HealthStatus];

export class DatabaseHealthDto {
  @ApiProperty({ enum: HealthStatus, enumName: 'HealthStatus' })
  readonly status!: HealthStatus;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Current time read from the database; null when the database is down.',
  })
  readonly serverTime!: string | null;
}

export class HealthDto {
  @ApiProperty({ enum: HealthStatus, enumName: 'HealthStatus' })
  readonly status!: HealthStatus;

  @ApiProperty({ type: DatabaseHealthDto })
  readonly database!: DatabaseHealthDto;
}
