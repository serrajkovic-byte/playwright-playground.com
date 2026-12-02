import { expect, test } from '../../../src/fixtures/test';
import { createUser } from '../../../src/data/factories';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test('AUTH-01 API: Successful user registration returns a token', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.CRITICAL,
  });

  const user = createUser();
  //console.log('Registration request:', {
  // name: `${user.firstName} ${user.lastName}`,
  // email: user.email,
  //});

  const response = await authApi.register(user);

  expect(response.status()).toBe(201);
  const body = await response.json();

  //console.log('Registration response status:', response.status());
  //console.log('Registration response body:', body);

  expect(body).toHaveProperty('token');
  expect(typeof body.token).toBe('string');
  expect(body.token).not.toBe('');

  // Verify that the returned token is valid
  const accountResponse = await authApi.getAccount(body.token);

  expect(accountResponse.ok()).toBeTruthy();
});

test('AUTH-02 API: Duplicate registration is rejected', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();

  const firstResponse = await authApi.register(user);
  expect(firstResponse.status()).toBe(201);

  const duplicateResponse = await authApi.register(user);
  expect(duplicateResponse.status()).toBe(409);
  await expect(duplicateResponse.json()).resolves.toMatchObject({
    error: 'An account with this email already exists.',
    code: 'EMAIL_TAKEN',
  });
});

test('AUTH-03 API: Missing full name is rejected', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const invalidResponse = await authApi.register({
    ...user,
    firstName: '',
    lastName: '',
  });

  expect(invalidResponse.status()).toBe(400);
  await expect(invalidResponse.json()).resolves.toMatchObject({
    error: 'name is required',
  });

  const validResponse = await authApi.register(user);
  expect(validResponse.status()).toBe(201);
});

test('AUTH-03 API: Whitespace-only full name is rejected', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const invalidResponse = await authApi.register({
    ...user,
    firstName: ' ',
    lastName: '',
  });

  expect(invalidResponse.status()).toBe(400);
  await expect(invalidResponse.json()).resolves.toMatchObject({
    error: 'name is required',
  });

  const validResponse = await authApi.register(user);
  expect(validResponse.status()).toBe(201);
});

test('AUTH-03 API: Missing email is rejected', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const invalidResponse = await authApi.register({ ...user, email: '' });

  expect(invalidResponse.status()).toBe(400);
  await expect(invalidResponse.json()).resolves.toMatchObject({
    error: 'email must be a valid email address',
  });
});

test('AUTH-03 API: Missing password is rejected', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const invalidResponse = await authApi.register({ ...user, password: '' });

  expect(invalidResponse.status()).toBe(400);
  await expect(invalidResponse.json()).resolves.toMatchObject({
    error: 'password must have at least 8 characters and a number',
  });

  const validResponse = await authApi.register(user);
  expect(validResponse.status()).toBe(201);
});

test('AUTH-03 API: Invalid email format is rejected', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const invalidResponse = await authApi.register({
    ...user,
    email: user.email.replace('@', ''),
  });

  expect(invalidResponse.status()).toBe(400);
  await expect(invalidResponse.json()).resolves.toMatchObject({
    error: 'email must be a valid email address',
  });

  const validResponse = await authApi.register(user);
  expect(validResponse.status()).toBe(201);
});

test('AUTH-03 API: Password shorter than 8 characters is rejected', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const invalidResponse = await authApi.register({
    ...user,
    password: `${user.password.slice(0, 6)}1`,
  });

  expect(invalidResponse.status()).toBe(400);
  await expect(invalidResponse.json()).resolves.toMatchObject({
    error: 'password must have at least 8 characters and a number',
  });

  const validResponse = await authApi.register(user);
  expect(validResponse.status()).toBe(201);
});

test('AUTH-03 API: Password without a number is rejected', async ({ authApi }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const invalidResponse = await authApi.register({
    ...user,
    password: user.password.replace(/\d/g, ''),
  });

  expect(invalidResponse.status()).toBe(400);
  await expect(invalidResponse.json()).resolves.toMatchObject({
    error: 'password must have at least 8 characters and a number',
  });

  const validResponse = await authApi.register(user);
  expect(validResponse.status()).toBe(201);
});
