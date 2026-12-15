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

export interface InvitationMail {
  readonly to: string;
  readonly language: MailLanguage;
  readonly role: Role;
  readonly temporaryPassword: string;
  /** Days the temporary password is valid (infra/lib/auth.ts). */
  readonly validDays: number;
}

export interface ProfileChangeSubmittedMail {
  readonly to: string;
  readonly language: MailLanguage;
  readonly employeeName: string;
  readonly employeeCode: string;
  /** Keys of `enums.ProfileChangeField`. */
  readonly fields: readonly string[];
}

export interface ProfileChangeDecidedMail {
  readonly to: string;
  readonly language: MailLanguage;
  /** Null when approved. */
  readonly rejectionReason: string | null;
}

export interface MissingCheckoutReminderMail {
  readonly to: string;
  readonly language: MailLanguage;
  readonly employeeName: string;
  readonly workDate: string;
}

/** A leave request as the email shows it; dates `YYYY-MM-DD`, days as "1.5". */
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
  /** Null when approved. */
  readonly rejectionReason: string | null;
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

/** Emails in the recipient's language (NFR-23), sent through SES. */
@Injectable()
export class MailService {
  constructor(
    private readonly sender: MailSender,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** The invitation to a new user. */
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

  /** A profile change request waits for this HR user. */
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

  /** The decision on the requester's profile change request. */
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

  /** Daily reminder for an employee who checked in but has not checked out. */
  async sendMissingCheckoutReminder(mail: MissingCheckoutReminderMail): Promise<void> {
    const rendered = renderMail('missing-checkout-reminder', mail.language, {
      employee: mail.employeeName,
      date: mail.workDate,
      url: `${this.config.webUrl}/attendance`,
    });
    await this.sender.send({ to: mail.to, ...rendered });
  }

  /** A leave request waits for this HR user. */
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

  /** The decision on the requester's leave request. */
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

/** "Nghỉ phép năm, 10/08/2027 – 11/08/2027 (1,5 ngày)", in the recipient's language. */
function describeLeave(language: MailLanguage, request: LeaveMailRequest): string {
  const date = (day: string) => {
    const [year, month, dayOfMonth] = day.split('-');
    return language === 'VI' ? `${dayOfMonth}/${month}/${year}` : day;
  };
  const days = language === 'VI' ? request.days.replace('.', ',') : request.days;
  const oneDay = request.startDate === request.endDate;
  return translate(language, `email.common.${oneDay ? 'leavePeriodOneDay' : 'leavePeriod'}`, {
    type: request.leaveTypeName,
    start: date(request.startDate),
    end: date(request.endDate),
    days,
  });
}
