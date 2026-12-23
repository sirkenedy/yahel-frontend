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

  it('sends "Confirm it\'s you" to the challenge page with the challenge, the account\'s handle and the change, asking to come back here', () => {
    expect(app.confirm('Zq81-x_Tc3', 'k7Qd3rLm0pA2bXyZw9TcVe', 'password')).toBe('https://accounts.yahel.example/challenge?c=Zq81-x_Tc3&account=k7Qd3rLm0pA2bXyZw9TcVe&do=password&return=https%3A%2F%2Fapp.yahel.example%2F');
  });

  it('asks for an administrator account on every address when Admin is the one asking', () => {
    const admin = accountsAppAddresses({ accountsUrl: 'https://accounts.yahel.example/', home: 'https://admin.yahel.example/', purpose: 'admin' });
    expect(admin.signIn()).toBe('https://accounts.yahel.example/signin?return=https%3A%2F%2Fadmin.yahel.example%2F&for=admin');
    expect(admin.addAccount()).toBe('https://accounts.yahel.example/signin/email?return=https%3A%2F%2Fadmin.yahel.example%2F&for=admin');
    expect(admin.signInTo('k7Qd3rLm0pA2bXyZw9TcVe')).toBe('https://accounts.yahel.example/signin?account=k7Qd3rLm0pA2bXyZw9TcVe&return=https%3A%2F%2Fadmin.yahel.example%2F&for=admin');
  });
});
