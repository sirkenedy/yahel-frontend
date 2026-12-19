import { createFileRoute } from '@tanstack/react-router';
import { Button, Card } from '@yahel/ui';
import { useState } from 'react';
import { useStore } from 'zustand';
import { ProfileSummary, accountMessages as m } from '../../../features/account/account';
import { labelOf, useCurrentAccount } from '../../../features/account/use-account-menu';

export const Route = createFileRoute('/u/$slot/')({ component: HomePage });

function HomePage() {
  const { session, accountsApp } = Route.useRouteContext();
  const profile = useStore(session.store, (state) => state.profile);
  const { current, standing } = useCurrentAccount(session);
  const handle = useStore(session.store, (state) => state.handle);
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    await session.signOut().catch(() => undefined);
    window.location.assign(accountsApp.signIn());
  };

  if (!profile) return null;
  return (
    <div className="page">
      <h1 className="ws-large-title">{m.homeTitle}</h1>
      <Card className="stack">
        <ProfileSummary profile={profile} tag={standing && labelOf(standing, m.personal)} />
        <div className="row">
          <a href={accountsApp.manage(handle ?? current?.handle)} className="link">
            {m.manage}
          </a>
          <span className="grow" />
          <Button onPress={() => void signOut()} isPending={signingOut} pendingLabel={m.signingOut}>
            {m.signOut}
          </Button>
        </div>
      </Card>
    </div>
  );
}
