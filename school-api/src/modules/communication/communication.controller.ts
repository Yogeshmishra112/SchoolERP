import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { idParam } from '../../common/http/schemas.js';
import { AttachmentsService } from './attachments.service.js';
import {
  attachmentUploadSchema,
  batchListSchema,
  noticeListSchema,
  noticeSchema,
  sendSchema,
  settingsSchema,
  testSendSchema,
  type AttachmentUploadInput,
  type BatchListQuery,
  type NoticeInput,
  type NoticeListQuery,
  type SendInput,
  type SettingsInput,
  type TestSendInput,
} from './communication.schemas.js';
import { MessagingService } from './messaging.service.js';
import { NoticesService } from './notices.service.js';

/** Notices, attachments, and SMS/WhatsApp. Each service checks who may do what. */
@Controller()
export class CommunicationController {
  constructor(
    private readonly notices: NoticesService,
    private readonly files: AttachmentsService,
    private readonly messaging: MessagingService,
  ) {}

  @Get('notices')
  list(@Query({ schema: noticeListSchema }) q: NoticeListQuery) {
    return this.notices.list(q);
  }

  @Get('notices/:id')
  get(@Param('id', idParam) id: string) {
    return this.notices.get(id);
  }

  @Post('notices')
  create(@Body({ schema: noticeSchema }) b: NoticeInput) {
    return this.notices.create(b);
  }

  @Put('notices/:id')
  update(@Param('id', idParam) id: string, @Body({ schema: noticeSchema }) b: NoticeInput) {
    return this.notices.update(id, b);
  }

  @HttpCode(204)
  @Delete('notices/:id')
  remove(@Param('id', idParam) id: string) {
    return this.notices.remove(id);
  }

  @Post('attachments')
  upload(@Body({ schema: attachmentUploadSchema }) b: AttachmentUploadInput) {
    return this.files.upload(b);
  }

  @Get('attachments/:id')
  @Header('Cache-Control', 'private, max-age=86400')
  async download(@Param('id', idParam) id: string) {
    const f = await this.files.download(id);
    return new StreamableFile(f.data, { type: f.mime, length: f.bytes, disposition: `inline; filename="${f.name.replace(/[^\w.\- ]/g, '_')}"` });
  }

  @Get('messaging/settings')
  settings() {
    return this.messaging.settings();
  }

  @Put('messaging/settings')
  saveSettings(@Body({ schema: settingsSchema }) b: SettingsInput) {
    return this.messaging.saveSettings(b);
  }

  @HttpCode(200)
  @Post('messaging/test')
  test(@Body({ schema: testSendSchema }) b: TestSendInput) {
    return this.messaging.test(b);
  }

  @HttpCode(200)
  @Post('messages/preview')
  preview(@Body({ schema: sendSchema }) b: SendInput) {
    return this.messaging.preview(b);
  }

  @Post('messages')
  send(@Body({ schema: sendSchema }) b: SendInput) {
    return this.messaging.send(b);
  }

  @Get('messages')
  batches(@Query({ schema: batchListSchema }) q: BatchListQuery) {
    return this.messaging.listBatches(q);
  }

  @Get('messages/:id')
  batch(@Param('id', idParam) id: string) {
    return this.messaging.batch(id);
  }

  @HttpCode(200)
  @Post('messages/:id/retry')
  retry(@Param('id', idParam) id: string) {
    return this.messaging.retry(id);
  }
}
