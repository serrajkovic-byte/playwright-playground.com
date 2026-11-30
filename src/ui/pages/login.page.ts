import { BasePage } from './base.page';

export class LoginPage extends BasePage {
  async goto(): Promise<void> {
    await super.goto('/shop/sign-in');
  }

  async login(email: string, password: string): Promise<void> {
    await this.page.getByRole('textbox', { name: 'Email' }).fill(email);
    await this.page.getByRole('textbox', { name: 'Password' }).fill(password);
    await this.page.getByRole('button', { name: 'Sign in' }).click();
  }

  welcomeMessage(firstName: string) {
    return this.page.getByText(`Hi, ${firstName}`);
  }
}
