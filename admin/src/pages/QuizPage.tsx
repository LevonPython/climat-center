import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ui } from '../components/ui';
import { dateLocales } from '../lib/dates';
import { errorText, request } from '../lib/request';

type QuizSubmission = {
  id: string;
  answers_json: { problem?: string; acType?: string };
  contact_info: { name?: string; phone?: string };
  created_at: string;
};

type QuizList = { quiz_submissions: QuizSubmission[]; total: number; limit: number; offset: number };

export function QuizPage() {
  const { t, i18n } = useTranslation();
  const quizQ = useInfiniteQuery({
    queryKey: ['quiz_submissions'],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => request<QuizList>(`/api/quiz-submissions${pageParam ? `?offset=${pageParam}` : ''}`),
    getNextPageParam: (last) => (last.offset + last.quiz_submissions.length < last.total ? last.offset + last.limit : undefined)
  });

  if (quizQ.isLoading) return <div className="text-sm text-slate-600">{t('common.loading')}</div>;
  if (!quizQ.data) return <div role="alert" className={ui.error}>{errorText(t, quizQ.error, 'common.loadError')}</div>;

  const submissions = quizQ.data.pages.flatMap((page) => page.quiz_submissions);
  const total = quizQ.data.pages[quizQ.data.pages.length - 1].total;

  return (
    <div className="grid gap-4">
      <div className="text-sm text-slate-600">{t('bookings.total')}: {total}</div>

      <div className="overflow-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-[700px] w-full text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.date')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.client')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.phone')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('quiz.problem')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('quiz.acType')}</th>
            </tr>
          </thead>
          <tbody>
            {submissions.map((submission) => (
              <tr key={submission.id} className="border-t border-slate-200">
                <td className="px-4 py-3 whitespace-nowrap">{new Date(submission.created_at).toLocaleString(dateLocales(i18n.language))}</td>
                <td className="px-4 py-3">{submission.contact_info.name || '—'}</td>
                <td className="px-4 py-3 whitespace-nowrap">{submission.contact_info.phone || '—'}</td>
                <td className="px-4 py-3">{submission.answers_json.problem || '—'}</td>
                <td className="px-4 py-3">{submission.answers_json.acType || '—'}</td>
              </tr>
            ))}
            {submissions.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-600">
                  {t('quiz.empty')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {quizQ.hasNextPage ? (
        <button type="button" className={`${ui.secondary} justify-self-start`} disabled={quizQ.isFetchingNextPage} onClick={() => quizQ.fetchNextPage()}>
          {quizQ.isFetchingNextPage ? t('common.loading') : t('common.loadMore')}
        </button>
      ) : null}
    </div>
  );
}
