import { MAIL_TEMPLATES, listPlaceholders, renderMail } from './mail-templates';

const VALUES = {
  role: 'Nhân viên',
  email: 'an@emmaworks.store',
  password: 'Ab3<script>',
  days: 7,
  url: 'https://hrms.example/login',
  employee: 'Nguyễn Văn An',
  code: 'NV001',
  fields: 'Số CCCD, Ngân hàng',
  reason: 'Số CCCD sai',
  leave: 'Nghỉ phép năm, 10/08/2027 – 11/08/2027 (2 ngày)',
};

describe('renderMail', () => {
  describe('given the invitation values of An, an employee, with a password that holds HTML', () => {
    it('when the invitation is made in Vietnamese, then it is filled as HTML and as text', () => {
      const mail = renderMail('invitation', 'VI', VALUES);

      expect(mail.subject).toBe('Lời mời sử dụng Emmaworks HRMS');
      expect(mail.html).toContain('<html lang="vi">');
      expect(mail.html).toContain('vai trò Nhân viên');
      expect(mail.html).toContain('href="https://hrms.example/login"');
      expect(mail.text).toContain('Mật khẩu tạm: Ab3<script>');
      expect(mail.text).toContain('Đăng nhập: https://hrms.example/login');
    });

    it('when a value holds HTML, then it is escaped in the HTML', () => {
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
    )('when %s is made in %s, then no placeholder is left', (template, language) => {
      const mail = renderMail(template, language, VALUES);

      expect(mail.html).not.toMatch(/\{\{\s*\w+\s*\}\}/);
      expect(mail.text).not.toMatch(/\{\{\s*\w+\s*\}\}/);
    });

    it.each(MAIL_TEMPLATES)(
      'when %s.html and %s.txt are read, then they use the same placeholders',
      (template) => {
        const html = listPlaceholders(`${template}.html`).filter(
          // Only the HTML document has a language and a title.
          (name) => name !== 'lang' && name !== 'subject',
        );

        const text = listPlaceholders(`${template}.txt`);

        expect(text).toEqual(html);
      },
    );

    it('when HR is told in Vietnamese that a profile change was sent, then the email is filled', () => {
      const mail = renderMail('profile-change-submitted', 'VI', VALUES);

      expect(mail.subject).toBe('Yêu cầu thay đổi hồ sơ của Nguyễn Văn An');
      expect(mail.text).toContain('Thông tin cần thay đổi: Số CCCD, Ngân hàng');
    });

    it('when the employee is told in English that a profile change was rejected, then the email is filled', () => {
      const mail = renderMail('profile-change-rejected', 'EN', VALUES);

      expect(mail.subject).toBe('Your profile change request was rejected');
      expect(mail.text).toContain('Reason: Số CCCD sai');
    });
  });
});
