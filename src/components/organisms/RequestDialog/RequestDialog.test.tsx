import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { RequestDialog } from './RequestDialog';

const cfg = { url: 'http://seerr.invalid', key: 'k' };
const film = { kind: 'movie' as const, id: 1, title: 'Dune', year: '2021', overview: 'Sand.', status: 0 };

describe('RequestDialog', () => {
  it('shows the film and offers to request it', () => {
    render(<RequestDialog item={film} cfg={cfg} onClose={() => {}} />);
    expect(screen.getByText('Dune')).toBeInTheDocument();
    expect(screen.getByText('Sand.')).toBeInTheDocument();
    expect(screen.getByText('Request')).toBeInTheDocument();
  });
  it('sends the request and reports it', async () => {
    const onRequested = jest.fn();
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ id: 9 }), text: async () => '{}' });
    (globalThis as any).fetch = fetchMock;
    render(<RequestDialog item={film} cfg={cfg} onClose={() => {}} onRequested={onRequested} />);
    fireEvent.click(screen.getByText('Request'));
    expect(await screen.findByText(/Requested\./)).toBeInTheDocument();
    expect(onRequested).toHaveBeenCalled();
    expect(fetchMock.mock.calls[0][0]).toContain('/api/v1/request');
  });
  it('shows a failure and does not claim success', async () => {
    (globalThis as any).fetch = jest.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}), text: async () => 'boom' });
    const onRequested = jest.fn();
    render(<RequestDialog item={film} cfg={cfg} onClose={() => {}} onRequested={onRequested} />);
    fireEvent.click(screen.getByText('Request'));
    await screen.findByText(/500|boom|fail/i);
    expect(onRequested).not.toHaveBeenCalled();
  });
  it('Close and Back close it', () => {
    const onClose = jest.fn();
    render(<RequestDialog item={film} cfg={cfg} onClose={onClose} />);
    fireEvent.click(screen.getByText('Close'));
    pressBack();
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
