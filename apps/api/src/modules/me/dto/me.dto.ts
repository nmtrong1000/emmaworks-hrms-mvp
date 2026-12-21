import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@api/common/auth/role';

export class MeDto {
  @ApiProperty({ format: 'uuid', description: 'Cognito user id.' })
  readonly id!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role!: Role;
}
