import type { Locator, Page } from '@playwright/test';

export function listItemByLinkName(page: Page, listName: string, linkName: string): Locator {
  const list = page.getByRole('list', { name: listName });
  return list
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: linkName, exact: true }) });
}
