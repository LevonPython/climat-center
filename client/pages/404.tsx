import type { GetStaticProps } from 'next';
import { useTranslation } from 'next-i18next';
import Link from 'next/link';
import { Layout } from '../components/Layout';
import { ISR_SECONDS, loadCommonPropsSafely } from '../lib/site';

export default function NotFoundPage() {
  const { t } = useTranslation('common');
  return (
    <Layout title={t('notFound.title')} hasOwnAddress={false}>
      <div className="py-10 text-center">
        <h1 className="mb-4 text-[160%] font-medium uppercase">{t('notFound.title')}</h1>
        <p className="mb-6">{t('notFound.text')}</p>
        <Link href="/" className="inline-block min-h-11 rounded-full bg-brand px-6 py-3 font-medium text-white no-underline hover:opacity-90">
          {t('notFound.home')}
        </Link>
      </div>
    </Layout>
  );
}

export const getStaticProps: GetStaticProps = async ({ locale }) => ({
  props: await loadCommonPropsSafely(locale || 'hy'),
  revalidate: ISR_SECONDS
});
