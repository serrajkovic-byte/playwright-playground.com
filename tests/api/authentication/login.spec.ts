import { createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test('AUTH-04 API: Login with valid credentials returns a valid token', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Login',
    severity: Severity.CRITICAL,
  });

  const user = createUser();
  const registrationResponse = await authApi.register(user);
  expect(registrationResponse.status()).toBe(201);

  const loginResponse = await authApi.login(user.email, user.password);
  expect(loginResponse.status()).toBe(200);

  const body = await loginResponse.json();
  expect(body).toHaveProperty('token');
  expect(typeof body.token).toBe('string');
  expect(body.token).not.toBe('');
  expect(body).toHaveProperty('account');

  const accountResponse = await authApi.getAccount(body.token);
  expect(accountResponse.ok()).toBeTruthy();
});
