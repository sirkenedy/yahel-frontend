import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { TokenField } from './token-field';
import type { TokenFieldToken } from './token-field';

function Field({ start = [], error }: { start?: TokenFieldToken[]; error?: string }) {
  const [tokens, setTokens] = useState<TokenFieldToken[]>(start);
  return (
    <TokenField
      label="Email addresses"
      hint="Press Enter after each, or paste a list"
      placeholder="name@company.com"
      tokens={tokens}
      onAdd={(texts) => setTokens((now) => [...now, ...texts.map((text) => ({ id: text, text, problem: text.includes('@') ? null : 'Not a complete email address' }))])}
      onRemove={(id) => setTokens((now) => now.filter((one) => one.id !== id))}
      removeLabel={(text) => `Remove ${text}`}
      listLabel="Addresses added"
      addLabel="Add"
      countLabel={(count) => `${count} ${count === 1 ? 'address' : 'addresses'}`}
      selectedLabel={(text) => `${text} selected. Press Backspace again to remove it.`}
      error={error}
      type="email"
    />
  );
}

const tokensShown = () => within(screen.getByRole('list', { name: 'Addresses added' })).getAllByRole('listitem').map((item) => item.textContent);

describe('TokenField', () => {
  it('makes a token on Enter, a comma or a space, several from a pasted list, and one from what is left on leaving', async () => {
    const user = userEvent.setup();
    render(<Field />);
    const field = screen.getByRole('textbox', { name: 'Email addresses' });
    expect(field).toHaveAccessibleDescription('Press Enter after each, or paste a list');

    await user.type(field, 'ada@client.example{Enter}femi@acme.example, ');
    expect(tokensShown()).toEqual(['ada@client.example', 'femi@acme.example']);
    expect(field).toHaveValue('');

    await user.click(field);
    await user.paste('bisi@a.example; ola@b.example\ntunde@c.example');
    expect(tokensShown()).toHaveLength(5);

    await user.type(field, 'last@d.example');
    await user.tab();
    expect(tokensShown()).toHaveLength(6);
  });

  it('adds what is typed with the Add button, and removes a token with its button or Backspace in an empty field', async () => {
    const user = userEvent.setup();
    render(<Field start={[{ id: 'a', text: 'ada@client.example' }, { id: 'b', text: 'femi@acme.example' }]} />);
    const field = screen.getByRole('textbox', { name: 'Email addresses' });

    await user.type(field, 'zara@e.example');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(tokensShown()).toEqual(['ada@client.example', 'femi@acme.example', 'zara@e.example']);
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove femi@acme.example' }));
    expect(tokensShown()).toEqual(['ada@client.example', 'zara@e.example']);
    expect(field).toHaveFocus();

    await user.keyboard('{Backspace}');
    expect(tokensShown()).toEqual(['ada@client.example', 'zara@e.example']);
    expect(screen.getByText('zara@e.example selected. Press Backspace again to remove it.')).toBeInTheDocument();
    await user.keyboard('{Backspace}');
    expect(tokensShown()).toEqual(['ada@client.example']);
    expect(screen.getByText('1 address')).toBeInTheDocument();
  });

  it('says why a token can’t be used in its name, and shows the field’s message as an alert', async () => {
    const user = userEvent.setup();
    render(<Field error="Remove the addresses that can’t be invited to continue." />);
    await user.type(screen.getByRole('textbox', { name: 'Email addresses' }), 'ada{Enter}');

    expect(screen.getByRole('listitem')).toHaveTextContent('ada, Not a complete email address');
    expect(screen.getByRole('alert')).toHaveTextContent('Remove the addresses that can’t be invited to continue.');
    expect(screen.getByRole('textbox', { name: 'Email addresses' })).toBeInvalid();
  });
});
