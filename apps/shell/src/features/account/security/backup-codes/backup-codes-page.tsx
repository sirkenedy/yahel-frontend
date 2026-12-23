import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { NewBackupCodes, SecuritySummary } from '@yahel/api-client';
import { AccountCard, AccountDialog, AccountIntro, AccountItem, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import { useState } from 'react';
import { say } from '../../toasts';
import { useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { Loaded, SecurityScreen, failureText } from '../page';
import { securityKey, summaryQuery } from '../queries';
import { isTooMany, momentOf } from '../security';
import { backupCodesMessages as b } from './messages';
import { NewCodes } from './new-codes';

/** Backup codes (boards 77 to 79): how many are left and when they were made, new codes shown once, and deleting them. */
export function BackupCodesPage() {
  const { security, account, path } = useSecurity();
  const summary = useQuery(summaryQuery(security, account));
  const [refocus, setRefocus] = useState(0);
  return (
    <SecurityScreen title={b.title} back={path('two-step')} focusKey={refocus}>
      <Loaded query={summary}>{(data) => <BackupCodes summary={data} onGone={() => setRefocus((count) => count + 1)} />}</Loaded>
    </SecurityScreen>
  );
}

/** `onGone`: the control that had focus went away, so the page's title takes it. */
function BackupCodes({ summary, onGone }: { summary: SecuritySummary; onGone: () => void }) {
  const { security, account, locale } = useSecurity();
  const queryClient = useQueryClient();
  // The codes just made, held by the page only: never read into the cache, and gone with the page.
  const [shown, setShown] = useState<readonly string[] | null>(null);
  const [dialog, setDialog] = useState<'new' | 'delete' | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
  const secondStep = summary.twoStep.on;

  const make = useGuardedChange<undefined, NewBackupCodes>({
    change: 'backup-codes',
    secondStep,
    run: () => security.backupCodes.regenerate(),
    onSuccess: ({ backupCodes }) => {
      const before = queryClient.getQueryData(summaryQuery(security, account).queryKey)?.backupCodes;
      make.reset();
      setShown(backupCodes);
      setDialog(null);
      say(before?.createdAt || before?.left ? b.renewed : b.made);
      if (!before?.createdAt) onGone();
      void refresh();
    },
  });
  const remove = useGuardedChange({
    change: 'backup-codes-remove',
    secondStep,
    run: () => security.backupCodes.remove(),
    onSuccess: async () => {
      setDialog(null);
      setShown(null);
      await refresh();
      say(b.deleted);
      onGone();
    },
  });

  const { left, createdAt } = summary.backupCodes;
  const has = shown !== null || createdAt !== null || left > 0;
  const open = (which: 'new' | 'delete') => {
    make.reset();
    remove.reset();
    setDialog(which);
  };
  const close = () => setDialog(null);
  const failure = failureText(make.error ?? remove.error, isTooMany);
  return (
    <>
      <AccountIntro illustration={has ? undefined : 'codes'}>
        <p>{b.intro}</p>
        {has ? null : (
          <div>
            <FlowButton variant="quiet" icon="plus" isPending={make.isPending} pendingLabel={b.getting} onPress={() => make.send(undefined)}>
              {b.get}
            </FlowButton>
          </div>
        )}
      </AccountIntro>
      {!dialog && failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
      {has ? (
        <AccountCard title={b.yours}>
          <AccountItem
            title={b.left(shown && !createdAt ? shown.length : left)}
            detail={createdAt ? b.created(momentOf(createdAt, new Date(), locale, b.justNow)) : b.created(b.justNow)}
            action={
              <>
                <FlowButton variant="round" aria-label={b.getNew} onPress={() => open('new')}>
                  <FlowIcon name="reset" />
                </FlowButton>
                <FlowButton variant="round" aria-label={b.delete} onPress={() => open('delete')}>
                  <FlowIcon name="trash" />
                </FlowButton>
              </>
            }
          />
          {shown ? <NewCodes codes={shown} /> : <p className="ws-acct-note">{b.notShown}</p>}
        </AccountCard>
      ) : null}
      <AccountDialog
        isOpen={dialog === 'new'}
        onClose={close}
        tone="primary"
        title={b.newTitle}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={b.getNew}
        pendingLabel={b.getting}
        isPending={make.isPending}
        error={failureText(make.error, isTooMany)}
        retryLabel={m.tryAgain}
        onConfirm={() => make.send(undefined)}
      >
        <p>{b.newText}</p>
      </AccountDialog>
      <AccountDialog
        isOpen={dialog === 'delete'}
        onClose={close}
        title={b.deleteTitle}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={b.deleteConfirm}
        pendingLabel={b.deleting}
        isPending={remove.isPending}
        error={failureText(remove.error, isTooMany)}
        retryLabel={m.tryAgain}
        onConfirm={() => remove.send(undefined)}
      >
        <p>{b.deleteText}</p>
      </AccountDialog>
    </>
  );
}
