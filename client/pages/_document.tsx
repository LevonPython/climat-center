import { Head, Html, Main, NextScript, type DocumentProps } from 'next/document';
import { textDirection } from '../lib/direction';

export default function Document({ locale }: DocumentProps) {
  return (
    <Html dir={textDirection(locale)}>
      <Head>
        <link rel="icon" href="/favicon.png" type="image/png" sizes="96x96" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
