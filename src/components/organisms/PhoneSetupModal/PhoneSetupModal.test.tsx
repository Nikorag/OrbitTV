import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhoneSetupModal } from './PhoneSetupModal';
import { DEFAULT_SETTINGS } from '../../../lib/storage';
import * as native from '../../../lib/phoneSetupNative';

jest.mock('../../../lib/phoneSetupNative', () => ({ LIFETIME_MS: 600_000, startPhoneSetup: jest.fn() }));
const READY = /Works once, for the next/;

describe('PhoneSetupModal', () => {
  it('shows the address, applies what the phone saves, and stops the server on close', async () => {
    let saved: (json: string) => void = () => {};
    const stop = jest.fn();
    (native.startPhoneSetup as jest.Mock).mockImplementation(async (_page: unknown, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop }; });
    const onChange = jest.fn(), onClose = jest.fn();
    const { unmount } = render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={onChange} onClose={onClose} />);
    await waitFor(() => expect(screen.getByText(READY)).toBeTruthy());
    expect(document.querySelector('svg')).toBeTruthy();
    act(() => saved(JSON.stringify({ jfUrl: 'http://tv:8096', heroSource: 'Jellyfin' })));
    expect(onChange).toHaveBeenCalledWith({ jfUrl: 'http://tv:8096' });
    expect(screen.getByText(/Saved from your phone/)).toBeTruthy();
    expect(document.querySelector('svg')).toBeNull(); // a used code is not left on screen
    fireEvent.click(screen.getByText('Done'));
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(stop).toHaveBeenCalled();
  });
  it('adds the sources the phone saves', async () => {
    let saved: (json: string) => void = () => {};
    (native.startPhoneSetup as jest.Mock).mockImplementation(async (_p: unknown, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop: jest.fn() }; });
    const onChange = jest.fn(), onAddSource = jest.fn();
    render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={onChange} onAddSource={onAddSource} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText(READY)).toBeTruthy());
    act(() => saved(JSON.stringify({ settings: {}, sources: [{ kind: 'm3u', name: 'UK', m3uUrl: 'https://e.invalid/uk.m3u', epgUrl: '' }] })));
    expect(onAddSource).toHaveBeenCalledWith({ kind: 'm3u', name: 'UK', m3uUrl: 'https://e.invalid/uk.m3u', epgUrl: '' });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/Saved from your phone/)).toBeTruthy();
  });
  it('says so when the server cannot start', async () => {
    (native.startPhoneSetup as jest.Mock).mockRejectedValue(new Error('No network'));
    render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={() => {}} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('No network')).toBeTruthy());
  });
  it('switches server type (dropping the old session) and signs in with the password', async () => {
    let saved: (json: string) => void = () => {};
    (native.startPhoneSetup as jest.Mock).mockImplementation(async (_p: unknown, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop: jest.fn() }; });
    const onChange = jest.fn(), onSignIn = jest.fn(), onDisconnect = jest.fn();
    render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={onChange} onSignIn={onSignIn} onDisconnect={onDisconnect} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText(READY)).toBeTruthy());
    act(() => saved(JSON.stringify({ settings: { serverKind: 'plex', password: 'tok' } })));
    expect(onDisconnect).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ serverKind: 'plex' });
    expect(onSignIn).toHaveBeenCalledWith('tok');
  });
  it('loads the playlist when the server type is M3U', async () => {
    let saved: (json: string) => void = () => {};
    (native.startPhoneSetup as jest.Mock).mockImplementation(async (_p: unknown, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop: jest.fn() }; });
    const onSignIn = jest.fn();
    render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={() => {}} onSignIn={onSignIn} onDisconnect={() => {}} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText(READY)).toBeTruthy());
    act(() => saved(JSON.stringify({ settings: { serverKind: 'm3u', jfUrl: 'http://p/vod.m3u' } })));
    expect(onSignIn).toHaveBeenCalledWith('');
  });
  it('says what arrived, and makes a new code when asked', async () => {
    let saved: (json: string) => void = () => {};
    const start = (native.startPhoneSetup as jest.Mock).mockClear().mockImplementation(async (_p: unknown, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop: jest.fn() }; });
    render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={() => {}} onSignIn={() => {}} onAddSource={() => {}} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText(READY)).toBeTruthy());
    const src = { kind: 'm3u', name: 'UK', m3uUrl: 'https://e.invalid/uk.m3u' };
    act(() => saved(JSON.stringify({ settings: { password: 'x', tmdbKey: 'k' }, sources: [src, src] })));
    expect(screen.getByText('Saved from your phone: media server, 2 playlists, requests and artwork')).toBeTruthy();
    fireEvent.click(screen.getByText('New code'));
    await waitFor(() => expect(screen.getByText(READY)).toBeTruthy());
    expect(start).toHaveBeenCalledTimes(2);
  });
  it('closes the page and offers a new code after ten minutes', async () => {
    jest.useFakeTimers();
    try {
      const stop = jest.fn();
      (native.startPhoneSetup as jest.Mock).mockResolvedValue({ url: 'http://192.168.1.20:4000/?t=abc', stop });
      render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={() => {}} onClose={() => {}} />);
      await act(async () => {});
      expect(screen.getByText(/for the next 10 minutes/)).toBeTruthy();
      act(() => { jest.advanceTimersByTime(9.5 * 60_000); });
      expect(screen.getByText(/for the next minute\./)).toBeTruthy();
      act(() => { jest.advanceTimersByTime(31_000); });
      expect(screen.getByText(/has run out/)).toBeTruthy();
      expect(screen.getByText('New code')).toBeTruthy();
      expect(stop).toHaveBeenCalled();
    } finally { jest.useRealTimers(); }
  });
});
