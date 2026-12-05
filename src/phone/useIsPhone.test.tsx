import { isPhoneLayout } from './useIsPhone';

describe('isPhoneLayout', () => {
  it('uses the phone layout for a phone held upright', () => {
    expect(isPhoneLayout(390, 844, true)).toBe(true);
  });
  it('keeps the phone layout when the phone is turned on its side', () => {
    expect(isPhoneLayout(844, 390, true)).toBe(true); // iPhone 14
    expect(isPhoneLayout(932, 430, true)).toBe(true); // Pro Max
    expect(isPhoneLayout(915, 412, true)).toBe(true); // Pixel 7
  });
  it('keeps the TV stage on a TV browser, a desktop window and a tablet on its side', () => {
    expect(isPhoneLayout(1280, 720, false)).toBe(false);
    expect(isPhoneLayout(1920, 1080, false)).toBe(false);
    expect(isPhoneLayout(960, 540, false)).toBe(false); // a 540p TV browser has no touch screen
    expect(isPhoneLayout(1024, 768, true)).toBe(false);
  });
  it('still switches a narrow desktop window to the phone layout', () => {
    expect(isPhoneLayout(600, 900, false)).toBe(true);
  });
});
