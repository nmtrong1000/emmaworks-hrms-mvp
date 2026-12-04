import { Inject, Injectable } from '@nestjs/common';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';
import type { Role } from '@api/common/auth/role';
import { renderMail } from './mail-templates';
import { type MailLanguage, translate } from './mail-translations';

/** One email, ready to send. */
export interface Mail {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  /** The same content for clients that do not show HTML. */
  readonly text: string;
}

/** Sends a finished email. SES in the app; a fake in tests. */
export abstract class MailSender {
  abstract send(mail: Mail): Promise<void>;
}

@Injectable()
export class SesMailSender extends MailSender {
  private readonly client = new SESv2Client({});

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    super();
  }

  async send(mail: Mail): Promise<void> {
    await this.client.send(
      new SendEmailCommand({
        FromEmailAddress: this.config.sesFromAddress,
        Destination: { ToAddresses: [mail.to] },
        Content: {
          Simple: {
            Subject: { Data: mail.subject, Charset: 'UTF-8' },
            Body: {
              Html: { Data: mail.html, Charset: 'UTF-8' },
              Text: { Data: mail.text, Charset: 'UTF-8' },
            },
          },
        },
      }),
    );
  }
}

export interface InvitationMail {
  readonly to: string;
  readonly language: MailLanguage;
  readonly role: Role;
  readonly temporaryPassword: string;
  /** Days the temporary password is valid (infra/lib/auth.ts). */
  readonly validDays: number;
}

/** HLD C3 "Mail Service": emails in the recipient's language (NFR-23), sent through SES. */
@Injectable()
export class MailService {
  constructor(
    private readonly sender: MailSender,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** The invitation to a new user (BRD 5.5). */
  async sendInvitation(mail: InvitationMail): Promise<void> {
    const rendered = renderMail('invitation', mail.language, {
      role: translate(mail.language, `enums.Role.${mail.role}`),
      email: mail.to,
      password: mail.temporaryPassword,
      days: mail.validDays,
      url: `${this.config.webUrl}/login`,
    });
    await this.sender.send({ to: mail.to, ...rendered });
  }
}
