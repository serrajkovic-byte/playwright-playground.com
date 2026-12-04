import { Severity } from 'allure-js-commons';
import { createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test('AUTH-06 API: Valid token returns the authenticated account', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Account',
    severity: Severity.CRITICAL,
  });

  const user = createUser();
  const registrationResponse = await authApi.register(user);
  expect(registrationResponse.status()).toBe(201);
  const registrationBody = await registrationResponse.json();

  const accountResponse = await authApi.getAccount(registrationBody.token);
  expect(accountResponse.status()).toBe(200);
  await expect(accountResponse.json()).resolves.toMatchObject({
    email: user.email,
    name: `${user.firstName} ${user.lastName}`,
  });
});

test('AUTH-06 API: Missing token is unauthorized', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Account',
    severity: Severity.NORMAL,
  });

  const accountResponse = await authApi.getAccount();

  expect(accountResponse.status()).toBe(401);
  await expect(accountResponse.json()).resolves.toMatchObject({
    error: 'Missing or invalid bearer token',
  });
});

test('AUTH-06 API: Empty token is unauthorized', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Account',
    severity: Severity.NORMAL,
  });

  const accountResponse = await authApi.getAccount('');

  expect(accountResponse.status()).toBe(401);
  await expect(accountResponse.json()).resolves.toMatchObject({
    error: 'Missing or invalid bearer token',
  });
});

test('AUTH-06 API: Invalid token is unauthorized', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Account',
    severity: Severity.NORMAL,
  });

  const accountResponse = await authApi.getAccount('invalid-token');

  expect(accountResponse.status()).toBe(401);
  await expect(accountResponse.json()).resolves.toMatchObject({
    error: 'Missing or invalid bearer token',
  });
});

test('AUTH-06 API: Each token returns its own user account', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Account',
    severity: Severity.NORMAL,
  });

  const userA = createUser();
  const userB = createUser();
  const registrationA = await authApi.register(userA);
  const registrationB = await authApi.register(userB);
  expect(registrationA.status()).toBe(201);
  expect(registrationB.status()).toBe(201);
  const bodyA = await registrationA.json();
  const bodyB = await registrationB.json();

  const accountA = await authApi.getAccount(bodyA.token);
  const accountB = await authApi.getAccount(bodyB.token);
  expect(accountA.status()).toBe(200);
  expect(accountB.status()).toBe(200);

  await expect(accountA.json()).resolves.toMatchObject({
    email: userA.email,
    name: `${userA.firstName} ${userA.lastName}`,
  });
  await expect(accountB.json()).resolves.toMatchObject({
    email: userB.email,
    name: `${userB.firstName} ${userB.lastName}`,
  });
});
