import { createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { LoginPage } from '../../../src/ui/pages/login.page';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test.use({ storageState: { cookies: [], origins: [] } });

test('AUTH-04: Login with valid credentials displays the signed-in state', async ({
  authApi,
  page,
}) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Login',
    severity: Severity.CRITICAL,
  });

  const user = createUser();
  const registrationResponse = await authApi.register(user);
  expect(registrationResponse.status()).toBe(201);

  const loginPage = new LoginPage(page);
  await loginPage.open();
  await loginPage.login(user.email, user.password);

  await expect(page).toHaveURL(/\/shop\/?$/);
  await expect(loginPage.welcomeMessage(user.firstName)).toBeVisible();

  await page.reload();

  await expect(page).toHaveURL(/\/shop\/?$/);
  await expect(loginPage.welcomeMessage(user.firstName)).toBeVisible();
});

test('AUTH-05: Wrong password displays a generic login error', async ({ authApi, page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Login',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationResponse = await authApi.register(user);
  expect(registrationResponse.status()).toBe(201);

  const loginPage = new LoginPage(page);
  await loginPage.open();
  await loginPage.login(user.email, `${user.password}wrong`);

  await expect(page).toHaveURL(/\/shop\/sign-in/);
  await expect(loginPage.alert).toHaveText('Incorrect email or password.');
  await expect(loginPage.signOutButton).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('qa-shop-token'))).toBeNull();
});

test('AUTH-05: Unknown email displays a generic login error', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Login',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const loginPage = new LoginPage(page);
  await loginPage.open();
  await loginPage.login(user.email, user.password);

  await expect(page).toHaveURL(/\/shop\/sign-in/);
  await expect(loginPage.alert).toHaveText('Incorrect email or password.');
  await expect(loginPage.signOutButton).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('qa-shop-token'))).toBeNull();
});

test('AUTH-07: Logout clears the session and protected pages require sign-in', async ({
  authApi,
  page,
}) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Logout',
    severity: Severity.CRITICAL,
  });

  const user = createUser();
  const registrationResponse = await authApi.register(user);
  expect(registrationResponse.status()).toBe(201);

  const loginPage = new LoginPage(page);
  await loginPage.open();
  await loginPage.login(user.email, user.password);

  await expect(loginPage.welcomeMessage(user.firstName)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('qa-shop-token')))
    .toBeTruthy();

  await loginPage.logout();

  await expect(loginPage.signOutButton).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('qa-shop-token'))).toBeNull();

  await page.reload();

  await expect(loginPage.signOutButton).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('qa-shop-token'))).toBeNull();

  await page.goto('/shop/orders');
  await expect(page).toHaveURL(/\/shop\/sign-in\?next=/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
