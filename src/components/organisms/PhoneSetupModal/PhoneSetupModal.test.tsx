import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhoneSetupModal } from './PhoneSetupModal';
import { DEFAULT_SETTINGS } from '../../../lib/storage';
import * as native from '../../../lib/phoneSetupNative';

jest.mock('../../../lib/phoneSetupNative');

describe('PhoneSetupModal', () => {
  it('shows the address, applies what the phone saves, and stops the server on close', async () => {
    let saved: (json: string) => void = () => {};
    const stop = jest.fn();
    (native.startPhoneSetup as jest.Mock).mockImplementation(async (_page: string, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop }; });
    const onChange = jest.fn(), onClose = jest.fn();
    const { unmount } = render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={onChange} onClose={onClose} />);
    await waitFor(() => expect(screen.getByText('http://192.168.1.20:4000/')).toBeTruthy());
    expect(document.querySelector('svg')).toBeTruthy();
    act(() => saved(JSON.stringify({ jfUrl: 'http://tv:8096', heroSource: 'Jellyfin' })));
    expect(onChange).toHaveBeenCalledWith({ jfUrl: 'http://tv:8096' });
    expect(screen.getByText(/Saved from your phone/)).toBeTruthy();
    fireEvent.click(screen.getByText('Done'));
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(stop).toHaveBeenCalled();
  });
  it('adds the sources the phone saves', async () => {
    let saved: (json: string) => void = () => {};
    (native.startPhoneSetup as jest.Mock).mockImplementation(async (_p: string, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop: jest.fn() }; });
    const onChange = jest.fn(), onAddSource = jest.fn();
    render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={onChange} onAddSource={onAddSource} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('http://192.168.1.20:4000/')).toBeTruthy());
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
    (native.startPhoneSetup as jest.Mock).mockImplementation(async (_p: string, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop: jest.fn() }; });
    const onChange = jest.fn(), onSignIn = jest.fn(), onDisconnect = jest.fn();
    render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={onChange} onSignIn={onSignIn} onDisconnect={onDisconnect} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('http://192.168.1.20:4000/')).toBeTruthy());
    act(() => saved(JSON.stringify({ settings: { serverKind: 'plex', password: 'tok' } })));
    expect(onDisconnect).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ serverKind: 'plex' });
    expect(onSignIn).toHaveBeenCalledWith('tok');
  });
  it('loads the playlist when the server type is M3U', async () => {
    let saved: (json: string) => void = () => {};
    (native.startPhoneSetup as jest.Mock).mockImplementation(async (_p: string, cb: (j: string) => void) => { saved = cb; return { url: 'http://192.168.1.20:4000/?t=abc', stop: jest.fn() }; });
    const onSignIn = jest.fn();
    render(<PhoneSetupModal settings={DEFAULT_SETTINGS} onChange={() => {}} onSignIn={onSignIn} onDisconnect={() => {}} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('http://192.168.1.20:4000/')).toBeTruthy());
    act(() => saved(JSON.stringify({ settings: { serverKind: 'm3u', jfUrl: 'http://p/vod.m3u' } })));
    expect(onSignIn).toHaveBeenCalledWith('');
  });
});
