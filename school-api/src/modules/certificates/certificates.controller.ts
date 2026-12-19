import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { idParam } from '../../common/http/schemas.js';
import { CertificatesService } from './certificates.service.js';
import {
  cancelCertificateSchema,
  certificateListSchema,
  issueCertificateSchema,
  offlineCertificateSchema,
  type CertificateListQuery,
  type IssueCertificateInput,
  type OfflineCertificateInput,
} from './certificates.schemas.js';

/** Student Management › Transfer Certificate and Misc. Certificate. Writes check students.tc / students.certificate per type in the service. */
@RequirePermissions('students.view')
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certs: CertificatesService) {}

  @Get()
  list(@Query({ schema: certificateListSchema }) q: CertificateListQuery) {
    return this.certs.list(q);
  }

  @Get(':id')
  get(@Param('id', idParam) id: string) {
    return this.certs.get(id);
  }

  @Post()
  issue(@Body({ schema: issueCertificateSchema }) b: IssueCertificateInput) {
    return this.certs.issue(b);
  }

  @Post('offline')
  offline(@Body({ schema: offlineCertificateSchema }) b: OfflineCertificateInput) {
    return this.certs.offline(b);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Param('id', idParam) id: string, @Body({ schema: cancelCertificateSchema }) b: { reason: string }) {
    return this.certs.cancel(id, b.reason);
  }
}
