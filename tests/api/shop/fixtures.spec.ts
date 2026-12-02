import { expect, test } from '../../../src/fixtures/test';

test('registered user and isolated cart are available through the API', async ({
  authApi,
  authedUser,
  cartWithItems,
  request,
}) => {
  const account = await authApi.getAccount(authedUser.token);
  await expect(account, 'Reading the registered account failed').toBeOK();
  expect(await account.json()).toEqual(expect.objectContaining({ email: authedUser.user.email }));

  const cart = await request.get('/api/shop/cart', {
    headers: { 'X-Shop-Cart': cartWithItems.cartId },
  });
  await expect(cart, 'Reading the isolated cart failed').toBeOK();
  expect(await cart.json()).toEqual(
    expect.objectContaining({ id: cartWithItems.cartId, itemCount: 1 }),
  );
});
