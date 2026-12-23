import { useConfirmFlow } from '../confirm-flow';
import { confirmMessages as m } from '../messages';
import { CodeForm } from './code-form';
import { StepFrame } from './step-frame';
import { TryAnotherWay } from './try-another-way';

/** Board 18: a backup code. Older codes are longer than eight digits, so only an empty field is refused here. */
export function BackupCodeStep() {
  const { actions, meta } = useConfirmFlow();
  const request = meta.requests.backupCode;
  return (
    <StepFrame title={m.backupTitle} lede={m.backupLede} requests={[request]}>
      <CodeForm label={m.backupLabel} placeholder={m.backupPlaceholder} problemOf={(value) => (value.trim() === '' ? m.backupRequired : null)} onValid={actions.checkBackupCode} request={request} />
      <TryAnotherWay />
    </StepFrame>
  );
}
