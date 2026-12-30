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
  invitationPending: boolean;
  temporaryPassword: string;
  signOuts: number;
}

export class FakeUserDirectory extends UserDirectory {
  readonly users = new Map<string, FakeUser>();
  failNext: Error | null = null;

  findByEmail(email: string): FakeUser | undefined {
    return [...this.users.values()].find((user) => user.email === email);
  }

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

export class FakeFileService extends FileService {
  readonly files = new Map<string, StoredFile>();
  readonly contents = new Map<string, Buffer>();
  readonly forms = new Map<string, { contentType: string; maxBytes: number; expiresAt: number }>();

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

  readonly deletedFolders: string[] = [];

  reset(): void {
    this.files.clear();
    this.contents.clear();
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

  saveFile(key: string, contentType: string, content: Buffer): Promise<void> {
    this.contents.set(key, content);
    this.files.set(key, { sizeBytes: content.length, contentType });
    return Promise.resolve();
  }

  readFile(key: string): Promise<Buffer> {
    const content = this.contents.get(key);
    return content === undefined
      ? Promise.reject(new Error(`No content of fake file ${key}`))
      : Promise.resolve(content);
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
    const content = this.contents.get(from);
    if (content !== undefined) {
      this.contents.set(to, content);
      this.contents.delete(from);
    }
    return Promise.resolve();
  }

  createDownloadUrl(key: string, fileName: string): Promise<string> {
    const query = new URLSearchParams({
      'X-Amz-Expires': String(LINK_VALID_SECONDS),
      'response-content-disposition': `attachment; filename="${fileName}"`,
    });
    return Promise.resolve(`https://documents.s3.ap-southeast-1.amazonaws.com/${key}?${query}`);
  }

  async deleteFiles(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      await this.deleteFile(key);
    }
  }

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
