import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { SecurityEventDetails } from '@yahel/api-client';
import { AccountEmpty, FlowLink } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { say } from '../../toasts';
import { useSecurity } from '../context';
import { isOwnDevice } from '../devices/device-changes';
import { securityMessages as m } from '../messages';
import { SecurityScreen, failureText } from '../page';
import { eventQuery, securityKey } from '../queries';
import { isTooMany } from '../security';
import { Loading, LoadFailed } from '../states';
import { EventDetail } from './event-detail';
import { eventDeviceOf, eventWording, undoOf } from './events';
import { eventsMessages as e } from './messages';
import { SecureAccountDialog, useSecureAccount } from './secure-account';
import type { SecureSubject } from './secure-account';

const isGone = (error: unknown) => isApiError(error) && error.status === 404;

/** One security event (boards 63 to 67): what happened, where, and "Do you recognise this activity?". */
export function EventPage({ id }: { id: string }) {
  const { security, account, path } = useSecurity();
  const event = useQuery(eventQuery(security, account, id));
  if (event.data) return <Event event={event.data} />;
  return (
    <SecurityScreen title={e.back} back={path('activity')}>
      {event.isPending ? (
        <Loading />
      ) : isGone(event.error) ? (
        <AccountEmpty icon="history" title={e.notFoundTitle} action={<FlowLink href={path('activity')} variant="quiet">{e.backToList}</FlowLink>}>
          {e.notFoundLede}
        </AccountEmpty>
      ) : (
        <LoadFailed onRetry={() => void event.refetch()} />
      )}
    </SecurityScreen>
  );
}

const subjectOf = (event: SecurityEventDetails): Extract<SecureSubject, { kind: 'event' }> => ({ kind: 'event', device: eventDeviceOf(event), name: event.device?.name ?? event.deviceName ?? m.unknownDevice, undo: undoOf(event) });

function Event({ event }: { event: SecurityEventDetails }) {
  const { security, account, path } = useSecurity();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [refocus, setRefocus] = useState(0);
  // Opening the event marked it seen: the list and the menu's count are out of date, and read again when next shown.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: securityKey(account), refetchType: 'none', predicate: (query) => query.queryKey[2] !== 'event' });
  }, [queryClient, account, event.id]);
  const recognise = useMutation({
    mutationFn: () => security.events.recognise(event.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
      say(e.thanks);
      setRefocus((count) => count + 1);
    },
  });
  const secure = useSecureAccount('event', () => subjectOf(event));
  const subject = subjectOf(event);
  const no = () => {
    secure.reset();
    if (subject.device === 'gone') secure.send(event.id);
    else setAsking(true);
  };
  const failure = recognise.error ? (isOwnDevice(recognise.error) ? e.ownDevice : failureText(recognise.error, isTooMany)) : !asking ? secure.failure : null;
  const { heading } = eventWording(event);
  return (
    <SecurityScreen title={heading} back={path('activity')} focusKey={refocus}>
      <EventDetail
        event={event}
        failure={failure}
        answering={recognise.isPending ? 'yes' : secure.isPending && !asking ? 'no' : null}
        onYes={() => !recognise.isPending && recognise.mutate()}
        onNo={no}
      />
      <SecureAccountDialog
        isOpen={asking}
        onClose={() => setAsking(false)}
        subject={subject}
        passwordless={secure.passwordless}
        isPending={secure.isPending}
        error={secure.failure}
        onConfirm={() => secure.send(event.id)}
      />
    </SecurityScreen>
  );
}
