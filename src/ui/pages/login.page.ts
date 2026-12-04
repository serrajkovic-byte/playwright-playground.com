import { BasePage } from './base.page';

export class LoginPage extends BasePage {
  async open(): Promise<void> {
    await this.goto('/shop/sign-in');
  }

  async login(email: string, password: string): Promise<void> {
    await this.page.getByRole('textbox', { name: 'Email' }).fill(email);
    await this.page.getByRole('textbox', { name: 'Password' }).fill(password);
    await this.page.getByRole('button', { name: 'Sign in' }).click();
  }

  async logout(): Promise<void> {
    await this.signOutButton.click();
  }

  welcomeMessage(firstName: string) {
    return this.page.getByText(`Hi, ${firstName}`);
  }

  get alert() {
    return this.page.getByRole('alert');
  }

  get signOutButton() {
    return this.page.getByRole('button', { name: 'Sign out' });
  }
}
