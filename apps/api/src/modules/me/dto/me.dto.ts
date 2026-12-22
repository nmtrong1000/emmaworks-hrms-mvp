import { ApiProperty } from '@nestjs/swagger';
import { ROLES, type Role } from '@api/common/auth/role';

export class MeDto {
  @ApiProperty({ format: 'uuid', description: 'Cognito user id.' })
  readonly id!: string;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  readonly role!: Role;
}
