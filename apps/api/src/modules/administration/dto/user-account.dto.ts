import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, MaxLength } from 'class-validator';
import { ROLES, type Role, type StaffRole } from '@api/common/auth/role';
import { FilterValues, buildSearchQuery } from '@api/common/http/list-query';
import { AccountStatus, Language } from '@api/generated/prisma/enums';

const SORT_FIELDS = ['email', 'role', 'language', 'status'] as const;
export type AccountSortField = (typeof SORT_FIELDS)[number];

export class UserAccountDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'email' })
  readonly email!: string;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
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

export class ListUserAccountsQueryDto extends buildSearchQuery(SORT_FIELDS) {
  @FilterValues(ROLES, 'Role')
  readonly role?: Role[];

  @FilterValues(Language, 'Language')
  readonly language?: Language[];

  @FilterValues(AccountStatus, 'AccountStatus')
  readonly status?: AccountStatus[];
}

export class InviteAdminDto {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @MaxLength(254)
  readonly email!: string;

  @ApiProperty({ enum: Language, enumName: 'Language' })
  @IsIn(Object.values(Language))
  readonly language!: Language;
}

export class ChangeRoleDto {
  @ApiProperty({ enum: [ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE], enumName: 'StaffRole' })
  @IsIn([ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE])
  readonly role!: StaffRole;
}
