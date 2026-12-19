import { Body, Controller, Delete, Get, Header, HttpCode, NotFoundException, Param, Patch, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { StudentsService } from './students.service.js';
import { StudentProfileService } from './student-profile.service.js';
import { PHOTO_KINDS, type PhotoKind } from './entities/student-photo.entity.js';
import {
  aadhaarCheckSchema,
  enrolSchema,
  photoSchema,
  type AadhaarCheck,
  type EnrolInput,
  type PhotoInput,
  promoteSchema,
  studentListSchema,
  studentSchema,
  studentUpdateSchema,
  type PromoteInput,
  type StudentInput,
  type StudentListQuery,
  type StudentUpdate,
  bulkCreateSchema,
  bulkUpdateSchema,
  type BulkCreateInput,
  type BulkUpdateInput,
} from './students.schemas.js';

const kindParam = { schema: z.enum(PHOTO_KINDS) };

const deletedQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().max(80).optional(),
});

const promotionTargetsSchema = z.strictObject({ toSessionId: z.uuid(), classId: z.uuid(), section: z.string().trim().toUpperCase().min(1).max(5) });

@RequirePermissions('students.view')
@Controller('students')
export class StudentsController {
  constructor(
    private readonly students: StudentsService,
    private readonly profile: StudentProfileService,
  ) {}

  @Get()
  list(@Query({ schema: studentListSchema }) q: StudentListQuery) {
    return this.students.list(q);
  }

  @Get('stats')
  stats() {
    return this.students.stats();
  }

  /** Student Report: headline numbers and the class/section summary. */
  @Get('report')
  report() {
    return this.students.report();
  }

  @Get('promotion-targets')
  promotionTargets(@Query({ schema: promotionTargetsSchema }) q: z.infer<typeof promotionTargetsSchema>) {
    return this.students.promotionTargets(q.toSessionId, q.classId, q.section);
  }

  @Get('deleted')
  deleted(@Query({ schema: deletedQuerySchema }) q: z.infer<typeof deletedQuerySchema>) {
    return this.students.deleted(q);
  }

  @RequirePermissions('students.edit')
  @Post('bulk')
  bulkCreate(@Body({ schema: bulkCreateSchema }) b: BulkCreateInput) {
    return this.students.bulkCreate(b);
  }

  @RequirePermissions('students.edit')
  @Post('bulk-update')
  bulkUpdate(@Body({ schema: bulkUpdateSchema }) b: BulkUpdateInput) {
    return this.students.bulkUpdate(b);
  }

  @RequirePermissions('students.edit')
  @Post(':id/restore')
  restore(@Param('id', idParam) id: string) {
    return this.students.restore(id);
  }

  /** Students with this Aadhaar in any session (Add New Student › Check Aadhar). */
  @RequirePermissions('students.edit')
  @Get('aadhaar-check')
  aadhaarCheck(@Query({ schema: aadhaarCheckSchema }) q: AadhaarCheck) {
    return this.profile.aadhaarCheck(q.aadhaar);
  }

  @Get(':id/history')
  history(@Param('id', idParam) id: string) {
    return this.profile.history(id);
  }

  @Get(':id/photos/:kind')
  @Header('Cache-Control', 'private, max-age=86400')
  async photo(@Param('id', idParam) id: string, @Param('kind', kindParam) kind: PhotoKind) {
    const photo = await this.profile.getPhoto(id, kind);
    if (!photo) throw new NotFoundException('No photo yet');
    return new StreamableFile(photo.data, { type: photo.mime, length: photo.bytes, disposition: 'inline' });
  }

  @RequirePermissions('students.edit')
  @Put(':id/photos/:kind')
  savePhoto(@Param('id', idParam) id: string, @Param('kind', kindParam) kind: PhotoKind, @Body({ schema: photoSchema }) body: PhotoInput) {
    return this.profile.savePhoto(id, kind, body);
  }

  @RequirePermissions('students.edit')
  @Delete(':id/photos/:kind')
  @HttpCode(204)
  removePhoto(@Param('id', idParam) id: string, @Param('kind', kindParam) kind: PhotoKind) {
    return this.profile.removePhoto(id, kind);
  }

  /** Re-admits an existing student into this session. */
  @RequirePermissions('students.edit')
  @Post(':id/enrol')
  enrol(@Param('id', idParam) id: string, @Body({ schema: enrolSchema }) body: EnrolInput) {
    return this.profile.enrol(id, body);
  }

  @Get(':id')
  get(@Param('id', idParam) id: string) {
    return this.students.get(id);
  }

  @RequirePermissions('students.edit')
  @Post()
  create(@Body({ schema: studentSchema }) body: StudentInput) {
    return this.students.create(body);
  }

  @RequirePermissions('students.edit')
  @Patch(':id')
  update(@Param('id', idParam) id: string, @Body({ schema: studentUpdateSchema }) body: StudentUpdate) {
    return this.students.update(id, body);
  }

  @RequirePermissions('students.edit')
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', idParam) id: string) {
    return this.students.remove(id);
  }

  @RequirePermissions('students.promote')
  @Post('promote')
  @HttpCode(200)
  promote(@Body({ schema: promoteSchema }) body: PromoteInput) {
    return this.students.promote(body);
  }
}
