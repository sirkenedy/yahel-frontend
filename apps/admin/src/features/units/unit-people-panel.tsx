import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { WorkspaceMember } from '@yahel/api-client';
import { AccountFace, ConsolePanel, ConsolePlaceholder, FlowButton, FlowIcon, FlowLink, FlowNotice, SearchField, SelectBox, StatusTag } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { MovePeople, movedMessage } from '../../shared/move-people';
import type { MovingPerson } from '../../shared/move-people';
import type { Unit } from '../../shared/units';
import { notify } from '../../toast';
import { unitsMessages } from './messages';
import { refreshUnits, unitPeopleQuery } from './queries';
import { isStale, personRefusalOf, refusalOf } from './refusals';
import { UnitPicker } from './unit-picker';
import { kidsOf, totalOf } from './unit-tree';

const m = unitsMessages.people;

/** More people than this and the panel offers a search. */
const SEARCH_FROM = 5;

const nameOf = (member: WorkspaceMember) => member.person?.displayName?.trim() || [member.person?.firstName, member.person?.lastName].filter(Boolean).join(' ') || member.person?.email || '';
const movingOf = (member: WorkspaceMember): MovingPerson => ({ id: member._id, name: nameOf(member), firstName: member.person?.firstName?.trim() || nameOf(member) });

export interface UnitPeoplePanelProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
  units: readonly Unit[];
  unit: Unit;
  /** Opened from "Can't delete": once the unit is empty it offers to delete it. */
  forDelete: boolean;
  onClose: () => void;
  onDelete: () => void;
}

/** Who is directly in a unit, to pick some and move them to another unit through the one move confirmation. */
export function UnitPeoplePanel({ session, tenantId, slot, units, unit, forDelete, onClose, onDelete }: UnitPeoplePanelProps) {
  const queryClient = useQueryClient();
  const list = useInfiniteQuery(unitPeopleQuery(session, tenantId, unit._id));
  const [step, setStep] = useState<'list' | 'pick'>('list');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [to, setTo] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [report, setReport] = useState<{ done: number; total: number; failed: string[] } | null>(null);

  const people = (list.data?.pages ?? []).flatMap((page) => page.items);
  const total = list.data?.pages[0]?.meta.total ?? people.length;
  const needle = q.trim().toLowerCase();
  const shown = people.filter((one) => !needle || nameOf(one).toLowerCase().includes(needle) || (one.person?.email ?? '').toLowerCase().includes(needle));
  const chosen = people.filter((one) => picked.has(one._id));
  const shownPicked = shown.filter((one) => picked.has(one._id)).length;
  const kids = kidsOf(units, unit._id);
  const inSubUnits = Math.max(0, totalOf(unit, units) - total);
  const target = units.find((one) => one._id === to) ?? null;
  const moving = chosen.map(movingOf);
  const who = moving.length === 1 ? moving[0]!.name : m.who(moving.length);

  const move = useMutation({
    mutationFn: (destination: Unit) => session.admin.tenants.members.bulkMove(chosen.map((one) => one._id), destination._id),
    onSuccess: async (result, destination) => {
      const failed = result.failed.map(({ memberId, code }) => {
        const person = people.find((one) => one._id === memberId);
        return m.notMoved(person ? nameOf(person) : memberId, personRefusalOf(code));
      });
      const movedPeople = moving.filter((one) => result.succeeded.includes(one.id));
      if (movedPeople.length) notify(movedMessage(movedPeople, destination));
      setReport(failed.length ? { done: result.succeeded.length, total: chosen.length, failed } : null);
      setConfirming(false);
      setPicked(new Set());
      setTo(null);
      setStep('list');
      await refreshUnits(queryClient, tenantId);
    },
    onError: (failure) => {
      notify(refusalOf(failure, 'people'), 'danger');
      setConfirming(false);
      if (isStale(failure, 'people')) void refreshUnits(queryClient, tenantId);
    },
  });

  const pickAll = () => setPicked(shownPicked === shown.length ? new Set() : new Set(shown.map((one) => one._id)));
  const toggle = (id: string, on: boolean) =>
    setPicked((before) => {
      const next = new Set(before);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const actions =
    step === 'pick' ? (
      <>
        <FlowButton variant="quiet" onPress={() => setStep('list')}>
          {unitsMessages.back}
        </FlowButton>
        <FlowButton variant="primary" isDisabled={!target} onPress={() => setConfirming(true)}>
          {unitsMessages.continue}
        </FlowButton>
      </>
    ) : picked.size ? (
      <>
        <FlowButton variant="round" aria-label={m.clear} onPress={() => setPicked(new Set())}>
          <FlowIcon name="close" />
        </FlowButton>
        <span className="units-people__count" aria-live="polite">
          {m.selected(picked.size)}
        </span>
        <FlowButton
          variant="primary"
          onPress={() => {
            setTo(null);
            setStep('pick');
          }}
        >
          {m.moveOut}
        </FlowButton>
      </>
    ) : (
      <>
        <FlowLink variant="quiet" href={`/u/${slot}/users?units=${unit._id}`}>
          {m.openInUsers}
        </FlowLink>
        <FlowButton variant="primary" onPress={onClose}>
          {m.done}
        </FlowButton>
      </>
    );

  const body = () => {
    if (step === 'pick')
      return (
        <UnitPicker
          label={m.pickerLabel}
          units={units}
          selected={to}
          onSelect={setTo}
          current={unit._id}
          why={(one) => (one.isGuest ? unitsMessages.why.onlyGuests : one._id === unit._id ? unitsMessages.why.theyreHere : null)}
        />
      );
    if (!list.data && list.isError)
      return (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.refetch()}>{unitsMessages.tryAgain}</FlowButton>}>
          {m.failed}
        </FlowNotice>
      );
    if (!list.data) return <div role="status" aria-label={m.loading} className="ws-skeleton units-people__loading" />;
    return (
      <>
        {report ? (
          <FlowNotice
            tone="danger"
            title={m.partly(report.done, report.total)}
            actions={
              <FlowButton variant="quiet" size="small" onPress={() => setReport(null)}>
                {m.dismiss}
              </FlowButton>
            }
          >
            <ul className="units-people__failed">
              {report.failed.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </FlowNotice>
        ) : null}
        {people.length ? (
          <>
            <p className="units-note">
              <FlowIcon name="info" />
              <span>{m.explain(unit.name)}</span>
            </p>
            {people.length > SEARCH_FROM ? <SearchField label={m.searchLabel} placeholder={m.searchPlaceholder} value={q} onChange={setQ} /> : null}
            <div className="units-people">
              <div className="units-people__head">
                <SelectBox label={m.selectAll(unit.name)} isSelected={shown.length > 0 && shownPicked === shown.length} isIndeterminate={shownPicked > 0 && shownPicked < shown.length} isDisabled={!shown.length} onChange={pickAll} />
                <span>{m.person}</span>
              </div>
              <ul className="units-people__list" aria-label={m.list(unit.name)}>
                {shown.map((one) => (
                  <li key={one._id} className="units-people__row" data-picked={picked.has(one._id) || undefined}>
                    <SelectBox label={m.select(nameOf(one))} isSelected={picked.has(one._id)} onChange={(on) => toggle(one._id, on)} />
                    <AccountFace name={nameOf(one)} email={one.person?.email ?? ''} avatarUrl={one.person?.photoUrl ?? null} size="small" toneKey={one._id} />
                    <span className="units-people__text" data-sensitive>
                      <FlowLink variant="link" href={`/u/${slot}/users/${one._id}`}>
                        {nameOf(one)}
                      </FlowLink>
                      <span className="units-people__email">{one.person?.email}</span>
                    </span>
                    {one.status !== 'active' ? <StatusTag tone={one.status === 'suspended' ? 'warning' : 'info'}>{m.status[one.status]}</StatusTag> : null}
                  </li>
                ))}
              </ul>
              {!shown.length ? <p className="units-people__none">{m.noMatch(q.trim())}</p> : null}
            </div>
            {list.isFetchNextPageError ? (
              <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.fetchNextPage()}>{unitsMessages.tryAgain}</FlowButton>}>
                {m.moreFailed}
              </FlowNotice>
            ) : list.hasNextPage ? (
              <div className="units-people__more">
                <FlowButton variant="quiet" onPress={() => void list.fetchNextPage()} isPending={list.isFetchingNextPage} pendingLabel={m.loadingMore}>
                  {m.showMore}
                </FlowButton>
              </div>
            ) : null}
          </>
        ) : null}
        {inSubUnits > 0 && kids.length ? (
          <p className="units-note">
            <FlowIcon name="info" />
            <span>{m.subNote(inSubUnits, kids.map((kid) => kid.name))}</span>
          </p>
        ) : null}
        {!people.length ? (
          <ConsolePlaceholder
            icon="people"
            align="center"
            title={m.emptyTitle(unit.name, forDelete)}
            action={
              forDelete && !kids.length ? (
                <FlowButton variant="danger" size="small" onPress={onDelete}>
                  {m.deleteUnit(unit.name)}
                </FlowButton>
              ) : null
            }
          >
            {forDelete ? (kids.length ? <FlowNotice tone="warning">{m.kidsLeft(unit.name, kids.length)}</FlowNotice> : m.emptyCanDelete) : m.emptyBody}
          </ConsolePlaceholder>
        ) : null}
      </>
    );
  };

  return (
    <>
      <ConsolePanel
        isOpen
        onOpenChange={(open) => (open || move.isPending ? undefined : onClose())}
        title={step === 'pick' ? m.pickTitle(who) : m.title(unit.name)}
        lede={step === 'pick' ? m.pickLede : list.data ? m.lede(total) : undefined}
        closeLabel={unitsMessages.close}
        actions={actions}
        actionSize="console"
      >
        {body()}
      </ConsolePanel>
      {target && moving.length ? (
        <MovePeople
          isOpen={confirming}
          people={moving}
          from={[unit]}
          to={target}
          units={units}
          isPending={move.isPending}
          onConfirm={() => (move.isPending ? undefined : move.mutate(target))}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </>
  );
}
