import { ApiProperty } from '@nestjs/swagger';
import { Role } from './role';

export class MeDto {
  @ApiProperty({ format: 'uuid', description: 'Cognito user id.' })
  readonly id!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role!: Role;
}
