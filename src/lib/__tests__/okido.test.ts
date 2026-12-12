import { accessibilityLabelFor, drawnSize, fillLine, OKIDO_LIMITS, isFlat } from '../okido';

describe('Okido helpers', () => {
  it('uses the flat character below 96 points and 3D from 96', () => {
    expect(isFlat(40)).toBe(true);
    expect(isFlat(95)).toBe(true);
    expect(isFlat(96)).toBe(false);
  });

  it('draws flat images 1.2 times the named size, the tile and 3D as named', () => {
    expect(drawnSize(30)).toBe(36);
    expect(drawnSize(34)).toBe(41);
    expect(drawnSize(40)).toBe(48);
    expect(drawnSize(28, { tile: true })).toBe(28);
    expect(drawnSize(124)).toBe(124);
  });

  it('labels the character by mood', () => {
    expect(accessibilityLabelFor('happy')).toBe('Okido, happy');
    expect(accessibilityLabelFor('fedup')).toBe('Okido, fed up');
  });

  it('fills placeholders', () => {
    expect(fillLine('{n} lines are still free today.', { n: 3 }, OKIDO_LIMITS.withoutAction)).toBe(
      '3 lines are still free today.',
    );
  });

  it('shortens a long task name with an ellipsis to stay on one line', () => {
    const out = fillLine(
      '{task}, parked since {month}.',
      { task: 'Book the summer holiday house in Portugal', month: 'March' },
      OKIDO_LIMITS.withAction,
    );
    expect(out.length).toBeLessThanOrEqual(OKIDO_LIMITS.withAction);
    expect(out).toMatch(/^Book the.*…, parked since March\.$/);
  });

  it('leaves a line alone that already fits', () => {
    expect(fillLine('{task}, parked since {month}.', { task: 'Tax', month: 'May' }, 32)).toBe(
      'Tax, parked since May.',
    );
  });
});
