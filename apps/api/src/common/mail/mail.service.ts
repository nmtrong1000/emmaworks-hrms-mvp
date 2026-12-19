import { Inject, Injectable } from '@nestjs/common';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';
import type { Role } from '@api/common/auth/role';
import { renderMail } from './mail-templates';
import { type MailLanguage, translate } from './mail-translations';

export interface Mail {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export interface InvitationMail {
  readonly to: string;
  readonly language: MailLanguage;
  readonly role: Role;
  readonly temporaryPassword: string;
  readonly validDays: number;
}

export interface ProfileChangeSubmittedMail {
  readonly to: string;
  readonly language: MailLanguage;
  readonly employeeName: string;
  readonly employeeCode: string;
  readonly fields: readonly string[];
}

export interface ProfileChangeDecidedMail {
  readonly to: string;
  readonly language: MailLanguage;
  readonly rejectionReason: string | null;
}

export interface MissingCheckoutReminderMail {
  readonly to: string;
  readonly language: MailLanguage;
  readonly employeeName: string;
  readonly workDate: string;
}

export interface LeaveMailRequest {
  readonly leaveTypeName: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly days: string;
}

export interface LeaveSubmittedMail extends LeaveMailRequest {
  readonly to: string;
  readonly language: MailLanguage;
  readonly employeeName: string;
  readonly employeeCode: string;
  readonly reason: string;
}

export interface LeaveDecidedMail extends LeaveMailRequest {
  readonly to: string;
  readonly language: MailLanguage;
  readonly rejectionReason: string | null;
}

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

@Injectable()
export class MailService {
  constructor(
    private readonly sender: MailSender,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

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

  async sendProfileChangeSubmitted(mail: ProfileChangeSubmittedMail): Promise<void> {
    const rendered = renderMail('profile-change-submitted', mail.language, {
      employee: mail.employeeName,
      code: mail.employeeCode,
      fields: mail.fields
        .map((field) => translate(mail.language, `enums.ProfileChangeField.${field}`))
        .join(', '),
      url: `${this.config.webUrl}/approvals`,
    });
    await this.sender.send({ to: mail.to, ...rendered });
  }

  async sendProfileChangeDecided(mail: ProfileChangeDecidedMail): Promise<void> {
    const url = `${this.config.webUrl}/profile`;
    const rendered =
      mail.rejectionReason === null
        ? renderMail('profile-change-approved', mail.language, { url })
        : renderMail('profile-change-rejected', mail.language, {
            reason: mail.rejectionReason,
            url,
          });
    await this.sender.send({ to: mail.to, ...rendered });
  }

  async sendMissingCheckoutReminder(mail: MissingCheckoutReminderMail): Promise<void> {
    const rendered = renderMail('missing-checkout-reminder', mail.language, {
      employee: mail.employeeName,
      date: mail.workDate,
      url: `${this.config.webUrl}/attendance`,
    });
    await this.sender.send({ to: mail.to, ...rendered });
  }

  async sendLeaveSubmitted(mail: LeaveSubmittedMail): Promise<void> {
    const rendered = renderMail('leave-submitted', mail.language, {
      employee: mail.employeeName,
      code: mail.employeeCode,
      leave: describeLeave(mail.language, mail),
      reason: mail.reason,
      url: `${this.config.webUrl}/approvals/leave`,
    });
    await this.sender.send({ to: mail.to, ...rendered });
  }

  async sendLeaveDecided(mail: LeaveDecidedMail): Promise<void> {
    const url = `${this.config.webUrl}/leave`;
    const leave = describeLeave(mail.language, mail);
    const rendered =
      mail.rejectionReason === null
        ? renderMail('leave-approved', mail.language, { leave, url })
        : renderMail('leave-rejected', mail.language, {
            leave,
            reason: mail.rejectionReason,
            url,
          });
    await this.sender.send({ to: mail.to, ...rendered });
  }
}

function describeLeave(language: MailLanguage, request: LeaveMailRequest): string {
  const formatDate = (day: string) => {
    const [year, month, dayOfMonth] = day.split('-');
    return language === 'VI' ? `${dayOfMonth}/${month}/${year}` : day;
  };
  const days = language === 'VI' ? request.days.replace('.', ',') : request.days;
  const oneDay = request.startDate === request.endDate;
  return translate(language, `email.common.${oneDay ? 'leavePeriodOneDay' : 'leavePeriod'}`, {
    type: request.leaveTypeName,
    start: formatDate(request.startDate),
    end: formatDate(request.endDate),
    days,
  });
}
