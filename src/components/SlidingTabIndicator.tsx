/**
 * @file
 * SlidingTabIndicator는 탭 사이를 이동하는 작은 녹색 원을 표시한다.
 * 놓일 좌표는 각 탭바가 계산하고, 이동과 모양 전환은 이 컴포넌트에서 처리한다.
 */
import { useLayoutEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing, interpolate, ReduceMotion, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSequence, withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles } from '@/theme/tokens';

export const TAB_INDICATOR_SIZE = 6;
export const TAB_INDICATOR_TRAVEL_DURATION = 120;

interface SlidingTabIndicatorProps {
  tab: string;
  x: number;
  y: number;
}

function getIndicatorStretch(progress: number, initialStretch: number) {
  'worklet';
  return interpolate(progress, [0, 0.25, 1, 2], [initialStretch, 1, 1, 0]);
}

export function SlidingTabIndicator({ tab, x, y }: SlidingTabIndicatorProps) {
  const { mode } = useAppTheme();
  const styles = getStyles(mode);
  const target = useSharedValue({ tab, x, y });
  const motion = useSharedValue({ from: { x, y }, to: { x, y }, rotation: '0rad', initialStretch: 0 });
  const progress = useSharedValue(2);

  useLayoutEffect(() => {
    target.set({ tab, x, y });
  }, [tab, target, x, y]);

  // 이동과 늘어나는 효과를 같은 진행률로 맞추고, 연속 전환 시 현재 모양과 위치에서 이어 간다.
  useAnimatedReaction(() => target.get(), (next, previous) => {
    const { from, to, initialStretch } = motion.get();
    if (next.x === to.x && next.y === to.y) return;

    const destination = { x: next.x, y: next.y };
    if (previous == null || next.tab === previous.tab) {
      motion.set({ from: destination, to: destination, rotation: '0rad', initialStretch: 0 });
      progress.set(2);
      return;
    }

    const currentProgress = progress.get();
    const travel = Math.min(currentProgress, 1);
    const origin = {
      x: from.x + (to.x - from.x) * travel,
      y: from.y + (to.y - from.y) * travel,
    };
    const dx = destination.x - origin.x;
    const dy = destination.y - origin.y;
    motion.set({
      from: origin,
      to: destination,
      rotation: `${Math.atan2(dy, dx)}rad`,
      initialStretch: getIndicatorStretch(currentProgress, initialStretch),
    });
    progress.set(0);
    progress.set(withSequence(
      ReduceMotion.System,
      withTiming(1, { duration: TAB_INDICATOR_TRAVEL_DURATION, easing: Easing.bezier(0.24, 0.35, 0.82, 1) }),
      withTiming(2, { duration: 70, easing: Easing.out(Easing.quad) }),
    ));
  });

  const animatedStyle = useAnimatedStyle(() => {
    const { from, to, rotation, initialStretch } = motion.get();
    const currentProgress = progress.get();
    // 진행률 1에서 이동을 끝내고, 2까지 도형만 원으로 되돌린다.
    const travel = Math.min(currentProgress, 1);
    return {
      transform: [
        { translateX: from.x + (to.x - from.x) * travel },
        { translateY: from.y + (to.y - from.y) * travel },
        { rotate: rotation },
        { scaleX: 1 + getIndicatorStretch(currentProgress, initialStretch) },
      ],
    };
  });

  return <Animated.View pointerEvents="none" style={[styles.indicator, animatedStyle]} />;
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  indicator: {
    position: 'absolute', top: 0, left: 0,
    width: TAB_INDICATOR_SIZE, height: TAB_INDICATOR_SIZE, borderRadius: TAB_INDICATOR_SIZE / 2,
    backgroundColor: colors.chilled,
  },
}));
