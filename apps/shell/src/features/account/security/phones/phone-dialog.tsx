import { useMutation, useQuery } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import { isConfirmRequired } from '@yahel/auth';
import { AccountDialog, FlowButton, FlowNotice, FlowSearchSelect, FlowStep, FlowTextField } from '@yahel/ui';
import type { FlowSearchSelectItem } from '@yahel/ui';
import { useMemo, useState } from 'react';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText } from '../page';
import { countriesQuery } from '../queries';
import { browserRegion, displayNumber, internationalNumber, isTooMany, phoneCountries, phoneNumberProblem } from '../security';
import { phoneDialogMessages as d } from './messages';

export interface PhoneDialogProps {
  onClose: () => void;
  /** The first step's title: "Add a phone number", "Add recovery phone". */
  title: string;
  intro: string;
  /** Under the number: "Charges from your network may apply." */
  note: string;
  /** After "Make sure … is the number you want to save." */
  confirmText: string;
  /** Saves the number, in E.164. */
  save: (phone: string) => Promise<unknown>;
  /** Saved: the number as it was written, to say so. */
  onSaved: (shown: string) => void | Promise<void>;
  /** The server wants "Confirm it's you" first, or again; the number is typed again on the way back. */
  onConfirmAgain: (refusal: unknown) => void;
  /** The page's own words for a refusal of the number itself, such as one already on the list. */
  refusalOf?: (error: unknown) => string | null;
}

const isNumberRefused = (error: unknown) => isApiError(error) && (error.status === 400 || error.status === 422);

/**
 * The one phone dialog of Security and sign-in (boards 17 and 73 to 75): the country from a searchable flag list, the
 * browser's own region first, then the number; then "Confirm your phone number", and Save. Mount it only while it is
 * open, so each opening starts empty. The number is held here, never in the query cache.
 */
export function PhoneDialog({ onClose, title, intro, note, confirmText, save, onSaved, onConfirmAgain, refusalOf }: PhoneDialogProps) {
  const { api, locale } = useSecurity();
  const countries = useQuery(countriesQuery(api));
  const reader = locale ?? globalThis.navigator?.language;
  const region = useMemo(
    () => (countries.data ? browserRegion(countries.data, { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, language: globalThis.navigator?.language }) : null),
    [countries.data],
  );
  const listed = useMemo(() => phoneCountries(countries.data ?? [], reader ?? 'en', region), [countries.data, reader, region]);
  const items = useMemo<FlowSearchSelectItem[]>(
    () => listed.map((country) => ({ id: country.iso, label: country.name, leading: country.flag, detail: country.dial, display: country.dial, textValue: `${country.name} ${country.iso} ${country.dial}` })),
    [listed],
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const iso = chosen ?? region ?? '';
  const country = listed.find((one) => one.iso === iso);
  const [national, setNational] = useState('');
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [tried, setTried] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const problem = phoneNumberProblem(country?.dial, national);
  const shown = country ? displayNumber(country.dial, national) : national;
  const saving = useMutation({
    gcTime: 0,
    mutationFn: () => save(internationalNumber(country?.dial ?? '', national)),
    onSuccess: () => onSaved(shown),
    onError: (error) => {
      if (isConfirmRequired(error)) return onConfirmAgain(error);
      const own = refusalOf?.(error) ?? (isNumberRefused(error) ? d.badNumber : null);
      if (!own) return;
      saving.reset();
      setRefusal(own);
      setStep('enter');
    },
  });

  const edit = (next: () => void) => {
    next();
    setRefusal(null);
  };
  const numberError = refusal ?? (tried && problem === 'number' ? d.badNumber : undefined);

  if (step === 'confirm')
    return (
      // Each step is its own dialog, so Save is a new press, never the second half of a double press on Next.
      <AccountDialog
        key="confirm"
        isOpen
        onClose={onClose}
        tone="primary"
        title={d.confirmTitle}
        closeLabel={m.close}
        confirmLabel={d.save}
        pendingLabel={d.saving}
        isPending={saving.isPending}
        error={saving.isError && !isConfirmRequired(saving.error) ? failureText(saving.error, isTooMany) : null}
        retryLabel={m.tryAgain}
        onConfirm={() => saving.mutate()}
        secondary={
          <FlowButton variant="quiet" isDisabled={saving.isPending} onPress={() => (saving.reset(), setStep('enter'))}>
            {d.back}
          </FlowButton>
        }
      >
        <p>
          {d.makeSure} <b>{shown}</b> {d.isTheNumber} {confirmText}
        </p>
      </AccountDialog>
    );
  return (
    <AccountDialog
      key="enter"
      isOpen
      onClose={onClose}
      tone="primary"
      title={title}
      closeLabel={m.close}
      cancelLabel={m.cancel}
      confirmLabel={d.next}
      onConfirm={() => {
        setTried(true);
        if (!problem && !refusal) setStep('confirm');
      }}
      fields={
        <>
          <FlowStep.Row layout="phone">
            {countries.isError && !countries.data ? (
              <FlowNotice tone="danger" actions={<FlowButton variant="quiet" size="small" onPress={() => void countries.refetch()}>{m.tryAgain}</FlowButton>}>
                {d.countriesFailed}
              </FlowNotice>
            ) : (
              <FlowSearchSelect
                label={d.country}
                items={items}
                value={iso}
                onChange={(picked) => edit(() => setChosen(picked))}
                placeholder={d.chooseCountry}
                searchLabel={d.searchCountries}
                searchPlaceholder={d.searchCountries}
                emptyText={d.noCountries}
                error={tried && problem === 'country' ? d.noCountry : undefined}
                isDisabled={!countries.data}
                isSensitive
              />
            )}
            <FlowTextField
              label={d.number}
              name="tel-national"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder={d.numberPlaceholder}
              value={national}
              onChange={(typed) => edit(() => setNational(typed.replace(/[^\d\s().-]/g, '').slice(0, 20)))}
              error={numberError}
              isSensitive
            />
          </FlowStep.Row>
          <p className="ws-acct-note">{note}</p>
        </>
      }
    >
      <p>{intro}</p>
    </AccountDialog>
  );
}
