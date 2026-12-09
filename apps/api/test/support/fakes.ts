import { randomUUID } from 'node:crypto';
import type { Role } from '@api/common/auth/role';
import {
  FileService,
  LINK_VALID_SECONDS,
  type StoredFile,
  type UploadForm,
} from '@api/common/files/file.service';
import { type Mail, MailSender } from '@api/common/mail/mail.service';
import {
  UserAlreadyExistsError,
  UserDirectory,
} from '@api/modules/administration/adapter/user-directory';

export interface FakeUser {
  sub: string;
  email: string;
  role: Role;
  enabled: boolean;
  /** False once the user has set their own password. */
  invitationPending: boolean;
  temporaryPassword: string;
  /** Times the user's refresh tokens were revoked. */
  signOuts: number;
}

/** Stands in for the Cognito user pool in API tests. */
export class FakeUserDirectory extends UserDirectory {
  readonly users = new Map<string, FakeUser>();
  /** The next call throws this, once. */
  failNext: Error | null = null;

  findByEmail(email: string): FakeUser | undefined {
    return [...this.users.values()].find((user) => user.email === email);
  }

  /** Adds a user that exists in Cognito already, such as the logged-in Admin. */
  addUser(email: string, role: Role, sub: string = randomUUID()): FakeUser {
    const user: FakeUser = {
      sub,
      email,
      role,
      enabled: true,
      invitationPending: false,
      temporaryPassword: '',
      signOuts: 0,
    };
    this.users.set(sub, user);
    return user;
  }

  reset(): void {
    this.users.clear();
    this.failNext = null;
  }

  private throwIfFailing(): void {
    const error = this.failNext;
    if (error !== null) {
      this.failNext = null;
      throw error;
    }
  }

  private getUser(sub: string): FakeUser {
    const user = this.users.get(sub);
    if (user === undefined) {
      throw new Error(`No fake user ${sub}`);
    }
    return user;
  }

  createUser(email: string, temporaryPassword: string, role: Role): Promise<string> {
    this.throwIfFailing();
    if (this.findByEmail(email) !== undefined) {
      return Promise.reject(new UserAlreadyExistsError());
    }
    const user = this.addUser(email, role);
    user.invitationPending = true;
    user.temporaryPassword = temporaryPassword;
    return Promise.resolve(user.sub);
  }

  changeRole(sub: string, _from: Role, to: Role): Promise<void> {
    this.throwIfFailing();
    this.getUser(sub).role = to;
    return Promise.resolve();
  }

  disableUser(sub: string): Promise<void> {
    this.throwIfFailing();
    const user = this.getUser(sub);
    user.enabled = false;
    user.signOuts += 1;
    return Promise.resolve();
  }

  enableUser(sub: string): Promise<void> {
    this.throwIfFailing();
    this.getUser(sub).enabled = true;
    return Promise.resolve();
  }

  changeEmail(sub: string, email: string): Promise<void> {
    this.throwIfFailing();
    this.getUser(sub).email = email;
    return Promise.resolve();
  }

  setTemporaryPassword(sub: string, temporaryPassword: string): Promise<void> {
    this.throwIfFailing();
    this.getUser(sub).temporaryPassword = temporaryPassword;
    return Promise.resolve();
  }

  isInvitationPending(sub: string): Promise<boolean> {
    this.throwIfFailing();
    return Promise.resolve(this.getUser(sub).invitationPending);
  }

  deleteUser(sub: string): Promise<void> {
    this.throwIfFailing();
    this.users.delete(sub);
    return Promise.resolve();
  }
}

/** Keeps sent emails instead of sending them. */
export class FakeMailSender extends MailSender {
  readonly sent: Mail[] = [];
  failNext = false;

  send(mail: Mail): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      return Promise.reject(new Error('SES is down'));
    }
    this.sent.push(mail);
    return Promise.resolve();
  }

  reset(): void {
    this.sent.length = 0;
    this.failNext = false;
  }
}

/** Stands in for S3 in API tests: files are a size and a content type under a key. */
export class FakeFileService extends FileService {
  readonly files = new Map<string, StoredFile>();
  /** Upload forms given out, by key, with the limits S3 would enforce. */
  readonly forms = new Map<string, { contentType: string; maxBytes: number; expiresAt: number }>();

  /** What the browser does with an upload form: S3 refuses a file the form does not allow. */
  upload(key: string, file: StoredFile, now: number = Date.now()): boolean {
    const form = this.forms.get(key);
    if (
      form === undefined ||
      now > form.expiresAt ||
      file.sizeBytes > form.maxBytes ||
      file.contentType !== form.contentType
    ) {
      return false;
    }
    this.files.set(key, file);
    return true;
  }

  /** Folders deleted, in order, to check which profiles needed a call to S3. */
  readonly deletedFolders: string[] = [];

  reset(): void {
    this.files.clear();
    this.forms.clear();
    this.deletedFolders.length = 0;
    this.failNextDelete = false;
  }

  createUploadForm(key: string, contentType: string, maxBytes: number): Promise<UploadForm> {
    this.forms.set(key, {
      contentType,
      maxBytes,
      expiresAt: Date.now() + LINK_VALID_SECONDS * 1000,
    });
    return Promise.resolve({
      url: 'https://documents.s3.ap-southeast-1.amazonaws.com/',
      fields: { key, 'Content-Type': contentType },
    });
  }

  findFile(key: string): Promise<StoredFile | null> {
    return Promise.resolve(this.files.get(key) ?? null);
  }

  moveFile(from: string, to: string): Promise<void> {
    const file = this.files.get(from);
    if (file === undefined) {
      return Promise.reject(new Error(`No fake file ${from}`));
    }
    this.files.set(to, file);
    this.files.delete(from);
    return Promise.resolve();
  }

  createDownloadUrl(key: string, fileName: string): Promise<string> {
    const query = new URLSearchParams({
      'X-Amz-Expires': String(LINK_VALID_SECONDS),
      'response-content-disposition': `attachment; filename="${fileName}"`,
    });
    return Promise.resolve(`https://documents.s3.ap-southeast-1.amazonaws.com/${key}?${query}`);
  }

  /** Makes the next deleteFile fail, as when S3 does not answer. */
  failNextDelete = false;

  deleteFile(key: string): Promise<void> {
    if (this.failNextDelete) {
      this.failNextDelete = false;
      return Promise.reject(new Error('S3 is not available'));
    }
    this.files.delete(key);
    return Promise.resolve();
  }

  deleteFolder(prefix: string): Promise<void> {
    this.deletedFolders.push(prefix);
    for (const key of [...this.files.keys()]) {
      if (key.startsWith(prefix)) {
        this.files.delete(key);
      }
    }
    return Promise.resolve();
  }
}
