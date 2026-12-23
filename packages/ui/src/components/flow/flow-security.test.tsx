import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FlowArtCard, FlowIcon, FlowWay, FlowWays } from '../../index';

describe('FlowWays', () => {
  it('is one list of links, each with its name and its line, so how many ways there are is announced', () => {
    render(
      <FlowWays label="Ways to confirm it’s you">
        <FlowWay href="/challenge?step=passkey" icon={<FlowIcon name="passkey" />} title="Use your passkey">
          Fingerprint, face or screen lock on this device
        </FlowWay>
        <FlowWay href="/challenge?step=password" icon={<FlowIcon name="key" />} title="Enter your password">
          The password for amara@northwind.example
        </FlowWay>
      </FlowWays>,
    );

    const list = screen.getByRole('list', { name: 'Ways to confirm it’s you' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    const passkey = within(items[0]!).getByRole('link', { name: /^Use your passkey/ });
    expect(passkey).toHaveAttribute('href', '/challenge?step=passkey');
    expect(passkey).toHaveTextContent('Fingerprint, face or screen lock on this device');
    expect(within(items[1]!).getByRole('link', { name: /^Enter your password/ })).toHaveAttribute('href', '/challenge?step=password');
  });
});

describe('FlowArtCard', () => {
  it('shows its words with a drawing that assistive technology skips', () => {
    const { container } = render(
      <FlowArtCard illustration="passkey" title="Your device will ask for your fingerprint, face or screen lock">
        Yahel never sees your fingerprint or face.
      </FlowArtCard>,
    );

    expect(screen.getByText('Your device will ask for your fingerprint, face or screen lock')).toBeInTheDocument();
    expect(screen.getByText('Yahel never sees your fingerprint or face.')).toBeInTheDocument();
    expect(container.querySelector('svg.ws-acct-art')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).toBeNull();
  });
});
