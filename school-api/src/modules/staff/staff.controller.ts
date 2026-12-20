import { Body, Controller, Delete, Get, Header, HttpCode, NotFoundException, Param, Patch, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { PERMISSION_GROUPS } from '../../common/auth/permissions.js';
import { idParam } from '../../common/http/schemas.js';
import { photoSchema, type PhotoInput } from '../students/students.schemas.js';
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

  /** HR, or the staff member's own profile (checked in the service). */
  @Get(':id')
  get(@Param('id', idParam) id: string) {
    return this.staff.get(id);
  }

  @Get(':id/photo')
  @Header('Cache-Control', 'private, max-age=86400')
  async photo(@Param('id', idParam) id: string) {
    const p = await this.staff.getPhoto(id);
    if (!p) throw new NotFoundException('No photo yet');
    return new StreamableFile(p.data, { type: p.mime, length: p.bytes, disposition: 'inline' });
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Put(':id/photo')
  savePhoto(@Param('id', idParam) id: string, @Body({ schema: photoSchema }) body: PhotoInput) {
    return this.staff.savePhoto(id, body.dataUrl);
  }

  @Delete(':id/photo')
  removePhoto(@Param('id', idParam) id: string) {
    return this.staff.removePhoto(id);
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
