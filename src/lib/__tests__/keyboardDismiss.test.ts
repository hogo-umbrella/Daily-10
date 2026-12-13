import { keyboardDismissModeFor } from '../keyboardDismiss';

describe('keyboardDismissModeFor', () => {
  it('keeps the phone behaviour', () => {
    expect(keyboardDismissModeFor('ios')).toBe('interactive');
    expect(keyboardDismissModeFor('android')).toBe('on-drag');
  });
  it('never closes the field on the website when the page scrolls', () => {
    expect(keyboardDismissModeFor('web')).toBe('none');
  });
});
