import { BasePage } from './base.page';

export class RegistrationPage extends BasePage {
  async goto(): Promise<void> {
    await super.goto('/shop/register?next=%2Fshop');
  }

  async register(fullName: string, email: string, password: string): Promise<void> {
    await this.page.getByRole('textbox', { name: 'Full name' }).fill(fullName);
    await this.page.getByRole('textbox', { name: 'Email' }).fill(email);
    await this.page.getByRole('textbox', { name: 'Password' }).fill(password);
    await this.page.getByRole('button', { name: 'Create account' }).click();
  }

  async signOut(): Promise<void> {
    await this.page.getByRole('button', { name: 'Sign out' }).click();
  }

  get alert() {
    return this.page.getByRole('alert');
  }

  get signInLink() {
    return this.page.getByRole('link', { name: 'Sign in' });
  }

  welcomeMessage(firstName: string) {
    return this.page.getByText(`Hi, ${firstName}`);
  }
}
