import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { TargetAudience } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { ConsolePage, FlowButton, FlowIcon, FlowLink, FlowNotice } from '@yahel/ui';
import type { ConsoleCrumb, FlowIconName } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { AudienceFields, AudienceNote, AudiencePreview, useNameTaken } from './audience-fields';
import type { AudienceDraft } from './audience-fields';
import { useRefreshAudiences } from './audience-dialogs';
import { failureOf, isNameTaken } from './failures';
import { audiencesMessages } from './messages';
import './audiences.css';

const m = audiencesMessages;
const blank: AudienceDraft = { name: '', description: '' };

export interface CreateAudiencePageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

/** Creating a target audience: its name and description, then the two steps before people see it. */
export function CreateAudiencePage({ session, tenantId, organisation, slot, crumbs, crumbsLabel }: CreateAudiencePageProps) {
  const [draft, setDraft] = useState<AudienceDraft>(blank);
  const [made, setMade] = useState<TargetAudience | null>(null);
  const refresh = useRefreshAudiences(tenantId);
  const taken = useNameTaken(session, tenantId, draft.name);
  const create = useMutation({
    mutationFn: () => session.admin.tenants.audiences.create({ name: draft.name.trim(), ...(draft.description.trim() ? { description: draft.description.trim() } : {}) }),
    onSuccess: async (audience) => {
      setMade(audience);
      await refresh();
    },
  });
  const listHref = `/u/${slot}/audiences`;
  const page = { back: { href: listHref, label: m.back }, crumbs: [...crumbs, { label: m.form.crumb }], crumbsLabel };

  if (made)
    return (
      <AudienceCreated
        {...page}
        audience={made}
        organisation={organisation}
        slot={slot}
        onAgain={() => {
          setDraft(blank);
          setMade(null);
          create.reset();
        }}
      />
    );

  const nameTaken = taken || isNameTaken(create.error);
  return (
    <ConsolePage {...page} title={m.form.title} lede={m.form.lede} ledeLook="prose">
      <div className="aud-create">
        <div className="aud-card aud-form">
          <AudienceNote>{m.form.visible(organisation)}</AudienceNote>
          <AudienceFields
            draft={draft}
            onChange={(next) => {
              setDraft(next);
              if (create.isError) create.reset();
            }}
            nameError={nameTaken ? m.form.nameTaken(draft.name.trim()) : null}
            isDisabled={create.isPending}
          />
          <AudiencePreview draft={draft} />
        </div>
        {create.isError && !nameTaken ? <FlowNotice tone="danger">{failureOf(create.error, organisation)}</FlowNotice> : null}
        <div className="aud-foot">
          <FlowLink variant="quiet" href={listHref}>
            {m.form.cancel}
          </FlowLink>
          <FlowButton variant="primary" isDisabled={!draft.name.trim() || nameTaken} isPending={create.isPending} pendingLabel={m.form.creating} onPress={() => create.mutate()}>
            {m.form.create}
          </FlowButton>
        </div>
      </div>
    </ConsolePage>
  );
}

interface CreatedProps {
  audience: TargetAudience;
  organisation: string;
  slot: string;
  back: { href: string; label: string };
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  onAgain: () => void;
}

function NextStep({ icon, title, about, slot, audienceId, add }: { icon: FlowIconName; title: string; about: string; slot: string; audienceId: string; add?: boolean }) {
  return (
    <Link className="aud-step" to="/u/$slot/audiences/$audienceId" params={{ slot, audienceId }} search={add ? { add: true } : {}} hash={add ? undefined : 'apps'}>
      <span className="aud-step__icon" aria-hidden="true">
        <FlowIcon name={icon} />
      </span>
      <span className="aud-step__text">
        <span className="aud-step__title">{title}</span>
        <span className="aud-step__about">{about}</span>
      </span>
      <FlowIcon name="forward" />
    </Link>
  );
}

/** The audience is made: what is left before people see it. */
function AudienceCreated({ audience, organisation, slot, back, crumbs, crumbsLabel, onAgain }: CreatedProps) {
  const id = audience._id;
  // The form gave way to this screen without a navigation, so focus moves to its heading as a new page's would.
  useEffect(() => document.getElementById('ws-console-title')?.focus(), []);
  return (
    <ConsolePage
      back={back}
      crumbs={crumbs}
      crumbsLabel={crumbsLabel}
      title={m.done.title(audience.name)}
      lede={audience.description || m.noDescription}
      ledeLook="prose"
      leading={
        <span className="aud-done__mark" aria-hidden="true">
          <FlowIcon name="check" />
        </span>
      }
    >
      <div className="aud-create">
        <section className="aud-card aud-steps" aria-labelledby="aud-steps-title">
          <h2 id="aud-steps-title" className="ws-console-section-title">
            {m.done.steps}
          </h2>
          <p className="aud-steps__lede">{m.done.stepsLede}</p>
          <NextStep icon="person-add" title={m.done.add} about={m.done.addAbout(organisation)} slot={slot} audienceId={id} add />
          <NextStep icon="document" title={m.done.drive} about={m.done.driveAbout} slot={slot} audienceId={id} />
          <NextStep icon="chat" title={m.done.chat} about={m.done.chatAbout} slot={slot} audienceId={id} />
        </section>
        <div className="aud-foot">
          <FlowButton variant="quiet" onPress={onAgain}>
            {m.done.again}
          </FlowButton>
          <FlowLink variant="primary" href={`/u/${slot}/audiences?created=${id}`}>
            {m.done.finish}
          </FlowLink>
        </div>
      </div>
    </ConsolePage>
  );
}
