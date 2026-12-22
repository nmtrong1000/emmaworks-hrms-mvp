import type { PrismaService } from '@api/common/database/prisma.service';
import type { Approver } from './approver';
import type { CurrentUser } from './current-user';
import { ROLES, type Role } from './role';

export async function findAccountId(
  prisma: PrismaService,
  user: CurrentUser,
): Promise<string | null> {
  const account = await prisma.userAccount.findUnique({
    where: { cognitoSub: user.id },
    select: { id: true },
  });
  return account?.id ?? null;
}

export async function findOwnEmployeeId(
  prisma: PrismaService,
  user: CurrentUser,
): Promise<string | null> {
  const account = await prisma.userAccount.findUnique({
    where: { cognitoSub: user.id },
    select: { employeeId: true },
  });
  return account?.employeeId ?? null;
}

export async function listLeaders(prisma: PrismaService): Promise<Map<string, Role>> {
  const accounts = await prisma.userAccount.findMany({
    where: { role: { in: [ROLES.HR, ROLES.MANAGER] }, employeeId: { not: null } },
    select: { employeeId: true, role: true },
  });
  return new Map(
    accounts.flatMap(({ employeeId, role }) => (employeeId === null ? [] : [[employeeId, role]])),
  );
}

/** The role comes from the account, not the token: a changed role applies at once. */
export async function getApprover(prisma: PrismaService, user: CurrentUser): Promise<Approver> {
  const [account, leaders] = await Promise.all([
    prisma.userAccount.findUnique({
      where: { cognitoSub: user.id },
      select: { id: true, employeeId: true, role: true },
    }),
    listLeaders(prisma),
  ]);
  return {
    accountId: account?.id ?? null,
    employeeId: account?.employeeId ?? null,
    role: account?.role ?? null,
    leaders,
  };
}
