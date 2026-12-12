import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { keyAction, type KeyAction } from '@/lib/webKeys';

/** True while the person types in a field: keys are then left to the field. */
function typingInField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
}

/** True while a sheet or dialog is open: its own buttons and Esc handle the keys then. */
function dialogOpen(): boolean {
  return !!document.querySelector('[aria-modal="true"]');
}

/**
 * Keys on the website (lib/webKeys). `handle` gets the action and returns true when it used it;
 * the browser's own reaction (scrolling on Space or an arrow) is then stopped.
 * Only while this screen is the one in view. Does nothing on the phone.
 */
export function useWebKeys(handle: (a: KeyAction) => boolean) {
  useWebKeyEvents((e) => {
    const a = keyAction(e);
    return !!a && handle(a);
  });
}

/**
 * The plain key events, with the same rules as useWebKeys (not while typing, not under a dialog,
 * only while this screen is in view): for screens with keys of their own (the weekly review).
 */
export function useWebKeyEvents(handle: (e: KeyboardEvent) => boolean) {
  const handleRef = useRef(handle);
  useEffect(() => {
    handleRef.current = handle;
  });
  const active = useRef(false);
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      return () => {
        active.current = false;
      };
    }, []),
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (!active.current || e.defaultPrevented || e.isComposing) return;
      if (typingInField(e.target) || dialogOpen()) return;
      if (handleRef.current(e)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
