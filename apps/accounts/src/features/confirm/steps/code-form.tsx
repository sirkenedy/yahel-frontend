import { FlowButton, FlowStep, FlowTextField } from '@yahel/ui';
import { forField } from '../../../flow/feedback';
import type { FlowRequest } from '../../../flow/use-flow-request';
import { useStepField } from '../../../flow/use-step-field';
import type { ConfirmField, ConfirmNext } from '../feedback';
import { confirmMessages as m } from '../messages';

export interface CodeFormProps {
  label: string;
  placeholder?: string;
  /** What is wrong with what was typed, or `null` when it can be sent. */
  problemOf: (value: string) => string | null;
  onValid: (code: string) => void;
  request: FlowRequest<ConfirmField, ConfirmNext>;
}

/** A code to type and "Next": the authenticator's, a texted one or a backup code. A wrong one is told at the field. */
export function CodeForm({ label, placeholder, problemOf, onValid, request }: CodeFormProps) {
  const code = useStepField({ problemOf, onValid: (value) => onValid(value.trim()), refusal: forField(request.feedback, 'code') });
  return (
    <FlowStep.Form onSubmit={code.submit}>
      <FlowStep.Body>
        <FlowTextField label={label} name="code" placeholder={placeholder} inputMode="numeric" autoComplete="one-time-code" spellCheck="false" value={code.value} onChange={code.change} onBlur={code.blur} error={code.error} inputRef={code.inputRef} isRequired />
      </FlowStep.Body>
      <FlowStep.Actions>
        <FlowButton type="submit" variant="primary" isPending={request.isPending} pendingLabel={m.checking}>
          {m.next}
        </FlowButton>
      </FlowStep.Actions>
    </FlowStep.Form>
  );
}

/** Six digits, as the authenticator app and a text give them; spaces are forgiven. */
export const sixDigitProblem = (value: string) => (/^\d{6}$/.test(value.replace(/\s/g, '')) ? null : m.codeIncomplete);
