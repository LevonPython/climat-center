import { fireEvent, screen } from '@testing-library/react';
import { apiFetch } from '../src/api';
import { clearToken, getToken } from '../src/auth';
import { LoginPage } from '../src/pages/LoginPage';
import { bodyOf, callsTo, renderScreen, routeApi } from '../test/helpers';

jest.mock('../src/api', () => ({ apiFetch: jest.fn() }));

const apiFetchMock = apiFetch as unknown as jest.Mock;
const LOGIN = 'POST /api/auth/login';

function signIn() {
  renderScreen(<LoginPage />, '/login');
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: 'secret123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Войти' }));
}

describe('LoginPage', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    clearToken();
  });

  test('keeps the token after signing in', async () => {
    routeApi(apiFetchMock, { [LOGIN]: { ok: true, token: 'abc' } });
    signIn();

    expect(await screen.findByRole('button', { name: 'Войти' })).toBeEnabled();
    expect(getToken()).toBe('abc');
    expect(bodyOf(callsTo(apiFetchMock, 'POST', '/api/auth/login')[0])).toEqual({ username: 'admin', password: 'secret123' });
  });

  test.each([
    ['a wrong password', { ok: false, error: { message: 'Invalid credentials', status: 401 } }, 'Неверный логин или пароль.'],
    ['too many attempts', { ok: false, error: { message: 'Too many requests', status: 429 } }, 'Слишком много попыток. Попробуйте снова через 15 минут.'],
    ['a server failure', { ok: false, error: { message: 'Internal Server Error', status: 500 } }, 'Ошибка входа']
  ])('says what went wrong after %s', async (_name, response, message) => {
    routeApi(apiFetchMock, { [LOGIN]: response });
    signIn();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  test('a lost connection does not look like a wrong password', async () => {
    apiFetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    signIn();
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось связаться с сервером');
  });
});
