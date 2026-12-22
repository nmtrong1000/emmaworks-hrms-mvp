import type { Locator, Page } from '@playwright/test';

/** A row of a table, or its card on a phone. */
export function getRecord(page: Page, isMobile: boolean, text: string): Locator {
  return (isMobile ? page.getByRole('listitem') : page.getByRole('row')).filter({ hasText: text });
}

/** Sets one filter of the first table and applies it; no value leaves the filter empty. */
export async function applyFilter(page: Page, label: string, values: string[]): Promise<void> {
  await page
    .getByRole('button', { name: /^Bộ lọc/ })
    .first()
    .click();
  const panel = page.getByRole('dialog', { name: 'Bộ lọc' });
  await panel.getByRole('combobox', { name: label }).click();
  const options = page.getByRole('listbox').getByRole('option');
  for (const option of await options.all()) {
    const isWanted = values.includes((await option.innerText()).trim());
    const isSelected = (await option.getAttribute('aria-selected')) === 'true';
    if (isWanted !== isSelected) await option.click();
  }
  await page.keyboard.press('Escape');
  await panel.getByRole('button', { name: 'Áp dụng' }).click();
}
