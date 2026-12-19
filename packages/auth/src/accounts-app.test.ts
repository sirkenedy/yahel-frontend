import { describe, expect, it } from 'vitest';
import { accountsAppAddresses } from './accounts-app';

const app = accountsAppAddresses({ accountsUrl: 'https://accounts.yahel.example/', home: 'https://app.yahel.example/' });

describe('accountsAppAddresses', () => {
  it('sends sign-in and adding an account to the accounts app, asking to come back here', () => {
    expect(app.signIn()).toBe('https://accounts.yahel.example/signin?return=https%3A%2F%2Fapp.yahel.example%2F');
    expect(app.addAccount()).toBe('https://accounts.yahel.example/signin/email?return=https%3A%2F%2Fapp.yahel.example%2F');
  });

  it('names a signed-out account by its handle, never its address, and drops a handle of the wrong shape', () => {
    expect(app.signInTo('k7Qd3rLm0pA2bXyZw9TcVe')).toBe('https://accounts.yahel.example/signin?account=k7Qd3rLm0pA2bXyZw9TcVe&return=https%3A%2F%2Fapp.yahel.example%2F');
    expect(app.signInTo('amara@yahel.example')).toBe(app.signIn());
    expect(app.signInTo('short')).toBe(app.signIn());
  });

  it('opens the account area as the account a handle names, with no way back and no handle of the wrong shape', () => {
    expect(app.manage('k7Qd3rLm0pA2bXyZw9TcVe')).toBe('https://accounts.yahel.example/account?account=k7Qd3rLm0pA2bXyZw9TcVe');
    expect(app.manage('amara@yahel.example')).toBe('https://accounts.yahel.example/account');
    expect(app.manage(null)).toBe('https://accounts.yahel.example/account');
  });

  it('asks for an administrator account on every address when Admin is the one asking', () => {
    const admin = accountsAppAddresses({ accountsUrl: 'https://accounts.yahel.example/', home: 'https://admin.yahel.example/', purpose: 'admin' });
    expect(admin.signIn()).toBe('https://accounts.yahel.example/signin?return=https%3A%2F%2Fadmin.yahel.example%2F&for=admin');
    expect(admin.addAccount()).toBe('https://accounts.yahel.example/signin/email?return=https%3A%2F%2Fadmin.yahel.example%2F&for=admin');
    expect(admin.signInTo('k7Qd3rLm0pA2bXyZw9TcVe')).toBe('https://accounts.yahel.example/signin?account=k7Qd3rLm0pA2bXyZw9TcVe&return=https%3A%2F%2Fadmin.yahel.example%2F&for=admin');
  });
});
