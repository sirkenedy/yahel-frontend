import { useQuery } from '@tanstack/react-query';
import type { PromptPhone } from '@yahel/api-client';
import { AccountCard, AccountDialog, AccountEmpty, AccountIntro, AccountItem, FlowButton, FlowLink } from '@yahel/ui';
import { useState } from 'react';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { Loaded, SecurityScreen } from '../page';
import { promptPhonesQuery } from '../queries';
import { promptMessages as p } from './messages';

/** The Yahel prompt (boards 64 and 65): the phones that get a prompt to confirm a sign-in, or how to get one. */
export function PromptPage() {
  const { security, account, path } = useSecurity();
  const phones = useQuery(promptPhonesQuery(security, account));
  const [before, strong, after] = p.intro;
  return (
    <SecurityScreen title={p.title} back={path('two-step')}>
      <AccountIntro illustration="prompt">
        <p>
          {before}
          <b>{strong}</b>
          {after}
        </p>
        {phones.data?.length ? <p>{p.stopPrompts}</p> : null}
      </AccountIntro>
      <Loaded query={phones}>{(list) => (list.length ? <PromptPhones phones={list} /> : <NoPhones />)}</Loaded>
    </SecurityScreen>
  );
}

function PromptPhones({ phones }: { phones: readonly PromptPhone[] }) {
  const { path } = useSecurity();
  return (
    <>
      <p>{p.signedIn}</p>
      <AccountCard title={p.devices}>
        {phones.map((phone) => (
          <AccountItem key={phone.id} icon="phone" title={phone.name} />
        ))}
        <FlowLink href={path('devices')} variant="quiet">
          {p.manageDevices}
        </FlowLink>
      </AccountCard>
    </>
  );
}

/** Board 65. The Yahel apps for phones don't exist yet, so "Get the Yahel app" says so rather than leading nowhere. */
function NoPhones() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <AccountEmpty
        icon="phone"
        title={p.noneTitle}
        action={
          <FlowButton variant="quiet" onPress={() => setAsking(true)}>
            {p.getApp}
          </FlowButton>
        }
      >
        {p.noneText}
      </AccountEmpty>
      <AccountDialog isOpen={asking} onClose={() => setAsking(false)} tone="primary" title={p.appTitle} closeLabel={m.close} confirmLabel={m.close} onConfirm={() => setAsking(false)}>
        <p>{p.appText}</p>
      </AccountDialog>
    </>
  );
}
