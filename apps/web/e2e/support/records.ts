import type { Locator, Page } from '@playwright/test';

export function getRecord(page: Page, isMobile: boolean, text: string): Locator {
  return (isMobile ? page.getByRole('listitem') : page.getByRole('row')).filter({ hasText: text });
}
