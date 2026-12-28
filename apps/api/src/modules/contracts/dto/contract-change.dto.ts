import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsNotEmpty, IsUUID, ValidateIf, ValidateNested } from 'class-validator';
import { ContractException, ContractType, ProbationJobGroup } from '@api/generated/prisma/enums';
import {
  AttachSignedCopyDto,
  ContractFormDto,
  ContractTermsDto,
  SaveAppendixDto,
} from './contract.dto';

export const ContractChangeAction = {
  ADD_CONTRACT: 'ADD_CONTRACT',
  UPDATE_CONTRACT: 'UPDATE_CONTRACT',
  DELETE_CONTRACT: 'DELETE_CONTRACT',
  ADD_APPENDIX: 'ADD_APPENDIX',
  UPDATE_APPENDIX: 'UPDATE_APPENDIX',
  DELETE_APPENDIX: 'DELETE_APPENDIX',
  ADD_SIGNED_COPY: 'ADD_SIGNED_COPY',
  DELETE_SIGNED_COPY: 'DELETE_SIGNED_COPY',
} as const;
export type ContractChangeAction = (typeof ContractChangeAction)[keyof typeof ContractChangeAction];

/** A signed copy in the employee's folder. */
export interface KeptSignedCopy {
  readonly fileId: string;
  readonly fileName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
}

export type ContractChange =
  | { action: 'ADD_CONTRACT'; contract: ContractFormDto; signedCopy: KeptSignedCopy | null }
  | {
      action: 'UPDATE_CONTRACT';
      contractId: string;
      contract: ContractFormDto;
      signedCopy: KeptSignedCopy | null;
    }
  | { action: 'DELETE_CONTRACT'; contractId: string }
  | {
      action: 'ADD_APPENDIX';
      contractId: string;
      appendix: SaveAppendixDto;
      signedCopy: KeptSignedCopy | null;
    }
  | {
      action: 'UPDATE_APPENDIX';
      contractId: string;
      appendixId: string;
      appendix: SaveAppendixDto;
      signedCopy: KeptSignedCopy | null;
    }
  | { action: 'DELETE_APPENDIX'; contractId: string; appendixId: string }
  | {
      action: 'ADD_SIGNED_COPY';
      contractId: string;
      appendixId: string | null;
      signedCopy: KeptSignedCopy;
    }
  | { action: 'DELETE_SIGNED_COPY'; contractId: string; appendixId: string | null };

const isGiven = (_object: unknown, value: unknown) => value !== undefined;

export class ContractChangeInputDto {
  @ApiProperty({ enum: ContractChangeAction, enumName: 'ContractChangeAction' })
  @IsIn(Object.values(ContractChangeAction))
  readonly action!: ContractChangeAction;

  @ApiPropertyOptional({ format: 'uuid', description: 'Your own contract. Not for a new one.' })
  @ValidateIf(isGiven)
  @IsUUID()
  readonly contractId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'The appendix to edit or delete, or whose signed copy to add or delete.',
  })
  @ValidateIf(isGiven)
  @IsUUID()
  readonly appendixId?: string;

  @ApiPropertyOptional({
    type: ContractFormDto,
    description: 'The whole form, to add or edit a contract.',
  })
  @ValidateIf(isGiven)
  @IsNotEmpty()
  @ValidateNested()
  @Type(() => ContractFormDto)
  readonly contract?: ContractFormDto;

  @ApiPropertyOptional({
    type: SaveAppendixDto,
    description: 'The whole form, to add or edit an appendix.',
  })
  @ValidateIf(isGiven)
  @IsNotEmpty()
  @ValidateNested()
  @Type(() => SaveAppendixDto)
  readonly appendix?: SaveAppendixDto;

  @ApiPropertyOptional({
    type: AttachSignedCopyDto,
    description: 'The signed copy; optional when a contract or appendix is added or edited.',
  })
  @ValidateIf(isGiven)
  @IsNotEmpty()
  @ValidateNested()
  @Type(() => AttachSignedCopyDto)
  readonly signedCopy?: AttachSignedCopyDto;
}

export class ProposedContractDto extends ContractTermsDto {
  @ApiProperty()
  readonly number!: string;

  @ApiProperty({ enum: ContractType, enumName: 'ContractType' })
  readonly type!: ContractType;

  @ApiProperty({ format: 'date' })
  readonly startDate!: string;

  @ApiProperty({ format: 'date', nullable: true, type: String })
  readonly endDate!: string | null;

  @ApiProperty({ enum: ProbationJobGroup, enumName: 'ProbationJobGroup', nullable: true })
  readonly probationJobGroup!: ProbationJobGroup | null;

  @ApiProperty({ enum: ContractException, enumName: 'ContractException', nullable: true })
  readonly legalException!: ContractException | null;
}

export class ProposedAppendixDto extends ContractTermsDto {
  @ApiProperty({ format: 'date' })
  readonly effectiveFrom!: string;

  @ApiProperty({ nullable: true, type: String })
  readonly otherTerms!: string | null;
}

export class ProposedSignedCopyDto {
  @ApiProperty()
  readonly fileName!: string;

  @ApiProperty()
  readonly sizeBytes!: number;
}

export class ProfileContractChangeDto {
  @ApiProperty({ enum: ContractChangeAction, enumName: 'ContractChangeAction' })
  readonly action!: ContractChangeAction;

  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  readonly contractId!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  readonly appendixId!: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Null when the contract has been deleted since.',
  })
  readonly contractNumber!: string | null;

  @ApiProperty({
    type: ProposedContractDto,
    nullable: true,
    description:
      'The contract to edit or delete, as it is now; null when the request is no longer pending.',
  })
  readonly currentContract!: ProposedContractDto | null;

  @ApiProperty({ type: ProposedContractDto, nullable: true })
  readonly proposedContract!: ProposedContractDto | null;

  @ApiProperty({
    type: ProposedAppendixDto,
    nullable: true,
    description:
      'The appendix to edit or delete, as it is now; null when the request is no longer pending.',
  })
  readonly currentAppendix!: ProposedAppendixDto | null;

  @ApiProperty({ type: ProposedAppendixDto, nullable: true })
  readonly proposedAppendix!: ProposedAppendixDto | null;

  @ApiProperty({
    type: ProposedSignedCopyDto,
    nullable: true,
    description: 'The signed copy that comes with the request.',
  })
  readonly signedCopy!: ProposedSignedCopyDto | null;
}
