import { Injectable } from '@nestjs/common';
import { AuditService } from '../../core/audit/audit.service.js';
import { MasterService } from '../../core/crud/master.service.js';
import { InjectScoped, ScopedRepository } from '../../core/tenancy/scoped.repository.js';
import { FeeType } from './entities/fee-type.entity.js';
import type { FeeTypeInput } from './fees.schemas.js';

export const toFeeType = (t: FeeType) => ({ id: t.id, name: t.name, frequency: t.frequency, active: t.active });

@Injectable()
export class FeeTypesService extends MasterService<FeeType, ReturnType<typeof toFeeType>, FeeTypeInput> {
  protected readonly entityName = 'Fee type';
  protected readonly listOptions = { search: ['e.name'], sortable: { name: 'e.name' }, defaultSort: 'e.name' };
  protected override readonly uniqueField = 'name' as const;
  constructor(@InjectScoped(FeeType) repo: ScopedRepository<FeeType>, audit: AuditService) {
    super(repo, audit);
  }
  protected toOutput = toFeeType;
}
