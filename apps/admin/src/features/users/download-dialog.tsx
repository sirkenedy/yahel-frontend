import { Choice, ChoiceGroup, ConsoleDialog, FlowButton, FlowChip, FlowChips, FlowIcon } from '@yahel/ui';
import { useId, useState } from 'react';
import { notify } from '../../toast';
import { downloadMessages as m } from './messages';
import { peopleFile, saveFile } from './people-file';
import type { PeopleFormat, PeopleRow } from './people-file';

export interface DownloadDialogProps {
  isOpen: boolean;
  onClose: () => void;
  organisation: string;
  shown: readonly PeopleRow[];
  picked: readonly PeopleRow[];
}

/** Download the people on screen, or the ones selected, as CSV or JSON. Every field is drawn and off; Yahel Sheets is the board's default and can't download until it exists. */
export function DownloadDialog({ isOpen, onClose, organisation, shown, picked }: DownloadDialogProps) {
  const [who, setWho] = useState<'shown' | 'picked'>(picked.length ? 'picked' : 'shown');
  const [format, setFormat] = useState<PeopleFormat | 'sheets'>('sheets');
  const pickedWhy = useId();
  const fieldsWhy = useId();
  const sheetsWhy = useId();
  const rows = who === 'picked' && picked.length ? picked : shown;

  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={(open) => (open ? undefined : onClose())}
      role="dialog"
      size="lg"
      title={m.title}
      lede={m.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose}>
            {m.cancel}
          </FlowButton>
          <FlowButton
            variant="primary"
            icon="download"
            isDisabled={rows.length === 0 || format === 'sheets'}
            aria-describedby={format === 'sheets' ? sheetsWhy : undefined}
            onPress={() => {
              if (format === 'sheets') return;
              saveFile(`${m.fileName(organisation)}.${format}`, peopleFile(rows, format));
              notify(m.done);
              onClose();
            }}
          >
            {m.download}
          </FlowButton>
        </>
      }
    >
      <div className="ws-console-group">
        <p className="ws-console-section-label" aria-hidden="true">
          {m.who}
        </p>
        <ChoiceGroup label={m.who} value={who} onChange={setWho}>
          <Choice value="shown" detail={m.shownDetail(shown.length)}>
            {m.shown}
          </Choice>
          <Choice value="picked" detail={picked.length ? m.pickedDetail(picked.length) : m.pickedNone} isDisabled={!picked.length} describedBy={picked.length ? undefined : pickedWhy}>
            {m.picked}
          </Choice>
        </ChoiceGroup>
        <span id={pickedWhy} className="ws-flow-hidden">
          {m.pickedNone}
        </span>
      </div>
      <div className="ws-console-group">
        <p className="ws-console-section-label" aria-hidden="true">
          {m.which}
        </p>
        <ChoiceGroup label={m.which} value="screen" onChange={() => undefined}>
          <Choice value="screen" detail={m.onScreenDetail}>
            {m.onScreen}
          </Choice>
          <Choice value="every" detail={m.everyFieldDetail} isDisabled describedBy={fieldsWhy}>
            {m.everyField}
          </Choice>
        </ChoiceGroup>
        <FlowButton variant="link" isDisabled aria-describedby={fieldsWhy}>
          {m.seeFields}
        </FlowButton>
        <span id={fieldsWhy} className="ws-flow-hidden">
          {m.everyFieldWhy}
        </span>
      </div>
      <div className="ws-console-group">
        <FlowChips label={m.format} value={format} onChange={setFormat} layout="segmented">
          <FlowChip value="sheets" describedBy={sheetsWhy}>
            {m.sheets}
          </FlowChip>
          <FlowChip value="csv">{m.csv}</FlowChip>
          <FlowChip value="json">{m.json}</FlowChip>
        </FlowChips>
        <span id={sheetsWhy} className="ws-flow-hidden">
          {m.sheetsWhy}
        </span>
      </div>
      <p className="ws-console-lock">
        <FlowIcon name="lock" />
        {m.never}
      </p>
    </ConsoleDialog>
  );
}
