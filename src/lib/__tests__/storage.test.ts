jest.mock('expo-file-system', () => ({ File: class {}, Paths: { cache: '/tmp' } }));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SETTINGS, loadLastChannel, loadSettings, saveLastChannel, saveSettings } from '../storage';

beforeEach(() => AsyncStorage.clear());

describe('settings', () => {
  it('returns the defaults when nothing is saved', async () => {
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
  it('merges saved values over the defaults, so new settings appear after an upgrade', async () => {
    await AsyncStorage.setItem('orbit.settings', JSON.stringify({ jfUrl: 'http://jf', showClock: 'Off' }));
    const s = await loadSettings();
    expect(s.jfUrl).toBe('http://jf');
    expect(s.showClock).toBe('Off');
    expect(s.heroSource).toBe(DEFAULT_SETTINGS.heroSource);
  });
  it('round-trips', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, resumeLast: 'On' });
    expect((await loadSettings()).resumeLast).toBe('On');
  });
  it('survives corrupt JSON', async () => {
    await AsyncStorage.setItem('orbit.settings', '{nope');
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
  it('defaults are what the docs promise', () => {
    expect(DEFAULT_SETTINGS.resumeLast).toBe('Off');
    expect(DEFAULT_SETTINGS.heroSource).toBe('Mixed');
  });
});

describe('last channel', () => {
  it('is remembered', async () => {
    expect(await loadLastChannel()).toBeNull();
    await saveLastChannel('http://host/1');
    expect(await loadLastChannel()).toBe('http://host/1');
  });
});
