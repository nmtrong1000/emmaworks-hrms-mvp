import { MAIL_TEMPLATES, listPlaceholders, renderMail } from './mail-templates';

const VALUES = {
  role: 'Nhân viên',
  email: 'an@emmaworks.store',
  password: 'Ab3<script>',
  days: 7,
  url: 'https://hrms.example/login',
};

describe('renderMail', () => {
  it('fills the invitation in Vietnamese, as HTML and as text', () => {
    const mail = renderMail('invitation', 'VI', VALUES);

    expect(mail.subject).toBe('Lời mời sử dụng Emmaworks HRMS');
    expect(mail.html).toContain('<html lang="vi">');
    expect(mail.html).toContain('vai trò Nhân viên');
    expect(mail.html).toContain('href="https://hrms.example/login"');
    expect(mail.text).toContain('Mật khẩu tạm: Ab3<script>');
    expect(mail.text).toContain('Đăng nhập: https://hrms.example/login');
  });

  it('escapes values in HTML', () => {
    const mail = renderMail('invitation', 'EN', VALUES);

    expect(mail.html).toContain('Ab3&lt;script&gt;');
    expect(mail.html).not.toContain('<script>');
  });

  it.each(
    MAIL_TEMPLATES.flatMap(
      (template) =>
        [
          [template, 'VI'],
          [template, 'EN'],
        ] as const,
    ),
  )('leaves no placeholder in %s (%s)', (template, language) => {
    const mail = renderMail(template, language, VALUES);

    expect(mail.html).not.toMatch(/\{\{\s*\w+\s*\}\}/);
    expect(mail.text).not.toMatch(/\{\{\s*\w+\s*\}\}/);
  });

  it.each(MAIL_TEMPLATES)('%s.html and %s.txt use the same placeholders', (template) => {
    const html = listPlaceholders(`${template}.html`).filter(
      // Only the HTML document has a language and a title.
      (name) => name !== 'lang' && name !== 'subject',
    );

    expect(listPlaceholders(`${template}.txt`)).toEqual(html);
  });
});
