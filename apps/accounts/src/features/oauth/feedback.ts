import { commonRows, describeFailure, hasCode } from '../../flow/feedback';
import type { Feedback } from '../../flow/feedback';
import { appAccessMessages as m } from './messages';

/** What to tell the person when reading, approving or refusing an app's request fails. */
export function describeAppAccessFailure(error: unknown): Feedback {
  if (hasCode(error, 'OAUTH_REQUEST_EXPIRED')) return { place: 'banner', tone: 'danger', text: m.expired };
  if (hasCode(error, 'OAUTH_ACCESS_BLOCKED')) return { place: 'banner', tone: 'danger', text: m.blockedByAdmin };
  return describeFailure(error, commonRows);
}
