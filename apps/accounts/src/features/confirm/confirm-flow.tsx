import { useQuery } from '@tanstack/react-query';
import type { ClientAccount, Profile } from '@yahel/api-client';
import type { ConfirmChange } from '@yahel/auth';
import type { FlowDirection } from '@yahel/ui';
import { createContext, use, useCallback } from 'react';
import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import type { ScreenFacts } from '../../flow/step-frame';
import { requestStatus as status } from '../../flow/use-flow-request';
import type { FlowRequest } from '../../flow/use-flow-request';
import { useStepTravel } from '../../flow/use-step-travel';
import { hostOf, shellAddressOf } from './addresses';
import type { ConfirmField, ConfirmNext } from './feedback';
import { backOf, directionOf, stepOf, waysOf } from './machine';
import type { ConfirmFacts, ConfirmStep, ConfirmWay } from './machine';
import { passkeyChallengeQuery } from './queries';
import { useConfirmRequests } from './requests';
import type { ConfirmRequests } from './requests';
import type { ConfirmSession } from './challenge-entry';

export interface ConfirmFlowValue {
  state: {
    step: ConfirmStep;
    /** The change the person is about to make, or `null` when the shell named none this app knows. */
    change: ConfirmChange | null;
    /** The account's address: this browser's own record of it, else the masked one the challenge gives. */
    email: string;
    account: ClientAccount | null;
    profile: Profile | null;
    /** The ways set up that can be used here, in the design's order. */
    ways: ConfirmWay[];
    passkeyOnThisDevice: boolean;
    /** The masked number a text goes to, when one can. */
    smsTo: string | null;
    /** The masked number a code was texted to, once one has been. */
    textedTo: string | null;
    passkeyCancelled: boolean;
    /** Where an answered challenge goes back to, and its host, for "Returning to …". */
    returnTo: { address: string; host: string };
  };
  actions: {
    /** Must be called from a press handler: the browser shows the passkey prompt only for a user action. */
    startPasskey: () => void;
    checkPassword: (password: string) => void;
    checkAuthenticatorCode: (code: string) => void;
    sendTextCode: () => void;
    resendTextCode: () => void;
    checkTextCode: (code: string) => void;
    checkBackupCode: (code: string) => void;
    /** Goes back to Yahel Account, where the change continues. */
    returnNow: () => void;
    /** Resets the password through sign-in's recovery, where offered. */
    forgotPassword: (() => void) | null;
  };
  meta: {
    direction: FlowDirection;
    backHref: string | null;
    hrefOf: (step: ConfirmStep) => string;
    hrefOfWay: (way: ConfirmWay) => string;
    /** "Get help": the sign-in help step where it is offered, else the help pages, else nothing. */
    helpHref: string | null;
    requests: Record<keyof ConfirmRequests, FlowRequest<ConfirmField, ConfirmNext>>;
    screens: ScreenFacts;
  };
}

export const ConfirmFlowContext = createContext<ConfirmFlowValue | null>(null);

export const useConfirmFlow = () => {
  const value = use(ConfirmFlowContext);
  if (!value) throw new Error('"Confirm it’s you" steps must be rendered inside <ConfirmFlowProvider>.');
  return value;
};

export interface ConfirmFlowProviderProps {
  step: ConfirmStep;
  flow: ConfirmSession;
  facts: ConfirmFacts;
  /** The masked address and the number a text goes to, from the challenge. */
  challenge: { email: string; smsTo: string | null };
  account: ClientAccount | null;
  profile: Profile | null;
  change: ConfirmChange | null;
  navigate: (step: ConfirmStep, options?: { replace?: boolean }) => void;
  /** Yahel Account's home for this account: where Cancel leads, and the origin an answered challenge goes back to. */
  accountHome: string;
  /** Where Back from the first step leads: the address the shell sent the person from, once checked. */
  cancelTo: string;
  /** Sends the browser to an address in Yahel Account. Kept the same across renders. */
  go: (address: string) => void;
  /** "Get help": where it leads, if anywhere. */
  helpHref: string | null;
  forgotPassword: (() => void) | null;
  screens: ScreenFacts;
  children: ReactNode;
}

/** Gives the "Confirm it's you" steps one thing to read: `{ state, actions, meta }`. Steps know nothing of the API or the router. */
export function ConfirmFlowProvider({ step, flow, facts, challenge, account, profile, change, navigate, accountHome, cancelTo, go, helpHref, forgotPassword, screens, children }: ConfirmFlowProviderProps) {
  const { returnPath } = useStore(flow.store);
  const travel = useStepTravel(step, directionOf);
  const requests = useConfirmRequests({ visit: travel.visit, flow, navigate });
  useQuery({ ...passkeyChallengeQuery(flow), enabled: step === 'passkey' });

  const address = shellAddressOf(returnPath, accountHome) ?? accountHome;
  // Kept the same across renders, so the verified step's automatic return isn't put off by each one.
  const returnNow = useCallback(() => go(address), [go, address]);
  const back = backOf(step, facts);
  const hrefOf = (to: ConfirmStep) => `/challenge?step=${to}`;

  const value: ConfirmFlowValue = {
    state: {
      step,
      change,
      email: account?.email ?? challenge.email,
      account,
      profile,
      ways: waysOf(facts),
      passkeyOnThisDevice: facts.passkeyOnThisDevice,
      smsTo: challenge.smsTo,
      textedTo: requests.sendText.outcome ?? null,
      passkeyCancelled: requests.passkey.outcome === 'cancelled',
      returnTo: { address, host: hostOf(address) },
    },
    actions: {
      startPasskey: () => void requests.passkey.start(),
      checkPassword: requests.password.start,
      checkAuthenticatorCode: requests.authenticator.start,
      sendTextCode: () => void requests.sendText.start(),
      resendTextCode: () => void requests.resendText.start(),
      checkTextCode: requests.textCode.start,
      checkBackupCode: requests.backupCode.start,
      returnNow,
      forgotPassword,
    },
    meta: {
      direction: travel.direction,
      backHref: back === 'leave' ? cancelTo : back ? hrefOf(back) : null,
      hrefOf,
      hrefOfWay: (way) => hrefOf(stepOf(way)),
      helpHref,
      requests: {
        password: status(requests.password),
        passkey: status(requests.passkey, requests.passkey.start),
        authenticator: status(requests.authenticator),
        textCode: status(requests.textCode),
        backupCode: status(requests.backupCode),
        sendText: status(requests.sendText, requests.sendText.start),
        resendText: status(requests.resendText, requests.resendText.start),
      },
      screens,
    },
  };

  return <ConfirmFlowContext value={value}>{children}</ConfirmFlowContext>;
}
