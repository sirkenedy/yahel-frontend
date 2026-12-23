import { useQuery } from '@tanstack/react-query';
import type { DeviceGroup } from '@yahel/api-client';
import { AccountEmpty, AccountGroup, AccountRow, AccountRows, FlowIcon } from '@yahel/ui';
import { useSecurity } from '../context';
import { Loaded, SecurityScreen } from '../page';
import { deviceGroupsQuery } from '../queries';
import { deviceNameOf } from '../devices/devices';
import { phoneWhere, phonesOf } from './find';
import { findMessages as f } from './messages';

/** Find your phone (board 38): the phones and tablets signed in, each opening the steps to find and secure it. */
export function FindPage() {
  const { security, account, path } = useSecurity();
  const groups = useQuery(deviceGroupsQuery(security, account));
  return (
    <SecurityScreen title={f.title} back={path()}>
      <Loaded query={groups}>{(data) => <Phones groups={data} />}</Loaded>
    </SecurityScreen>
  );
}

function Phones({ groups }: { groups: readonly DeviceGroup[] }) {
  const { path, locale } = useSecurity();
  const phones = phonesOf(groups);
  if (!phones.length) return <AccountEmpty icon="phone" title={f.noneTitle}>{f.noneText}</AccountEmpty>;
  const now = new Date();
  return (
    <AccountGroup title={f.pickTitle} lede={f.pickText}>
      <AccountRows label={f.pickTitle}>
        {phones.map((phone) => (
          <AccountRow key={phone.clientId} href={`${path('find')}/${encodeURIComponent(phone.clientId)}`} tile={<FlowIcon name="phone" />} title={deviceNameOf(phone)} detail={phoneWhere(phone, now, locale)} />
        ))}
      </AccountRows>
    </AccountGroup>
  );
}
