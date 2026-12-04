import type { Locator, Page } from '@playwright/test';

/**
 * One record of a list containing `text`: a table row on wide screens, a card under 600px
 * (src/_page.scss).
 */
export function getRecord(page: Page, isMobile: boolean, text: string): Locator {
  return (isMobile ? page.getByRole('listitem') : page.getByRole('row')).filter({ hasText: text });
}
