import { Severity } from 'allure-js-commons';
import { createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test('AUTH-08 API: Password is never returned in authentication responses', async ({
  authApi,
}) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Password handling',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationResponse = await authApi.register(user);
  expect(registrationResponse.status()).toBe(201);
  const registrationBody = await registrationResponse.json();

  const loginResponse = await authApi.login(user.email, user.password);
  expect(loginResponse.status()).toBe(200);
  const loginBody = await loginResponse.json();

  const accountResponse = await authApi.getAccount(loginBody.token);
  expect(accountResponse.status()).toBe(200);
  const accountBody = await accountResponse.json();

  const failedLoginResponse = await authApi.login(user.email, `${user.password}wrong`);
  expect(failedLoginResponse.status()).toBe(401);
  const failedLoginBody = await failedLoginResponse.json();

  const unknownUser = createUser();
  const unknownEmailResponse = await authApi.login(unknownUser.email, unknownUser.password);
  expect(unknownEmailResponse.status()).toBe(401);
  const unknownEmailBody = await unknownEmailResponse.json();

  for (const body of [
    registrationBody,
    loginBody,
    accountBody,
    failedLoginBody,
    unknownEmailBody,
  ]) {
    const serializedBody = JSON.stringify(body);
    expect(serializedBody).not.toMatch(/"(?:password(?:[_-]?hash)?|hashed[_-]?password)"\s*:/i);
    expect(serializedBody.includes(user.password)).toBe(false);
    expect(serializedBody.includes(unknownUser.password)).toBe(false);
  }
});
