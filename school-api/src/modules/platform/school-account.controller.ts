import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Put, StreamableFile } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { Forbidden } from '../../common/errors/app-error.js';
import { isoDate, optionalEmail, optionalMobile, uuid } from '../../common/http/schemas.js';
import { newId } from '../../common/utils/id.js';
import { TransactionService } from '../../core/database/transaction.service.js';
import { NUMBER_KINDS, NumberingService, type NumberFormat, type NumberKind } from '../../core/sequences/numbering.service.js';
import { photoSchema, type PhotoInput } from '../students/students.schemas.js';
import { decodePhoto } from '../students/student-profile.service.js';
import { SCHOOL_IMAGE_KINDS, SchoolImage, type SchoolImageKind } from './entities/school-image.entity.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { RequestContext } from '../../core/context/request-context.js';
import { Plan } from './entities/plan.entity.js';
import { ADVANCE_DISCOUNT_OFF, FEE_START_POLICIES, ID_CARD_DEFAULTS, ID_CARD_DESIGNS, ID_CARD_FIELDS, School, type IdCardSettings } from './entities/school.entity.js';
import { SubscriptionPayment } from './entities/subscription-payment.entity.js';
import { toPayment, toPlan } from './platform.mappers.js';
import { subscriptionState } from './platform.rules.js';
import { PlatformService } from './platform.service.js';

const profileSchema = z.strictObject({
  name: z.string().trim().min(2).max(160).optional(),
  shortName: z.string().trim().max(40).optional(),
  address: z.string().trim().min(1).max(300).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  state: z.string().trim().min(1).max(80).optional(),
  pincode: z.string().trim().regex(/^\d{6}$/).optional(),
  phone: optionalMobile,
  email: optionalEmail,
  affiliationNo: z.string().trim().max(40).optional(),
  udiseCode: z.string().trim().max(20).optional(),
  feeStartPolicy: z.enum(FEE_START_POLICIES).optional(),
  /** Settings › Fee Rules: discount for paying the rest of the session in advance. */
  advanceDiscount: z
    .strictObject({
      enabled: z.boolean(),
      percent: z.coerce.number().min(0).max(50),
      feeTypeIds: z.array(uuid).max(50),
      lastDate: isoDate.nullable(),
    })
    .refine((r) => !r.enabled || (r.percent > 0 && r.feeTypeIds.length > 0), { message: 'Give a percentage and at least one fee type', path: ['percent'] })
    .optional(),
});
type ProfileInput = z.infer<typeof profileSchema>;

const idCardSchema = z.strictObject({
  design: z.enum(ID_CARD_DESIGNS),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Pick a colour'),
  fields: z.array(z.enum(ID_CARD_FIELDS)).max(ID_CARD_FIELDS.length).transform((f) => [...new Set(f)]),
  signatory: z.string().trim().max(40).default(''),
  validTill: isoDate.nullable().default(null),
  note: z.string().trim().max(120).default(''),
  /** Read-only (the signature image's version); accepted so the settings can be sent back as read. */
  signature: z.string().max(40).nullable().optional(),
});

const imageKind = { schema: z.enum(SCHOOL_IMAGE_KINDS) };

function requireImagePermission(kind: SchoolImageKind) {
  const needed = kind === 'logo' ? 'settings.manage' : 'students.certificate';
  if (!RequestContext.actor().permissions.has(needed)) throw Forbidden();
}

const numberFormatSchema = z.strictObject({
  mode: z.enum(['auto', 'manual']),
  prefix: z
    .string()
    .max(20, 'Keep the prefix under 20 characters')
    .regex(/^[A-Za-z0-9/\-_.{}]*$/, 'Use letters, digits, / - _ . and {YYYY} {YY} {SS} only')
    .refine((p) => !/\d$/.test(p.replace(/\{(YYYY|YY|SS)\}/g, 'X')), 'End the prefix with a letter or a symbol, so the number after it stays clear'),
  digits: z.coerce.number().int().min(0).max(8),
  perSession: z.boolean(),
  /** Where the count goes on: the next number the app gives. Leave out to keep counting as now. */
  next: z.coerce.number().int().min(1).max(99_999_999).optional(),
});
const numberingSchema = z.strictObject({
  admission: numberFormatSchema,
  registration: numberFormatSchema,
  receipt: numberFormatSchema,
});
type NumberingInput = z.infer<typeof numberingSchema>;

/** The school's own view of its account: profile, plan and Bills & Usage. Status/plan are vendor-only. */
@Controller('school')
export class SchoolAccountController {
  constructor(
    @InjectRepository(School) private readonly schools: Repository<School>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(SubscriptionPayment) private readonly payments: Repository<SubscriptionPayment>,
    @InjectRepository(SchoolImage) private readonly images: Repository<SchoolImage>,
    private readonly tx: TransactionService,
    private readonly platform: PlatformService,
    private readonly audit: AuditService,
    private readonly numbering: NumberingService,
  ) {}

  private async session(): Promise<{ id: string; name: string }> {
    const rows: Array<{ id: string; name: string }> = await this.tx.manager().query('SELECT id, name FROM academic_sessions WHERE id = $1', [RequestContext.sessionId()]);
    if (!rows[0]) throw new NotFoundException('Session not found');
    return rows[0];
  }

  /**
   * Settings › Numbering: each number's format, the next number it will give, and the pattern of
   * the numbers already saved (so a school can carry on from its old register).
   */
  @RequirePermissions('settings.manage')
  @Get('numbering')
  async getNumbering() {
    const [settings, session] = await Promise.all([this.numbering.settings(), this.session()]);
    const out = {} as Record<NumberKind, NumberFormat & Awaited<ReturnType<NumberingService['state']>>>;
    for (const k of NUMBER_KINDS) out[k] = { ...settings[k], ...(await this.numbering.state(k, settings[k], session.name, session.id)) };
    return { session: session.name, ...out };
  }

  @RequirePermissions('settings.manage')
  @Put('numbering')
  async saveNumbering(@Body({ schema: numberingSchema }) body: NumberingInput) {
    const id = RequestContext.schoolId();
    const session = await this.session();
    await this.tx.run(async () => {
      const numbering: Record<string, NumberFormat> = {};
      for (const k of NUMBER_KINDS) {
        const { next, ...fmt } = body[k];
        numbering[k] = { ...fmt, mode: k === 'receipt' ? 'auto' : fmt.mode };
        if (next !== undefined) await this.numbering.setNext(k, numbering[k]!, session.name, next);
      }
      await this.schools.update(id, { numbering });
      await this.audit.record('update', 'Numbering', id, body);
    });
    return this.getNumbering();
  }

  @Get('profile')
  async profile() {
    const s = await this.schools.findOneByOrFail({ id: RequestContext.schoolId() });
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      shortName: s.shortName,
      board: s.board,
      address: s.address,
      city: s.city,
      state: s.state,
      pincode: s.pincode,
      phone: s.phone,
      email: s.email,
      affiliationNo: s.affiliationNo,
      udiseCode: s.udiseCode,
      logoUrl: s.logoUrl,
      feeStartPolicy: s.feeStartPolicy,
      advanceDiscount: { ...ADVANCE_DISCOUNT_OFF, ...(s.advanceDiscount ?? {}) },
    };
  }

  @RequirePermissions('settings.manage')
  @Patch('profile')
  async updateProfile(@Body({ schema: profileSchema }) body: ProfileInput) {
    const id = RequestContext.schoolId();
    await this.schools.update(id, body);
    await this.audit.record('update', 'School', id, body);
    return this.profile();
  }

  /** The school's ID card design (Student Management › Id Card › Frames). */
  @Get('id-card')
  async idCard(): Promise<IdCardSettings & { signature: string | null }> {
    const s = await this.schools.findOneByOrFail({ id: RequestContext.schoolId() });
    const sign = await this.images.findOneBy({ schoolId: s.id, kind: 'signature' });
    // `signature` is a version (last change) so the browser refetches the image only when it changes.
    return { ...ID_CARD_DEFAULTS, ...(s.idCard ?? {}), signature: sign ? sign.updatedAt.toISOString() : null };
  }

  @RequirePermissions('students.edit')
  @Put('id-card')
  async saveIdCard(@Body({ schema: idCardSchema }) body: IdCardSettings) {
    const id = RequestContext.schoolId();
    await this.schools.update(id, { idCard: { design: body.design, accent: body.accent, fields: body.fields, signatory: body.signatory, validTill: body.validTill, note: body.note } });
    await this.audit.record('update', 'IdCardDesign', id, { design: body.design });
    return this.idCard();
  }

  /** School images such as the principal's signature on ID cards. Any staff member who prints cards can read it. */
  @Get('images/:kind')
  async image(@Param('kind', imageKind) kind: SchoolImageKind) {
    const img = await this.images
      .createQueryBuilder('i')
      .addSelect('i.data')
      .where('i.schoolId = :sid AND i.kind = :kind AND i.deletedAt IS NULL', { sid: RequestContext.schoolId(), kind })
      .getOne();
    if (!img) throw new NotFoundException(kind === 'logo' ? 'No logo yet' : 'No signature yet');
    return new StreamableFile(img.data, { type: img.mime, length: img.bytes, disposition: 'inline' });
  }

  /**
   * The signature is changed by staff who may sign certificates (admin and principal by default); the
   * logo, which also becomes the parent app's icon, by staff who manage settings.
   */
  @Put('images/:kind')
  async saveImage(@Param('kind', imageKind) kind: SchoolImageKind, @Body({ schema: photoSchema }) body: PhotoInput) {
    requireImagePermission(kind);
    const { mime, data } = decodePhoto(body.dataUrl);
    const schoolId = RequestContext.schoolId();
    await this.tx.run(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`school-image:${schoolId}:${kind}`]);
      const repo = m.getRepository(SchoolImage);
      const existing = await repo.findOneBy({ schoolId, kind });
      if (existing) await repo.update({ id: existing.id }, { mime, bytes: data.length, data, updatedAt: new Date() });
      else await repo.insert({ id: newId(), schoolId, kind, mime, bytes: data.length, data });
      await this.audit.record('image.saved', 'School', schoolId, { kind, bytes: data.length });
    });
    return { kind, bytes: data.length };
  }

  @Delete('images/:kind')
  @HttpCode(204)
  async removeImage(@Param('kind', imageKind) kind: SchoolImageKind) {
    requireImagePermission(kind);
    const schoolId = RequestContext.schoolId();
    const res = await this.images.delete({ schoolId, kind });
    if (res.affected) await this.audit.record('image.removed', 'School', schoolId, { kind });
  }

  @Get('billing')
  async billing() {
    const id = RequestContext.schoolId();
    const [school, payments, vendor] = await Promise.all([
      this.schools.findOneOrFail({ where: { id }, relations: { plan: true } }),
      this.payments.find({ where: { schoolId: id }, order: { paidOn: 'DESC' } }),
      this.platform.vendor(),
    ]);
    const state = await this.platform.getSchool(id);
    return {
      plan: toPlan(school.plan),
      plans: (await this.plans.find({ where: { active: true }, order: { sortOrder: 'ASC' } })).map(toPlan),
      studentLimit: school.studentLimit,
      studentsUsed: state.studentsUsed,
      subscriptionStart: school.subscriptionStart,
      subscriptionEnd: school.subscriptionEnd,
      subscription: subscriptionState(school.subscriptionEnd),
      payments: payments.map(toPayment),
      vendor: { legalName: vendor.legalName, supportEmail: vendor.supportEmail, supportPhone: vendor.supportPhone, gstin: vendor.gstin },
    };
  }
}
