import { AccountPage, FlowLink } from '@yahel/ui';
import { useEffect } from 'react';
import { accountAreaMessages as m } from './area-messages';

/** An address under `/u/<slot>/` that names no page: said inside the account's frame, with a way back. */
export function NotFoundPage({ homeHref }: { homeHref: string }) {
  useEffect(() => {
    document.title = m.pageTitle(m.notFound.title);
  }, []);
  return (
    <AccountPage title={m.notFound.title} lede={m.notFound.lede}>
      <FlowLink href={homeHref}>{m.notFound.back}</FlowLink>
    </AccountPage>
  );
}
