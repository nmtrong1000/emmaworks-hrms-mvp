import { expect, test } from '@playwright/test';

test('the dashboard says Hello and shows the API and the database as up', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('Trang chủ · Emmaworks');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello');
  await expect(page.getByRole('definition').nth(0)).toHaveText('Hoạt động');
  await expect(page.getByRole('definition').nth(1)).toHaveText('Hoạt động');
  await expect(page.getByRole('definition').nth(2)).toHaveText(
    /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/,
  );
});

test('an unknown path opens the dashboard', async ({ page }) => {
  await page.goto('/does-not-exist');

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hello');
});
