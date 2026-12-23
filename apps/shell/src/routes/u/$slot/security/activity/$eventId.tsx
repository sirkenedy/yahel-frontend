import { createFileRoute } from '@tanstack/react-router';
import { EventPage } from '../../../../../features/account/security/events/event-page';

export const Route = createFileRoute('/u/$slot/security/activity/$eventId')({ component: EventRoute });

function EventRoute() {
  const { eventId } = Route.useParams();
  return <EventPage key={eventId} id={eventId} />;
}
