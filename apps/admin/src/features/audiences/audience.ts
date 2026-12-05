import type { TargetAudience, TargetAudienceApp } from '@yahel/api-client';
import { appWords } from './messages';

/** The apps in the order the pages list them. */
export const audienceApps = Object.keys(appWords) as TargetAudienceApp[];

/** The apps whose sharing suggests the audience, in the pages' order. */
export const appsOf = (audience: TargetAudience): TargetAudienceApp[] => audienceApps.filter((app) => audience.usedIn.includes(app));

/** The default audience first, then the rest as the server lists them. */
export const inListOrder = (audiences: readonly TargetAudience[]) => [...audiences].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
