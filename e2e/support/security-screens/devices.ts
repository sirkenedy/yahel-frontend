import type { Page } from '@playwright/test';
import { credentials } from '../api';
import type { MockApiOptions } from '../api';
import { boardEvents } from '../security-api';
import type { MockEvent } from '../security-api';
import { openSecurity, passConfirm } from '../security';
import type { SecurityScreen } from '../security';
import { boardAccount } from './overview';

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

/** Board 29's event: a passkey added on this Mac a few minutes ago, not opened yet. */
export const passkeyEvent: MockEvent = { id: 'ev-passkey', kind: 'passkey_added', createdAt: minutesAgo(5), clientId: 'client-macbook', isNew: true, state: 'open', ref: 'passkey', added: 'passkey-1' };
/** Board 31's event: a 2-Step phone added on this Mac, already confirmed. */
export const phoneEvent: MockEvent = { id: 'ev-phone', kind: 'two_step_phone_added', createdAt: minutesAgo(3), clientId: 'client-macbook', isNew: false, state: 'recognised', ref: 'twoStepPhone' };

/** Amara as the boards draw her, with board 29's and 31's events beside the board's own. */
export const withMoreEvents: MockApiOptions = { ...boardAccount, security: { [credentials.email]: { events: [phoneEvent, passkeyEvent, ...boardEvents()] } } };

/** Amara with nothing left to do: board 24. */
export const allProtected: MockApiOptions = { recoveryEmail: 'a***@mail.example', verifiedPhones: [credentials.email], linkedApps: [], security: { [credentials.email]: { events: [], twoStepOn: true, authenticator: true, backupCodes: 8 } } };

export const openDevice = async (page: Page, clientId: string, options: MockApiOptions = boardAccount) => {
  const api = await openSecurity(page, `devices/${clientId}`, options);
  await page.getByRole('heading', { level: 2, name: 'Browsers, apps and services' }).waitFor();
  return api;
};

export const openPhone = async (page: Page, step?: string, clientId = 'client-iphone') => {
  const api = await openSecurity(page, `find/${clientId}`, boardAccount);
  await page.getByRole('button', { name: /Check recent security activity/ }).waitFor();
  if (step) await page.getByRole('button', { name: step }).click();
  return api;
};

export const openCheckup = async (page: Page, section?: string, options: MockApiOptions = boardAccount) => {
  const api = await openSecurity(page, 'checkup', options);
  await page.getByRole('button', { name: /^Sign-in & recovery/ }).waitFor();
  if (section) await page.getByRole('button', { name: new RegExp(`^${section}`) }).click();
  return api;
};

export const devicesScreens: SecurityScreen[] = [
  { board: '20-checkup', name: 'security: checkup', open: (page) => openCheckup(page).then(() => undefined) },
  { board: '21-checkup-devices', name: 'security: checkup, your devices', open: (page) => openCheckup(page, 'Your devices').then(() => undefined) },
  { board: '22-checkup-activity', name: 'security: checkup, recent activity', open: (page) => openCheckup(page, 'Recent security activity').then(() => undefined) },
  { board: '23-checkup-apps', name: 'security: checkup, linked apps', open: (page) => openCheckup(page, 'Your linked apps').then(() => undefined) },
  { board: '24-checkup-done', name: 'security: checkup, no issues found', open: (page) => openSecurity(page, 'checkup', allProtected).then(() => page.getByRole('heading', { level: 1, name: 'No issues found' }).waitFor()) },
  { board: '25-activity', name: 'security: recent activity', open: (page) => openSecurity(page, 'activity', withMoreEvents).then(() => page.getByRole('link', { name: /New sign-in on Windows PC/ }).waitFor()) },
  {
    board: '26-activity-unfamiliar',
    name: 'security: see unfamiliar activity',
    open: async (page) => {
      await openSecurity(page, 'activity', withMoreEvents);
      await page.getByRole('button', { name: 'See unfamiliar activity?' }).click();
      await page.getByRole('alertdialog', { name: 'See something you don’t recognise?' }).waitFor();
    },
  },
  { board: '27-event', name: 'security: event, new sign-in', open: (page) => openSecurity(page, 'activity/ev-windows', boardAccount).then(() => page.getByText('Do you recognise this activity?').waitFor()) },
  {
    board: '28-event-not-me',
    name: 'security: event, not me',
    open: async (page) => {
      await openSecurity(page, 'activity/ev-windows', boardAccount);
      await page.getByRole('button', { name: 'No, secure account' }).click();
      await page.getByRole('alertdialog', { name: 'Let’s secure your account' }).waitFor();
    },
  },
  { board: '29-event-passkey', name: 'security: event, new passkey', open: (page) => openSecurity(page, 'activity/ev-passkey', withMoreEvents).then(() => page.getByText('Do you recognise this activity?').waitFor()) },
  {
    board: '30-event-secure',
    name: 'security: event, secure your account',
    open: async (page) => {
      await openSecurity(page, 'activity/ev-passkey', withMoreEvents);
      await page.getByRole('button', { name: 'No, secure account' }).click();
      await page.getByRole('alertdialog', { name: 'Let’s secure your account' }).waitFor();
    },
  },
  { board: '31-event-confirmed', name: 'security: event, confirmed', open: (page) => openSecurity(page, 'activity/ev-phone', withMoreEvents).then(() => page.getByText('You confirmed this was you. Thanks for checking.').waitFor()) },
  { board: '36-devices', name: 'security: your devices', open: (page) => openSecurity(page, 'devices', boardAccount).then(() => page.getByRole('link', { name: /^Galaxy A12/ }).waitFor()) },
  { board: '37-device', name: 'security: a device, was this you', open: (page) => openDevice(page, 'client-windows').then(() => undefined) },
  { board: '38-session', name: 'security: a device with several sessions', open: (page) => openDevice(page, 'client-iphone').then(() => undefined) },
  {
    board: '39-not-me',
    name: 'security: a device, not me',
    open: async (page) => {
      await openDevice(page, 'client-windows');
      await page.getByRole('button', { name: 'No, secure my account' }).click();
      await page.getByRole('alertdialog', { name: 'Let’s secure your account' }).waitFor();
    },
  },
  { board: '40-find', name: 'security: find your phone', open: (page) => openSecurity(page, 'find', boardAccount).then(() => page.getByRole('link', { name: /^Galaxy A12/ }).waitFor()) },
  { board: '41-find-check', name: 'security: find your phone, check activity', open: (page) => openPhone(page).then(() => undefined) },
  { board: '42-find-lock', name: 'security: find your phone, find and lock', open: (page) => openPhone(page, 'Find and lock your iPhone').then(() => undefined) },
  { board: '43-find-call', name: 'security: find your phone, try calling', open: (page) => openPhone(page, 'Try calling your phone').then(() => undefined) },
  { board: '44-find-out', name: 'security: find your phone, sign out', open: (page) => openPhone(page, 'Sign out on your phone').then(() => undefined) },
  {
    board: '45-find-network',
    name: 'security: find your phone, contact your network',
    open: async (page) => {
      const api = await openPhone(page, 'Sign out on your phone');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await passConfirm(page, api);
      await page.getByText('Signed out of your Yahel Account').waitFor();
      await page.getByRole('button', { name: /Contact your network/ }).click();
    },
  },
];
