import { fireEvent, screen } from '@testing-library/react';
import { apiFetch } from '../src/api';
import { QuizPage } from '../src/pages/QuizPage';
import { renderScreen, routeApi } from '../test/helpers';

jest.mock('../src/api', () => ({ apiFetch: jest.fn() }));

const apiFetchMock = apiFetch as unknown as jest.Mock;

const submission = (id: string, name: string) => ({
  id,
  answers_json: { problem: 'Չի միանում', acType: 'Պատի' },
  contact_info: { name, phone: '+37491000000' },
  created_at: '2026-01-01T00:00:00Z'
});

describe('QuizPage', () => {
  beforeEach(() => apiFetchMock.mockReset());

  test('shows who answered, how to reach them and what they chose', async () => {
    routeApi(apiFetchMock, {
      'GET /api/quiz-submissions': { ok: true, quiz_submissions: [submission('q1', 'Արամ')], total: 1, limit: 50, offset: 0 }
    });
    renderScreen(<QuizPage />);

    expect(await screen.findByText('Արամ')).toBeInTheDocument();
    expect(screen.getByText('+37491000000')).toBeInTheDocument();
    expect(screen.getByText('Չի միանում')).toBeInTheDocument();
    expect(screen.getByText('Պատի')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Показать ещё' })).not.toBeInTheDocument();
  });

  test('an answer without contact details still shows', async () => {
    routeApi(apiFetchMock, {
      'GET /api/quiz-submissions': {
        ok: true,
        quiz_submissions: [{ ...submission('q1', ''), contact_info: {} }],
        total: 1,
        limit: 50,
        offset: 0
      }
    });
    renderScreen(<QuizPage />);
    expect(await screen.findByText('Չի միանում')).toBeInTheDocument();
  });

  test('older answers load on request', async () => {
    routeApi(apiFetchMock, {
      'GET /api/quiz-submissions': { ok: true, quiz_submissions: [submission('q1', 'Արամ')], total: 2, limit: 1, offset: 0 },
      'GET /api/quiz-submissions?offset=1': { ok: true, quiz_submissions: [submission('q2', 'Անի')], total: 2, limit: 1, offset: 1 }
    });
    renderScreen(<QuizPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Показать ещё' }));
    expect(await screen.findByText('Անի')).toBeInTheDocument();
    expect(screen.getByText('Արամ')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Показать ещё' })).not.toBeInTheDocument();
  });

  test('a failed load shows a plain message', async () => {
    routeApi(apiFetchMock, { 'GET /api/quiz-submissions': { ok: false, error: { message: 'Internal Server Error', status: 500 } } });
    renderScreen(<QuizPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить данные');
  });
});
