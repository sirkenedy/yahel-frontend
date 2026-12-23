import { AccountCodes, FlowButton } from '@yahel/ui';
import { useSecurity } from '../context';
import { backupCodesMessages as b } from './messages';

/** Saves the codes as a text file on this device. Nothing is sent anywhere. */
const saveAsText = (name: string, text: string) => {
  const address = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 0);
};

/**
 * Backup codes just made, shown this once: the server keeps them hashed, so they can't be shown again. Printing prints
 * the codes alone (`account.css`, `@media print`).
 */
export function NewCodes({ codes }: { codes: readonly string[] }) {
  const { person } = useSecurity();
  return (
    <>
      <AccountCodes label={b.newCodes} codes={codes} />
      <div className="ws-acct-actions" data-start>
        <FlowButton variant="quiet" icon="printer" onPress={() => window.print()}>
          {b.print}
        </FlowButton>
        <FlowButton variant="quiet" icon="download" onPress={() => saveAsText(b.fileName, b.file(person.email, codes))}>
          {b.download}
        </FlowButton>
      </div>
      <p className="ws-acct-note">{b.shownOnce}</p>
    </>
  );
}
