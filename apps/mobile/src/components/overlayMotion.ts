/*
 * How the shell's floating panels come and go, as the web's framer-motion
 * props write it: from a small offset and scale to rest, and back, on the
 * web's ease. The account menu and the notification centre rise from below
 * (10px, 98%); the search palette drops from above (-8px, 97%). With
 * reduced motion they only fade, as the web's `MotionConfig` does.
 */
import { Easing, withTiming, type EntryExitAnimationFunction } from "react-native-reanimated";

const EASE = Easing.bezier(0.22, 1, 0.36, 1);

export interface Pose {
  y: number;
  scale: number;
}

export function popIn(reduced: boolean, from: Pose, duration = 200): EntryExitAnimationFunction {
  return () => {
    "worklet";
    const timing = { duration, easing: EASE };
    return reduced
      ? { initialValues: { opacity: 0 }, animations: { opacity: withTiming(1, timing) } }
      : {
          initialValues: { opacity: 0, transform: [{ translateY: from.y }, { scale: from.scale }] },
          animations: { opacity: withTiming(1, timing), transform: [{ translateY: withTiming(0, timing) }, { scale: withTiming(1, timing) }] },
        };
  };
}

export function popOut(reduced: boolean, to: Pose, duration = 200): EntryExitAnimationFunction {
  return () => {
    "worklet";
    const timing = { duration, easing: EASE };
    return reduced
      ? { initialValues: { opacity: 1 }, animations: { opacity: withTiming(0, timing) } }
      : {
          initialValues: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
          animations: { opacity: withTiming(0, timing), transform: [{ translateY: withTiming(to.y, timing) }, { scale: withTiming(to.scale, timing) }] },
        };
  };
}
