// Website keys (design page "Mouse and keyboard", approved 12 Dec 2026).
import { keepFocus, keyAction, stepFocus } from '../webKeys';

describe('keyAction', () => {
  test('every key on the approved list', () => {
    expect(keyAction({ key: 'ArrowLeft' })).toBe('prevDay');
    expect(keyAction({ key: 'ArrowRight' })).toBe('nextDay');
    expect(keyAction({ key: 't' })).toBe('today');
    expect(keyAction({ key: 'T' })).toBe('today');
    expect(keyAction({ key: '1' })).toBe('tabToday');
    expect(keyAction({ key: '2' })).toBe('tabLater');
    expect(keyAction({ key: '3' })).toBe('tabProgress');
    expect(keyAction({ key: 'm' })).toBe('menu');
    expect(keyAction({ key: '?', shiftKey: true })).toBe('help');
    expect(keyAction({ key: 'ArrowUp' })).toBe('up');
    expect(keyAction({ key: 'ArrowDown' })).toBe('down');
    expect(keyAction({ key: ' ' })).toBe('toggle');
    expect(keyAction({ key: 'Enter' })).toBe('open');
    expect(keyAction({ key: 'ArrowUp', altKey: true })).toBe('moveUp');
    expect(keyAction({ key: 'ArrowDown', altKey: true })).toBe('moveDown');
    expect(keyAction({ key: 'Backspace' })).toBe('remove');
    expect(keyAction({ key: 'Delete' })).toBe('remove');
    expect(keyAction({ key: 'n' })).toBe('add');
    expect(keyAction({ key: 'z', metaKey: true })).toBe('undo');
    expect(keyAction({ key: 'z', ctrlKey: true })).toBe('undo');
    expect(keyAction({ key: 'Escape' })).toBe('clearFocus');
    // Later › Projects (Web-Burners-Path): B opens or folds the back burner.
    expect(keyAction({ key: 'b' })).toBe('backBurner');
    expect(keyAction({ key: 'B' })).toBe('backBurner');
    expect(keyAction({ key: 'b', metaKey: true })).toBeNull();
  });

  test('the browser keeps its own shortcuts', () => {
    expect(keyAction({ key: 't', metaKey: true })).toBeNull(); // new tab
    expect(keyAction({ key: 'r', metaKey: true })).toBeNull(); // reload
    expect(keyAction({ key: 'ArrowLeft', metaKey: true })).toBeNull(); // back
    expect(keyAction({ key: 'z', metaKey: true, shiftKey: true })).toBeNull(); // redo
    expect(keyAction({ key: 'ArrowLeft', altKey: true })).toBeNull();
    expect(keyAction({ key: 'x' })).toBeNull();
    expect(keyAction({ key: 'Tab' })).toBeNull();
  });
});

describe('stepFocus', () => {
  const ids = ['a', 'b', 'c'];
  test('starts at the first line going down, the last going up', () => {
    expect(stepFocus(ids, null, 1)).toBe('a');
    expect(stepFocus(ids, null, -1)).toBe('c');
  });
  test('moves one line and stays inside the card', () => {
    expect(stepFocus(ids, 'a', 1)).toBe('b');
    expect(stepFocus(ids, 'b', -1)).toBe('a');
    expect(stepFocus(ids, 'a', -1)).toBe('a');
    expect(stepFocus(ids, 'c', 1)).toBe('c');
  });
  test('an empty card has nothing to point at', () => {
    expect(stepFocus([], null, 1)).toBeNull();
  });
});

describe('keepFocus', () => {
  test('points at the line that took the place of the deleted one', () => {
    expect(keepFocus(['a', 'b', 'c'], ['a', 'c'], 'b')).toBe('c');
  });
  test('the last line gone: the one above', () => {
    expect(keepFocus(['a', 'b', 'c'], ['a', 'b'], 'c')).toBe('b');
  });
  test('the only line gone: nothing', () => {
    expect(keepFocus(['a'], [], 'a')).toBeNull();
  });
  test('a line that is still there keeps the focus', () => {
    expect(keepFocus(['a', 'b'], ['b', 'a'], 'a')).toBe('a');
    expect(keepFocus(['a'], ['a'], null)).toBeNull();
  });
});
