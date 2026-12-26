import { fireEvent, screen } from '@testing-library/react';
import { apiFetch } from '../src/api';
import { BookingsPage } from '../src/pages/BookingsPage';
import { renderScreen, routeApi } from '../test/helpers';

jest.mock('../src/api', () => ({ apiFetch: jest.fn() }));

const apiFetchMock = apiFetch as unknown as jest.Mock;

const booking = (overrides: Record<string, unknown>) => ({
  id: 'b1',
  user_name: 'Արամ',
  phone: '+37491000000',
  status: 'new',
  address: null,
  problem_description: null,
  work_types: [],
  source_page: null,
  created_at: '2026-01-01T00:00:00Z',
  ...overrides
});

describe('BookingsPage', () => {
  beforeEach(() => apiFetchMock.mockReset());

  test('shows the requested work and the page a request came from', async () => {
    routeApi(apiFetchMock, {
      'GET /api/bookings?status=new': {
        ok: true,
        bookings: [booking({ work_types: ['repair', 'cleaning'], source_page: '/usluga/remont' })]
      }
    });
    renderScreen(<BookingsPage />);

    expect(await screen.findByText('Ремонт, Чистка')).toBeInTheDocument();
    expect(screen.getByText('/usluga/remont')).toBeInTheDocument();
  });

  test('older bookings without those details still show', async () => {
    routeApi(apiFetchMock, {
      'GET /api/bookings?status=new': { ok: true, bookings: [booking({ work_types: null, source_page: null })] }
    });
    renderScreen(<BookingsPage />);

    expect(await screen.findByText('Արամ')).toBeInTheDocument();
  });

  test('shows the chosen service, day and time', async () => {
    routeApi(apiFetchMock, {
      'GET /api/bookings?status=new': {
        ok: true,
        total: 1,
        limit: 50,
        offset: 0,
        bookings: [booking({ service_title_hy: 'Մաքրում', service_title_ru: 'Чистка кондиционеров', date: '2027-01-15', time: '14:30:00' })]
      }
    });
    renderScreen(<BookingsPage />);

    expect(await screen.findByText('Чистка кондиционеров')).toBeInTheDocument();
    expect(screen.getByText('15.01.2027, 14:30')).toBeInTheDocument();
  });

  test('counts every booking and loads older ones on request', async () => {
    routeApi(apiFetchMock, {
      'GET /api/bookings?status=new': { ok: true, total: 2, limit: 1, offset: 0, bookings: [booking({})] },
      'GET /api/bookings?status=new&offset=1': { ok: true, total: 2, limit: 1, offset: 1, bookings: [booking({ id: 'b2', user_name: 'Անի' })] }
    });
    renderScreen(<BookingsPage />);

    expect(await screen.findByText('Всего: 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Показать ещё' }));
    expect(await screen.findByText('Անի')).toBeInTheDocument();
    expect(screen.getByText('Արամ')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Показать ещё' })).not.toBeInTheDocument();
  });

  test('says so when a status could not be changed', async () => {
    routeApi(apiFetchMock, {
      'GET /api/bookings?status=new': { ok: true, total: 1, limit: 50, offset: 0, bookings: [booking({})] },
      'PUT /api/bookings/b1/status': { ok: false, error: { message: 'Internal Server Error', status: 500 } }
    });
    renderScreen(<BookingsPage />);

    await screen.findByText('Արամ');
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'completed' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось изменить статус');
  });
});
