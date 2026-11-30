import type { ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';

export type SetupStepState = 'done' | 'now' | 'next';

export interface SetupRailProps {
  /** For assistive technology: "Setup steps". */
  label: string;
  steps: readonly { label: string; state: SetupStepState }[];
  /** Said after a finished step's name, for assistive technology: "done". */
  doneLabel: string;
  /** Said after the current step's name: "current step". */
  nowLabel: string;
}

/** The setup shell's rail: a bar for each step in order, filled when done and tinted while current, its name under it. */
export function SetupRail({ label, steps, doneLabel, nowLabel }: SetupRailProps) {
  return (
    <ol className="ws-console-rail" aria-label={label}>
      {steps.map((step) => (
        <li key={step.label} data-state={step.state} aria-current={step.state === 'now' ? 'step' : undefined}>
          <span className="ws-console-rail__bar" aria-hidden="true" />
          <span className="ws-console-rail__label">
            {step.label}
            {step.state === 'done' ? <span className="ws-flow-hidden">, {doneLabel}</span> : step.state === 'now' ? <span className="ws-flow-hidden">, {nowLabel}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export interface SetupStepListProps {
  steps: readonly { title: string; time: string; detail: ReactNode; state?: SetupStepState }[];
}

/** The steps a setup will take, in one card, numbered and joined by a line, with how long each takes and what it does. */
export function SetupStepList({ steps }: SetupStepListProps) {
  return (
    <div className="ws-console-steps-card">
      <ol className="ws-console-steps">
        {steps.map((step, index) => (
          <li key={step.title}>
            <span className="ws-console-steps__track" aria-hidden="true">
              <span className="ws-console-steps__dot" data-state={step.state ?? 'next'}>
                {step.state === 'done' ? <FlowIcon name="check" /> : index + 1}
              </span>
              {index < steps.length - 1 ? <span className="ws-console-steps__line" /> : null}
            </span>
            <span className="ws-console-steps__text">
              <span className="ws-console-steps__head">
                <span className="ws-console-steps__title">{step.title}</span>
                <span className="ws-console-steps__time">{step.time}</span>
              </span>
              <span className="ws-console-steps__detail">{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
