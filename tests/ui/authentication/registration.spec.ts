import { createUser } from '../../../src/data/factories';
import { expect, test } from '../../../src/fixtures/test';
import { RegistrationPage } from '../../../src/ui/pages/registration.page';
import { Severity } from 'allure-js-commons';
import { setAllureLabels } from '../../../src/utils/allure-labels';

test.use({ storageState: { cookies: [], origins: [] } });

test('AUTH-01: Successful UI registration', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.CRITICAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register(`${user.firstName} ${user.lastName}`, user.email, user.password);

  await expect(page).toHaveURL(/\/shop\/?$/);
  await expect(registrationPage.welcomeMessage(user.firstName)).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('qa-shop-token'));
  expect(token).toBeTruthy();

  //comment this line to pause the test and inspect the page state
  //await page.pause();
});

test('AUTH-02: Duplicate UI registration is rejected', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register(`${user.firstName} ${user.lastName}`, user.email, user.password);

  await expect(page).toHaveURL(/\/shop\/?$/);
  await expect(registrationPage.welcomeMessage(user.firstName)).toBeVisible();
  await registrationPage.signOut();
  await expect(registrationPage.signInLink).toBeVisible();

  await registrationPage.open();
  await registrationPage.register(`${user.firstName} ${user.lastName}`, user.email, user.password);

  await expect(registrationPage.alert).toHaveText('An account with this email already exists.');
});

test('AUTH-03: Missing full name is rejected', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register('', user.email, user.password);

  await expect(page).toHaveURL(/\/shop\/register/);
  await expect(registrationPage.alert).toHaveText('Enter your full name.');
});

test('AUTH-03: Whitespace-only full name is rejected', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register('   ', user.email, user.password);

  await expect(page).toHaveURL(/\/shop\/register/);
  await expect(registrationPage.alert).toHaveText('Enter your full name.');
});

test('AUTH-03: Missing email is rejected', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register(`${user.firstName} ${user.lastName}`, '', user.password);

  await expect(page).toHaveURL(/\/shop\/register/);
  await expect(registrationPage.alert).toHaveText('Enter a valid email address.');
});

test('AUTH-03: Missing password is rejected', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register(`${user.firstName} ${user.lastName}`, user.email, '');

  await expect(page).toHaveURL(/\/shop\/register/);
  await expect(registrationPage.alert).toHaveText(
    'Use at least 8 characters for your password, including a number.',
  );
});

test('AUTH-03: Invalid email format is rejected', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register(
    `${user.firstName} ${user.lastName}`,
    user.email.replace('@', ''),
    user.password,
  );

  await expect(page).toHaveURL(/\/shop\/register/);
  await expect(registrationPage.alert).toHaveText('Enter a valid email address.');
});

test('AUTH-03: Password shorter than 8 characters is rejected', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register(
    `${user.firstName} ${user.lastName}`,
    user.email,
    `${user.password.slice(0, 6)}1`,
  );

  await expect(page).toHaveURL(/\/shop\/register/);
  await expect(registrationPage.alert).toHaveText(
    'Use at least 8 characters for your password, including a number.',
  );
});

test('AUTH-03: Password without a number is rejected', async ({ page }) => {
  await setAllureLabels({
    epic: 'Authentication',
    feature: 'Registration',
    severity: Severity.NORMAL,
  });

  const user = createUser();
  const registrationPage = new RegistrationPage(page);

  await registrationPage.open();
  await registrationPage.register(
    `${user.firstName} ${user.lastName}`,
    user.email,
    user.password.replace(/\d/g, ''),
  );

  await expect(page).toHaveURL(/\/shop\/register/);
  await expect(registrationPage.alert).toHaveText(
    'Use at least 8 characters for your password, including a number.',
  );
});
