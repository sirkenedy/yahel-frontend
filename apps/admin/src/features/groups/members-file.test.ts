import { describe, expect, it } from 'vitest';
import { csvRows, membersFile, readMembersFile } from './members-file';

describe('members file', () => {
  it('reads addresses and roles, with or without a heading, once each', () => {
    expect(readMembersFile('Member email,Role\r\nAda@North.example,Manager\nkofi@north.example,\nada@north.example,owner\n')).toEqual({
      ok: true,
      members: [
        { email: 'ada@north.example', role: 'manager' },
        { email: 'kofi@north.example', role: 'member' },
      ],
    });
    expect(readMembersFile('ada@north.example;Owner')).toEqual({ ok: true, members: [{ email: 'ada@north.example', role: 'owner' }] });
  });

  it('says which row is wrong', () => {
    expect(readMembersFile('Member email,Role\nada@north.example,Boss')).toEqual({ ok: false, problem: 'Row 2: Role must be Member, Manager or Owner.' });
    expect(readMembersFile('Member email\nnot an address')).toEqual({ ok: false, problem: 'Row 2: this isn’t an email address.' });
    expect(readMembersFile('Member email,Role\n')).toMatchObject({ ok: false });
  });

  it('refuses more than one request can add', () => {
    const many = Array.from({ length: 201 }, (_, index) => `p${index}@north.example`).join('\n');
    expect(readMembersFile(many)).toMatchObject({ ok: false, problem: 'A file can add up to 200 people at a time. Split it into smaller files.' });
  });

  it('reads quoted cells and writes cells a spreadsheet would run as plain text', () => {
    expect(csvRows('"a,b","say ""hi"""\n')).toEqual([['a,b', 'say "hi"']]);
    expect(membersFile([{ email: '=cmd@north.example', role: 'owner' }]).text).toBe("Member email,Role\r\n'=cmd@north.example,Owner\r\n");
  });
});
