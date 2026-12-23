import { FlowIcon, FlowLinkCard, FlowStep } from '@yahel/ui';
import type { FlowIconName } from '@yahel/ui';
import { useConfirmFlow } from '../confirm-flow';
import type { ConfirmWay } from '../machine';
import { confirmMessages as m } from '../messages';
import { StepFrame } from './step-frame';

const icons: Record<ConfirmWay, FlowIconName> = { passkey: 'passkey', password: 'key', totp: 'qr', sms: 'phone-message', backupCode: 'codes' };

/** Board 14, "Try another way": only the ways set up, in the design's order, then help. */
export function ChooseStep() {
  const { state, meta } = useConfirmFlow();
  const detailOf = (way: ConfirmWay) => (way === 'password' ? m.ways.password.detail(state.email) : way === 'sms' ? m.ways.sms.detail(state.smsTo ?? '') : m.ways[way].detail());

  return (
    <StepFrame title={m.chooseTitle} lede={m.chooseLede}>
      <FlowStep.Body>
        <div className="ws-flow-choices">
          {state.ways.map((way) => (
            <FlowLinkCard key={way} href={meta.hrefOfWay(way)} icon={<FlowIcon name={icons[way]} />} title={m.ways[way].title}>
              {detailOf(way)}
            </FlowLinkCard>
          ))}
          {meta.helpHref ? (
            <FlowLinkCard href={meta.helpHref} icon={<FlowIcon name="help" />} title={m.helpTitle}>
              {m.helpDetail}
            </FlowLinkCard>
          ) : null}
        </div>
      </FlowStep.Body>
    </StepFrame>
  );
}
