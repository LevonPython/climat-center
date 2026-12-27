import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ui } from '../components/ui';
import { LANGS, type Localized } from '../contentSchemas/types';
import { dateLocales } from '../lib/dates';
import { errorText, request, send } from '../lib/request';

type Booking = {
  id: string;
  user_name: string;
  phone: string;
  service_id: string | null;
  date: string | null;
  time: string | null;
  status: 'new' | 'in_progress' | 'completed' | 'cancelled';
  address: string | null;
  problem_description: string | null;
  work_types: string[] | null;
  source_page: string | null;
  created_at: string;
} & Partial<Localized<'service_title', string | null>>;

type BookingList = { bookings: Booking[]; total: number; limit: number; offset: number };

function serviceTitle(booking: Booking, language: string): string | null {
  const titles = booking as Record<string, unknown>;
  const title = [language, ...LANGS].map((lang) => titles[`service_title_${lang}`]).find(Boolean);
  return typeof title === 'string' ? title : null;
}

function wantedTime(booking: Booking, language: string): string {
  const day = booking.date ? new Date(`${booking.date}T00:00:00`).toLocaleDateString(dateLocales(language)) : null;
  return [day, booking.time?.slice(0, 5)].filter(Boolean).join(', ');
}

export function BookingsPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [status, setStatus] = useState<'all' | Booking['status']>('new');

  const bookingsQ = useInfiniteQuery({
    queryKey: ['bookings', status],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => request<BookingList>(`/api/bookings?status=${status}${pageParam ? `&offset=${pageParam}` : ''}`),
    getNextPageParam: (last) => (last.offset + last.bookings.length < last.total ? last.offset + last.limit : undefined)
  });

  const updateStatusM = useMutation({
    mutationFn: (p: { id: string; status: Booking['status'] }) => send('PUT', `/api/bookings/${p.id}/status`, { status: p.status }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['bookings'] });
    }
  });

  if (bookingsQ.isLoading) return <div className="text-sm text-slate-600">{t('common.loading')}</div>;
  if (!bookingsQ.data) return <div role="alert" className={ui.error}>{errorText(t, bookingsQ.error, 'common.loadError')}</div>;

  const bookings = bookingsQ.data.pages.flatMap((page) => page.bookings);
  const total = bookingsQ.data.pages[bookingsQ.data.pages.length - 1].total;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-slate-600">{t('bookings.total')}: {total}</div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">{t('bookings.status')}</span>
          <select
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value as any)}
          >
            <option value="all">{t('bookings.statusAll')}</option>
            <option value="new">{t('bookings.statusNew')}</option>
            <option value="in_progress">{t('bookings.statusInProgress')}</option>
            <option value="completed">{t('bookings.statusCompleted')}</option>
            <option value="cancelled">{t('bookings.statusCancelled')}</option>
          </select>
        </div>
      </div>

      {updateStatusM.isError ? <div role="alert" className={ui.error}>{errorText(t, updateStatusM.error, 'bookings.statusError')}</div> : null}

      <div className="overflow-auto rounded-2xl border border-slate-200 bg-white">
        <table className="min-w-[1100px] w-full text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.date')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.client')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.phone')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.status')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.work')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.wanted')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.address')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.comment')}</th>
              <th className="text-left font-semibold px-4 py-3">{t('bookings.fromPage')}</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id} className="border-t border-slate-200">
                <td className="px-4 py-3 whitespace-nowrap">
                  {new Date(b.created_at).toLocaleString(dateLocales(i18n.language))}
                </td>
                <td className="px-4 py-3">{b.user_name}</td>
                <td className="px-4 py-3 whitespace-nowrap">{b.phone}</td>
                <td className="px-4 py-3">
                  <select
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    value={b.status}
                    onChange={(e) => updateStatusM.mutate({ id: b.id, status: e.target.value as any })}
                    disabled={updateStatusM.isPending}
                  >
                    <option value="new">{t('bookings.statusNew')}</option>
                    <option value="in_progress">{t('bookings.statusInProgress')}</option>
                    <option value="completed">{t('bookings.statusCompleted')}</option>
                    <option value="cancelled">{t('bookings.statusCancelled')}</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  {[serviceTitle(b, i18n.language), ...(b.work_types || []).map((work) => t(`bookings.workTypes.${work}`))].filter(Boolean).join(', ') || '—'}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{wantedTime(b, i18n.language) || '—'}</td>
                <td className="px-4 py-3">{b.address || '—'}</td>
                <td className="px-4 py-3">{b.problem_description || '—'}</td>
                <td className="min-w-36 px-4 py-3 break-all">{b.source_page || '—'}</td>
              </tr>
            ))}
            {bookings.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-slate-600">
                  {t('bookings.empty')}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {bookingsQ.hasNextPage ? (
        <button type="button" className={`${ui.secondary} justify-self-start`} disabled={bookingsQ.isFetchingNextPage} onClick={() => bookingsQ.fetchNextPage()}>
          {bookingsQ.isFetchingNextPage ? t('common.loading') : t('common.loadMore')}
        </button>
      ) : null}
    </div>
  );
}

