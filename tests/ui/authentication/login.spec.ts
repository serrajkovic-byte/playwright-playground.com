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
});
