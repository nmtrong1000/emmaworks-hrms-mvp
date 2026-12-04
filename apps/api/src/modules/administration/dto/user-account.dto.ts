import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, MaxLength } from 'class-validator';
import { Role, STAFF_ROLES, type StaffRole } from '@api/common/auth/role';
import { ListQueryDto } from '@api/common/http/paged';
import { AccountStatus, Language } from '@api/generated/prisma/enums';

export class UserAccountDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'email' })
  readonly email!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role!: Role;

  @ApiProperty({ enum: AccountStatus, enumName: 'AccountStatus' })
  readonly status!: AccountStatus;

  @ApiProperty({ enum: Language, enumName: 'Language', description: 'Language of the emails.' })
  readonly language!: Language;

  @ApiProperty({ format: 'uuid', nullable: true, type: String, description: 'Null for Admin.' })
  readonly employeeId!: string | null;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt!: string;
}

export class ListUserAccountsQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: Role, enumName: 'Role' })
  @IsOptional()
  @IsIn(Object.values(Role))
  readonly role?: Role;

  @ApiPropertyOptional({ enum: AccountStatus, enumName: 'AccountStatus' })
  @IsOptional()
  @IsIn(Object.values(AccountStatus))
  readonly status?: AccountStatus;
}

/** Invites an Admin, who has no employee profile (BRD 3). */
export class InviteAdminDto {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @MaxLength(254)
  readonly email!: string;

  @ApiProperty({ enum: Language, enumName: 'Language' })
  @IsIn(Object.values(Language))
  readonly language!: Language;
}

/** A role change goes only between HR and Employee. */
export class ChangeRoleDto {
  @ApiProperty({ enum: STAFF_ROLES, enumName: 'StaffRole' })
  @IsIn(STAFF_ROLES)
  readonly role!: StaffRole;
}
