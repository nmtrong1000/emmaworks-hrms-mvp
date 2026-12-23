---
phase: 2
status: done
---

# Phase 2: User login

This phase runs by [docs/WORKFLOW.md](../WORKFLOW.md).

## Goal

Today anyone can open the app, and it does not know who is using it. This phase lets users log in with email and password, see only the menu of their role and choose Vietnamese or English. The app and the API now refuse anyone who is not logged in.

## In Scope

- Login and logout with email and password
- Password rules and password change at first login
- Forgotten password, with a code by email
- Sign-out after 30 minutes without activity
- App layout with a menu by role
- Switch between Vietnamese and English
- Role checks on screens and API
- First Admin and HR users, created by hand

## Out of Scope

- Inviting users
- Changing roles
- Deactivating users
- Screens behind the menu items

## Tasks

### Database

None.

### API

- [x] **T-2.01**: Check the role in the user's token on every request. A request to an action the role may not use is refused.
  - Rule: BRD v1.3, v1.4.5, NFR-08 · Depends on: —
- [x] **T-2.02**: Return the email and the role of the logged-in user. The web app uses them to show who is logged in.
  - Rule: BRD v1.3 · Depends on: T-2.01

### Web

- [x] **T-2.03**: Add the login functions: log in, set a new password, reset a forgotten one, log out. The session renews itself while the user works.
  - Rule: BRD v1.3, ADR 0006 · Depends on: T-2.12
- [x] **T-2.04**: Send the user's token with every API request. When the API no longer accepts it, the app opens the login page.
  - Rule: NFR-08 · Depends on: T-2.03
- [x] **T-2.05**: Build the screens "Đăng nhập", "Đặt mật khẩu mới" and "Quên mật khẩu". A wrong login shows one message that does not say whether the email or the password is wrong.
  - Rule: BRD v1.3, NFR-15 · Depends on: T-2.03
- [x] **T-2.06**: Check the login and the role before a screen opens. A user who is not logged in gets the login page; a screen of another role does not open.
  - Rule: BRD v1.4.5 · Depends on: T-2.03
- [x] **T-2.07**: Build the app layout with the side menu, the user's email and role, and the logout button. The menu lists only the screens of the user's role.
  - Rule: BRD v1.4.5 · Depends on: T-2.02, T-2.06
- [x] **T-2.08**: Add the language switch between Vietnamese and English. The app starts in Vietnamese, and the browser keeps the chosen language after logout.
  - Rule: BRD v1.2, NFR-22 · Depends on: T-2.07
- [x] **T-2.09**: Sign the user out after 30 minutes without activity. The login page then says why.
  - Rule: NFR-16 · Depends on: T-2.03

### Infra

- [x] **T-2.10**: Add the user pool with the groups Admin, HR and Employee. It refuses passwords under 8 characters or without upper case, lower case and a number.
  - Rule: ADR 0006, NFR-09, NFR-15 · Depends on: —
- [x] **T-2.11**: Require a valid token on every API request. Only the health check answers without one.
  - Rule: NFR-08 · Depends on: T-2.10
- [x] **T-2.12**: Give the web app the user pool settings of its environment. The staging web app logs in to the staging user pool.
  - Rule: ADR 0006 · Depends on: T-2.10

### Docs

- [x] **T-2.13**: Add the creation of the first Admin and HR users to the deploy runbook. Each gets a temporary password by email.
  - Rule: BRD v1.3 · Depends on: T-2.10

## Acceptance criteria

### AC-2.01

- **Definition**: A user logs in with email and password and lands on the home page; a wrong email or password shows one message that does not say which is wrong.
- **Rule**: BRD v1.3
- **Example**:
  - Given HR user `hr@emmaworks.store` exists, when she logs in with the right password, then the home page opens.
  - Given the same user, when she logs in with a wrong password, then she sees "Email hoặc mật khẩu không đúng." and stays on the login page.
  - Given no user has the email `khong-co@emmaworks.store`, when someone logs in with it, then they see the same message.

### AC-2.02

- **Definition**: At first login with a temporary password, the user must set a new one with at least 8 characters, upper case, lower case and a number.
- **Rule**: BRD v1.3, NFR-15
- **Example**:
  - Given An logged in with a temporary password, when he enters `abc12345` under "Đặt mật khẩu mới", then it is refused with "Ít nhất 8 ký tự, có chữ hoa, chữ thường và số."
  - Given the same, when he enters `Abc12345` twice and clicks "Lưu mật khẩu", then the home page opens.

### AC-2.03

- **Definition**: A user who forgot the password gets a code by email and sets a new password with it.
- **Rule**: BRD v1.3
- **Example**:
  - Given Employee An has an account, when he enters his email under "Quên mật khẩu" and clicks "Gửi mã", then he gets an email with a 6-digit code.
  - Given he has the code, when he enters it with the new password `Newpass1`, then he can log in with `Newpass1`.
  - Given he has the code, when he enters another code, then he sees "Mã xác nhận không đúng." and the password stays the same.

### AC-2.04

- **Definition**: A user who is not logged in sees only the login page; after login they return to the page they opened.
- **Rule**: NFR-08
- **Example**:
  - Given nobody is logged in, when An opens the address of "Nghỉ phép", then the login page opens; after login, "Nghỉ phép" opens.

### AC-2.05

- **Definition**: A user logs out from the top bar and returns to the login page; Back in the browser does not show the app again.
- **Rule**: BRD v1.3
- **Example**:
  - Given Admin is logged in, when Admin clicks "Đăng xuất" and then Back in the browser, then the login page still shows.

### AC-2.06

- **Definition**: A user who does nothing for 30 minutes is signed out and sees why on the login page.
- **Rule**: NFR-16
- **Example**:
  - Given an HR user is logged in and last used the app at 09:00, when it is 09:30, then the login page shows "Bạn đã được đăng xuất sau 30 phút không hoạt động."
  - Given the same user, when she clicks something at 09:20, then she is still logged in at 09:30.

### AC-2.07

- **Definition**: The menu shows only the screens of the user's role, and the layout shows the user's email and role.
- **Rule**: BRD v1.4.5
- **Example**:
  - Given Admin is logged in, when they look at the menu, then it has "Tài khoản", "Cài đặt công ty" and "Nhật ký".
  - Given Employee An is logged in, when he looks at the menu, then it has "Chấm công", "Nghỉ phép" and "Hồ sơ của tôi", and none of the three Admin items.

### AC-2.08

- **Definition**: The app opens in Vietnamese; when the user switches to English, that browser keeps the choice after logout.
- **Rule**: BRD v1.2, NFR-22
- **Example**:
  - Given An opens the app for the first time, when the login page shows, then it is in Vietnamese.
  - Given An switched to English, when he logs out and logs in again in the same browser, then the menu is in English.

## Decisions

- The login, set new password and forgotten password screens are our own screens in the web app. Reason: they follow our design and both languages.
- Forgotten password is in this phase; Cognito sends the code email itself until the app has its own email service. Reason: users can recover access without HR or Admin; 50 emails a day is enough for under 100 users.
- The chosen language is kept in a cookie in the browser. Emails in the recipient's language (NFR-23) need it stored on the account; that is decided with the first email of the app.
- On a developer machine the web app logs in to the staging user pool; automated tests use test tokens and a faked Cognito, so CI needs no secret. Reason: no second user pool to deploy and keep.
- The first Admin and HR users are created with AWS CLI commands in the deploy runbook; Cognito emails each a temporary password. Reason: no personal email in the repo; inviting users comes later.
- Amplify keeps the login tokens in cookies, not in `localStorage`. Reason: the ID token holds the email, and the web review checklist forbids personal data in `localStorage` and `sessionStorage`.
- Amplify is loaded with a dynamic import, outside the initial bundle. Reason: with it the initial bundle was 510 kB, over the 500 kB budget; without it, 358 kB. The budget stays at 500 kB.
- Menu items whose screen is not built yet open an "under construction" page behind their role guard. Reason: the menu by role and the role guards can be checked now; the page is replaced when the screen is built.
- The web app takes the user's role from every renewed token, and logs out a user left without exactly one role. Reason: a role changed in Cognito reaches the menu at the same time as the API (NFR-09).
- Rules on which web and API modules may import each other (`eslint-plugin-boundaries`) are not part of this phase.

## Verification

| AC | Status | Result |
| --- | :---: | --- |
| AC-2.01 | ✅ | The right password opens the home page; a wrong one shows the shared message. |
| AC-2.02 | ✅ | A weak password is refused; a valid one opens the home page. |
| AC-2.03 | ✅ | The code arrives by email and the new password works. |
| AC-2.04 | ✅ | Without login only the login page opens; after login the requested page opens. |
| AC-2.05 | ✅ | Logout opens the login page, and Back does not show the app. |
| AC-2.06 | ✅ | The user is signed out after 30 minutes, and the login page says why. |
| AC-2.07 | ✅ | The user saw the right menu as Admin, HR and Employee. |
| AC-2.08 | ✅ | The app opens in Vietnamese and keeps English after logout. |
