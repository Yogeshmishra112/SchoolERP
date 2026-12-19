import { Entity, PrimaryColumn } from 'typeorm';
import { IntColumn } from '../../common/database/columns.js';

/** Gap-free counters per scope (a school id or `platform`) and key (`receipt`, `admission`, …). */
@Entity('document_sequences')
export class DocumentSequence {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  scope: string;

  @PrimaryColumn({ type: 'varchar', length: 40 })
  key: string;

  @IntColumn({ default: 0 })
  value: number;
}
