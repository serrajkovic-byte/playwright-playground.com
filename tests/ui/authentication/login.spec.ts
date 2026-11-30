import { createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { LoginPage } from '../../../src/ui/pages/login.page';

test.use({ storageState: { cookies: [], origins: [] } });

test('AUTH-04: Login with valid credentials displays the signed-in state', async ({
  authApi,
  page,
}) => {
  const user = createUser();
  const registrationResponse = await authApi.register(user);
  expect(registrationResponse.status()).toBe(201);

  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.login(user.email, user.password);

  await expect(page).toHaveURL(/\/shop\/?$/);
  await expect(loginPage.welcomeMessage(user.firstName)).toBeVisible();
});
