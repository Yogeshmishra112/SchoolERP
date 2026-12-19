import { Module } from '@nestjs/common';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { AttachmentsService } from './attachments.service.js';
import { CommunicationController } from './communication.controller.js';
import { Attachment, Message, MessageBatch, MessagingSettings, Notice, NoticeRead } from './entities/communication.entities.js';
import { MessagingService } from './messaging.service.js';
import { NoticesService } from './notices.service.js';

/** Notice board, attachments, and SMS/WhatsApp through the school's gateway. */
@Module({
  controllers: [CommunicationController],
  providers: [
    scopedRepository(Notice, { session: true, label: 'Notice' }),
    scopedRepository(NoticeRead, { label: 'Notice read' }),
    scopedRepository(Attachment, { label: 'Attachment' }),
    scopedRepository(MessagingSettings, { label: 'Messaging settings' }),
    scopedRepository(MessageBatch, { session: true, label: 'Message' }),
    scopedRepository(Message, { label: 'Message' }),
    scopedRepository(SchoolClass, { label: 'Class' }),
    NoticesService,
    AttachmentsService,
    MessagingService,
  ],
  exports: [AttachmentsService, MessagingService],
})
export class CommunicationModule {}
