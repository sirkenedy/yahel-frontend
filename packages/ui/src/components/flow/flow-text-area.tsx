import { TextArea } from 'react-aria-components';
import { FieldFrame } from './flow-field';
import type { FlowTextFieldProps } from './flow-field';

export interface FlowTextAreaProps extends Omit<FlowTextFieldProps, 'inputRef' | 'suffix' | 'isValid'> {
  /** How many lines it shows; it can be made taller. */
  rows?: number;
}

/** A few lines of text, such as a description, in the flow field's frame: label above, error and help beneath. */
export function FlowTextArea({ rows = 3, placeholder, ...props }: FlowTextAreaProps) {
  return <FieldFrame {...props} control={<TextArea rows={rows} placeholder={placeholder} className="ws-flow-field__input" data-area />} />;
}
