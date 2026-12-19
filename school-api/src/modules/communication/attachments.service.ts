import { Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { NotFound, RuleViolation } from '../../common/errors/app-error.js';
import { newId } from '../../common/utils/id.js';
import { RequestContext } from '../../core/context/request-context.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { sniffFile } from './communication.rules.js';
import type { AttachmentUploadInput } from './communication.schemas.js';
import { Attachment } from './entities/communication.entities.js';

export const ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;
export type AttachmentMeta = { id: string; name: string; mime: string; bytes: number };

/** Files on notices and homework. Uploaded first, then claimed by the record that is saved with them. */
@Injectable()
export class AttachmentsService {
  constructor(@InjectScoped(Attachment) private readonly files: ScopedRepository<Attachment>) {}

  async upload(input: AttachmentUploadInput): Promise<AttachmentMeta> {
    const comma = input.dataUrl.indexOf(',');
    const data = Buffer.from(comma < 0 ? '' : input.dataUrl.slice(comma + 1), 'base64');
    if (!data.length) throw RuleViolation('The file is empty', [{ path: 'dataUrl', message: 'Choose a file' }]);
    if (data.length > ATTACHMENT_MAX_BYTES) throw RuleViolation('The file is larger than 2 MB', [{ path: 'dataUrl', message: 'Up to 2 MB' }]);
    const mime = sniffFile(data);
    if (!mime) throw RuleViolation('Only PDF, PNG or JPG files can be attached', [{ path: 'dataUrl', message: 'PDF, PNG or JPG' }]);
    const row = this.files.create({ id: newId(), ownerType: null, ownerId: null, name: input.name, mime, bytes: data.length, data, uploadedByName: RequestContext.actor().name });
    await this.files.save(row);
    return { id: row.id, name: row.name, mime, bytes: row.bytes };
  }

  async download(id: string) {
    const row = await this.files.repo.findOne({ where: { id, schoolId: RequestContext.schoolId() }, select: { id: true, name: true, mime: true, bytes: true, data: true, ownerType: true } });
    if (!row) throw NotFound('Attachment');
    // Bills on expense vouchers are for the accounts staff only.
    const actor = RequestContext.actor();
    if (row.ownerType === 'ledger' && !actor.isSuperAdmin && !actor.permissions.has('ledger.view')) throw NotFound('Attachment');
    return row;
  }

  async meta(ids: string[]): Promise<Map<string, AttachmentMeta>> {
    if (!ids.length) return new Map();
    const rows = await this.files.find({ where: { id: In([...new Set(ids)]) } });
    return new Map(rows.map((r) => [r.id, { id: r.id, name: r.name, mime: r.mime, bytes: r.bytes }]));
  }

  /** Ties uploaded files to a record; a file already on another record cannot be reused. Call inside the save's transaction. */
  async claim(ids: string[], ownerType: 'notice' | 'homework' | 'ledger', ownerId: string) {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const rows = await this.files.find({ where: { id: In(unique) } });
    if (rows.length !== unique.length) throw RuleViolation('An attached file was not found; upload it again');
    for (const r of rows) {
      if (r.ownerId && (r.ownerType !== ownerType || r.ownerId !== ownerId)) throw RuleViolation(`${r.name} is attached to something else; upload it again`);
    }
    await this.files.repo.update({ id: In(unique), schoolId: RequestContext.schoolId() }, { ownerType, ownerId });
  }
}
