import { Entity, PrimaryColumn } from 'typeorm';
import { JsonColumn } from '../../../common/database/columns.js';

export interface VendorProfile {
  legalName: string;
  gstin: string;
  address: string;
  supportEmail: string;
  supportPhone: string;
  invoicePrefix: string;
}

/** Key/value settings for the vendor (one row per key). */
@Entity('platform_settings')
export class PlatformSetting {
  @PrimaryColumn({ type: 'varchar', length: 60 })
  key: string;

  @JsonColumn<unknown>({})
  value: unknown;
}
