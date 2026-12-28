import { Injectable, NotFoundException } from '@nestjs/common';
import { VERSION_DETAILS, readContractTerms } from '@api/common/contracts/contract-terms';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, formatOptionalDay } from '@api/common/datetime/date';
import { ContractTemplateKind } from '@api/generated/prisma/enums';
import type { ContractPaper } from './contract.queries';
import type { AppendixValues, ContractValues } from './helpers/contract-fields';
import {
  type PaperCompany,
  type PaperData,
  buildAppendixValues,
  buildContractValues,
} from './helpers/contract-values';

export interface PaperToPrint {
  readonly kind: ContractTemplateKind;
  readonly isSigned: boolean;
  readonly number: string;
  readonly employeeName: string;
  readonly values: ContractValues | AppendixValues;
}

@Injectable()
export class ContractFileQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
  ) {}

  async getPaper({ contractId, appendixId }: ContractPaper): Promise<PaperToPrint> {
    const [contract, company] = await Promise.all([
      this.prisma.contract.findUnique({
        where: { id: contractId },
        include: {
          employee: { include: { department: { select: { name: true } } } },
          versions: { include: VERSION_DETAILS, orderBy: { effectiveFrom: 'asc' } },
        },
      }),
      this.getCompany(),
    ]);
    const index =
      contract?.versions.findIndex(({ id, sequence }) =>
        appendixId === null ? sequence === 0 : id === appendixId && sequence > 0,
      ) ?? -1;
    if (contract === null || index < 0) {
      throw new NotFoundException('No such contract or appendix');
    }
    const version = contract.versions[index];
    const { employee, number } = contract;
    const paper: PaperData = {
      company,
      employee: {
        code: employee.code,
        fullName: employee.fullName,
        dateOfBirth: formatOptionalDay(employee.dateOfBirth),
        gender: employee.gender,
        phone: employee.phone,
        address: employee.address,
        nationalIdNumber: this.decrypt(employee.nationalIdNumber),
        nationalIdIssueDate: formatOptionalDay(employee.nationalIdIssueDate),
        nationalIdIssuePlace: employee.nationalIdIssuePlace,
        bankName: employee.bankName,
        bankAccountNumber: this.decrypt(employee.bankAccountNumber),
        bankAccountHolder: employee.bankAccountHolder,
        departmentName: employee.department.name,
      },
      number,
      startDate: formatDay(contract.startDate),
      endDate: formatOptionalDay(contract.endDate),
    };
    const terms = readContractTerms(version, this.cipher);
    return {
      kind: appendixId === null ? contract.type : ContractTemplateKind.APPENDIX,
      isSigned: version.signedCopyFileId !== null,
      number,
      employeeName: employee.fullName,
      values:
        appendixId === null
          ? buildContractValues(paper, terms)
          : buildAppendixValues(paper, {
              effectiveFrom: formatDay(version.effectiveFrom),
              before: readContractTerms(contract.versions[index - 1], this.cipher),
              after: terms,
              otherTerms: version.otherTerms,
            }),
    };
  }

  getCompany(): Promise<PaperCompany | null> {
    return this.prisma.companyDetails.findFirst();
  }

  private decrypt(value: string | null): string | null {
    return value === null ? null : this.cipher.decrypt(value);
  }
}
