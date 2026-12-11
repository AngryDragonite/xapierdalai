import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/** Global: MailService (Brevo transactional e-mail) is injectable everywhere. */
@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
