import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type CurrentUser, LoggedInUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import { ListQueryDto, type Paged } from '@api/common/http/paged';
import {
  ApiCreatedEnvelope,
  ApiOkEnvelope,
  ApiPagedEnvelope,
} from '@api/common/openapi/api-envelope.decorators';
import {
  CreateEmployeeDto,
  EmployeeDto,
  EmployeeListItemDto,
  InviteEmployeeDto,
  ListEmployeesQueryDto,
  ResignEmployeeDto,
  UpdateEmployeeDto,
} from './dto/employee.dto';
import { DepartmentDto, SaveDepartmentDto } from './dto/department.dto';
import { PositionDto, SavePositionDto } from './dto/position.dto';
import { DepartmentService } from './department.service';
import { EmployeesService } from './employees.service';
import { PositionService } from './position.service';

/** Departments, positions and employee profiles (BRD 4.1, 4.5). */
@ApiTags('employees')
@ApiBearerAuth()
@Controller()
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly departments: DepartmentService,
    private readonly positions: PositionService,
  ) {}

  @Get('departments')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List departments' })
  @ApiPagedEnvelope(DepartmentDto)
  listDepartments(@Query() query: ListQueryDto): Promise<Paged<DepartmentDto>> {
    return this.departments.list(query);
  }

  @Post('departments')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Add a department' })
  @ApiCreatedEnvelope(DepartmentDto)
  createDepartment(
    @Body() body: SaveDepartmentDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DepartmentDto> {
    return this.departments.create(body.name, user);
  }

  @Patch('departments/:id')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Rename a department' })
  @ApiOkEnvelope(DepartmentDto)
  renameDepartment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveDepartmentDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DepartmentDto> {
    return this.departments.rename(id, body.name, user);
  }

  @Delete('departments/:id')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a department that no employee belongs to' })
  @ApiNoContentResponse()
  deleteDepartment(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.departments.delete(id, user);
  }

  @Get('positions')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List positions' })
  @ApiPagedEnvelope(PositionDto)
  listPositions(@Query() query: ListQueryDto): Promise<Paged<PositionDto>> {
    return this.positions.list(query);
  }

  @Post('positions')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Add a position' })
  @ApiCreatedEnvelope(PositionDto)
  createPosition(
    @Body() body: SavePositionDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<PositionDto> {
    return this.positions.create(body.name, user);
  }

  @Patch('positions/:id')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Rename a position' })
  @ApiOkEnvelope(PositionDto)
  renamePosition(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SavePositionDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<PositionDto> {
    return this.positions.rename(id, body.name, user);
  }

  @Delete('positions/:id')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a position that no employee holds' })
  @ApiNoContentResponse()
  deletePosition(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.positions.delete(id, user);
  }

  @Get('employees')
  @Roles(Role.HR, Role.ADMIN)
  @ApiOperation({ summary: 'List employees; Admin gets only names, work emails and accounts' })
  @ApiPagedEnvelope(EmployeeListItemDto)
  listEmployees(
    @Query() query: ListEmployeesQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<EmployeeListItemDto>> {
    return this.employees.listEmployees(query, user);
  }

  @Get('employees/:id')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Get an employee profile' })
  @ApiOkEnvelope(EmployeeDto)
  getEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.getEmployee(id, user);
  }

  @Post('employees')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Create an employee profile' })
  @ApiCreatedEnvelope(EmployeeDto)
  createEmployee(
    @Body() body: CreateEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.createEmployee(body, user);
  }

  @Patch('employees/:id')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Edit an employee profile other than your own' })
  @ApiOkEnvelope(EmployeeDto)
  updateEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.updateEmployee(id, body, user);
  }

  @Delete('employees/:id')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an employee profile that has no account' })
  @ApiNoContentResponse()
  deleteEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.employees.deleteEmployee(id, user);
  }

  @Post('employees/:id/resign')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set the employee to resigned and deactivate the account' })
  @ApiOkEnvelope(EmployeeDto)
  resignEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ResignEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.resignEmployee(id, body.lastWorkingDay, user);
  }

  @Post('employees/:id/account')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Invite the employee with an HR or Employee account' })
  @ApiCreatedEnvelope(EmployeeListItemDto)
  inviteEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: InviteEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeListItemDto> {
    return this.employees.inviteEmployee(id, body, user);
  }
}
