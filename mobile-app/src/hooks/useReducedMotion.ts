/**
 * True when the phone asks for fewer animations (iOS "Reduce Motion",
 * Android "Remove animations"). Screen transitions are turned off then.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (mounted) setReduced(value); })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

/** Push transition of stack screens: slide in from the right, as in the mockups. */
export function pushAnimation(reduced: boolean) {
  return reduced ? ('none' as const) : ('slide_from_right' as const);
}
