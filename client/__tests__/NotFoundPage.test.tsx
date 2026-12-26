import { screen } from '@testing-library/react';
import NotFoundPage from '../pages/404';
import { renderWithSite } from '../test/helpers';

jest.mock('next-i18next/serverSideTranslations', () => ({ serverSideTranslations: jest.fn() }));
jest.mock('next-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('next/router', () => ({ useRouter: () => ({ locale: 'hy', asPath: '/404', push: jest.fn() }) }));
jest.mock('next/head', () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => <div data-testid="head">{children}</div> }));

describe('page not found', () => {
  test('keeps the site menu and offers a way home', () => {
    renderWithSite(<NotFoundPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'notFound.title' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'notFound.home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  test('gives search engines no address for it', () => {
    renderWithSite(<NotFoundPage />);
    const head = screen.getByTestId('head');
    expect(head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(head.querySelector('link[rel="alternate"]')).toBeNull();
    expect(head.querySelector('meta[property="og:url"]')).toBeNull();
  });
});
