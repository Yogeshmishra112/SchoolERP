import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { PERMISSION_GROUPS } from '../../common/auth/permissions.js';
import { idParam } from '../../common/http/schemas.js';
import { StaffService } from './staff.service.js';
import {
  accessSchema,
  staffListSchema,
  staffBulkSchema,
  staffSchema,
  staffUpdateSchema,
  type AccessInput,
  type StaffBulkInput,
  type StaffInput,
  type StaffListQuery,
  type StaffUpdate,
} from './staff.schemas.js';

@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  /** Teachers etc. are picked in many forms, so any school user may list staff. */
  @Get()
  list(@Query({ schema: staffListSchema }) q: StaffListQuery) {
    return this.staff.list(q);
  }

  @RequirePermissions('hr.view')
  @Get(':id')
  get(@Param('id', idParam) id: string) {
    return this.staff.get(id);
  }

  @RequirePermissions('hr.view')
  @HttpCode(200)
  @Post('bulk')
  bulkCreate(@Body({ schema: staffBulkSchema }) body: StaffBulkInput) {
    return this.staff.bulkCreate(body);
  }

  @RequirePermissions('hr.view')
  @Post()
  create(@Body({ schema: staffSchema }) body: StaffInput) {
    return this.staff.create(body);
  }

  @RequirePermissions('hr.view')
  @Patch(':id')
  update(@Param('id', idParam) id: string, @Body({ schema: staffUpdateSchema }) body: StaffUpdate) {
    return this.staff.update(id, body);
  }

  @RequirePermissions('access.manage')
  @Get(':id/access')
  access(@Param('id', idParam) id: string) {
    return this.staff.access(id);
  }

  @RequirePermissions('access.manage')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Put(':id/access')
  setAccess(@Param('id', idParam) id: string, @Body({ schema: accessSchema }) body: AccessInput) {
    return this.staff.setAccess(id, body);
  }
}

@Controller('permissions')
export class PermissionsController {
  constructor(private readonly staff: StaffService) {}

  /** Access Control page: catalogue, role defaults and every active staff member's access. */
  @RequirePermissions('access.manage')
  @Get('overview')
  overview() {
    return this.staff.accessOverview();
  }

  /** The catalogue Access Control renders, grouped by module. */
  @RequirePermissions('access.manage')
  @Get()
  catalogue() {
    return PERMISSION_GROUPS;
  }
}
