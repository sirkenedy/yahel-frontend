import { useQuery } from '@tanstack/react-query';
import { CodeInput, FlowButton, FlowNotice, FlowStep, FlowTextField, FlowWaiting } from '@yahel/ui';
import { useState } from 'react';
import { forField } from '../../../flow/feedback';
import { ResendLink } from '../../../flow/resend-link';
import { useStepField } from '../../../flow/use-step-field';
import { signInMessages as m } from '../messages';
import { secondStepPasskeyQuery } from '../queries';
import type { SecondStepWay } from '../second-step';
import { useSignInFlow } from '../sign-in-flow';
import { StepFrame } from './step-frame';

const CODE_LENGTH = 6;

/** The links to the other ways, in the order they are offered, each in the words that switch to it. */
const switchWords: Record<SecondStepWay, string> = { app: m.useAppCode, text: m.textMeACode, passkey: m.usePasskey, backup: m.useBackupCode };

/**
 * "One more step." (board SignInCode): the authenticator app's code, a code by text, a passkey or a backup code, only
 * those the account has set up. It opens on the app where there is one, else a passkey, else a text.
 */
export function CodeStep() {
  const { state, actions, meta } = useSignInFlow();
  const { ways, first } = state.secondStep;
  const [way, setWay] = useState<SecondStepWay>(first);
  const { code: request, textCode, passkeyCode } = meta.requests;
  const noPasskey = state.secondStep.noPasskey ?? false;
  useQuery({ ...secondStepPasskeyQuery(actions.preparePasskeyAnswer, state.challengeToken), enabled: way === 'passkey' && !noPasskey });
  const typesCode = way === 'backup' || way === 'app' || (way === 'text' && state.textedTo !== null);
  const code = useStepField({
    problemOf: (value) => (way === 'backup' ? (value.trim() === '' ? m.backupRequired : null) : value.length === CODE_LENGTH ? null : m.codeIncomplete),
    onValid: (value) => actions.verifyCode(value.trim(), way === 'text'),
    refusal: forField(request.feedback, 'code'),
  });

  const switchTo = (next: SecondStepWay) => {
    setWay(next);
    code.change('');
    // Asked for by name, a text is sent at once, as the link says.
    if (next === 'text' && state.textedTo === null) actions.sendTextCode();
  };

  const lede = way === 'backup' ? m.backupLede : way === 'passkey' ? m.passkeyCodeLede : way === 'text' ? (state.textedTo ? m.textedLede(state.textedTo) : m.textLede) : m.codeLede;

  return (
    <StepFrame title={m.codeTitle} lede={lede} requests={[request, textCode, passkeyCode]}>
      {typesCode ? (
        <FlowStep.Form onSubmit={code.submit}>
          <FlowStep.Body>
            {way === 'backup' ? (
              <FlowTextField label={m.backupLabel} name="code" autoComplete="off" spellCheck="false" value={code.value} onChange={code.change} error={code.error} inputRef={code.inputRef} isRequired />
            ) : (
              <CodeInput label={m.codeLabel} length={CODE_LENGTH} value={code.value} onChange={code.change} error={code.error} inputRef={code.inputRef} />
            )}
          </FlowStep.Body>
          <FlowStep.Actions>
            <FlowButton type="submit" variant="primary" isPending={request.isPending} pendingLabel={m.verifying}>
              {m.verify}
            </FlowButton>
          </FlowStep.Actions>
        </FlowStep.Form>
      ) : way === 'passkey' ? (
        <>
          <FlowStep.Body>
            {passkeyCode.isPending ? <FlowWaiting title={m.passkeyWaiting}>{m.passkeyWaitingDetail}</FlowWaiting> : null}
            {state.secondStep.passkeyCancelled && !passkeyCode.isPending ? <FlowNotice>{m.passkeyCodeCancelled}</FlowNotice> : null}
          </FlowStep.Body>
          <FlowStep.Actions>
            <FlowButton variant="primary" onPress={actions.answerWithPasskey} isDisabled={passkeyCode.isPending || noPasskey}>
              {m.usePasskeyNow}
            </FlowButton>
          </FlowStep.Actions>
        </>
      ) : (
        <FlowStep.Actions>
          <FlowButton variant="primary" onPress={actions.sendTextCode} isPending={textCode.isPending} pendingLabel={m.sendingText}>
            {m.textMe}
          </FlowButton>
        </FlowStep.Actions>
      )}
      <FlowStep.Links>
        {way === 'text' && state.textedTo ? <ResendLink request={textCode} onPress={actions.sendTextCode} label={m.sendNewText} waitLabel={m.sendNewTextIn} pendingLabel={m.sendingText} /> : null}
        {ways
          .filter((other) => other !== way)
          .map((other) => (
            <FlowButton key={other} variant="link" onPress={() => switchTo(other)} isPending={other === 'text' && textCode.isPending} pendingLabel={m.sendingText}>
              {switchWords[other]}
            </FlowButton>
          ))}
      </FlowStep.Links>
    </StepFrame>
  );
}
