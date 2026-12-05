/**
 * @file
 * IconChipTabs는 활성 탭을 작은 원으로 표시하는 탭 전환 UI다.
 * 활성 탭과 전환 동작은 사용하는 화면에서 관리한다.
 */
import { useLayoutEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  Easing, interpolate, ReduceMotion, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSequence, withTiming,
} from 'react-native-reanimated';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles, spacing } from '@/theme/tokens';

const indicatorSize = 6;

interface IndicatorPosition {
  x: number;
  y: number;
}

function getIndicatorStretch(progress: number, initialStretch: number) {
  'worklet';
  return interpolate(progress, [0, 0.25, 1, 2], [initialStretch, 1, 1, 0]);
}

function SlidingTabIndicator({ tab, x, y, style }: IndicatorPosition & { tab: string; style: StyleProp<ViewStyle> }) {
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
      withTiming(1, { duration: 120, easing: Easing.bezier(0.24, 0.35, 0.82, 1) }),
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

  return <Animated.View pointerEvents="none" style={[style, animatedStyle]} />;
}

interface IconChipTabsProps<TabId extends string> {
  tabs: readonly { id: TabId; label: string; icon?: number }[];
  activeTab: TabId;
  onChange: (tab: TabId) => void;
  interactionBlocked?: boolean;
  animateIndicator?: boolean;
  style?: StyleProp<ViewStyle>;
  chipStyle?: StyleProp<ViewStyle>;
}

export function IconChipTabs<TabId extends string>({ tabs, activeTab, onChange, interactionBlocked = false, animateIndicator = false, style, chipStyle }: IconChipTabsProps<TabId>) {
  const { mode, colors } = useAppTheme();
  const styles = getTabStyles(mode);
  const [tabPositions, setTabPositions] = useState<Partial<Record<TabId, IndicatorPosition>>>({});
  const indicatorPosition = animateIndicator ? tabPositions[activeTab] : undefined;

  return (
    <View accessibilityRole="tablist" style={[styles.tabs, style]}>
      {tabs.map(({ id, label, icon }) => {
        const selected = id === activeTab;
        return (
          <FeedbackPressable key={id} accessibilityRole="tab" accessibilityLabel={label}
            accessibilityState={{ selected, disabled: interactionBlocked }} interactionBlocked={interactionBlocked}
            onPress={() => onChange(id)} style={[styles.tab, chipStyle]}
            onLayout={animateIndicator ? event => {
              const { x, y, height } = event.nativeEvent.layout;
              const indicatorY = y + (height - indicatorSize) / 2;
              setTabPositions(previous => {
                const position = previous[id];
                if (position?.x === x && position.y === indicatorY) return previous;
                return { ...previous, [id]: { x, y: indicatorY } };
              });
            } : undefined}>
            <View style={[styles.indicator, selected && !indicatorPosition && styles.selectedIndicator]} />
            {icon != null && <Image source={icon} style={[styles.icon, { width: 16, height: 16 }]} contentFit="contain"
              tintColor={selected ? colors.chilled : colors.textMuted} accessible={false} />}
            <View style={styles.labelContainer} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {/* 볼드 기준으로 폭을 확보해 선택 중에도 원의 목표 위치가 밀리지 않게 한다. */}
              <Text style={[styles.label, styles.boldLabel, !selected && styles.hiddenLabel]}>{label}</Text>
              {!selected && <View style={styles.regularLabel}>
                <Text style={styles.label}>{label}</Text>
              </View>}
            </View>
          </FeedbackPressable>
        );
      })}
      {indicatorPosition && <SlidingTabIndicator tab={activeTab} x={indicatorPosition.x} y={indicatorPosition.y}
        style={[styles.indicator, styles.selectedIndicator, styles.floatingIndicator]} />}
    </View>
  );
}

const getTabStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg },
  tab: { flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  indicator: { width: indicatorSize, height: indicatorSize, borderRadius: indicatorSize / 2, flexShrink: 0 },
  selectedIndicator: { backgroundColor: colors.chilled },
  floatingIndicator: { position: 'absolute', top: 0, left: 0 },
  icon: { flexShrink: 0 },
  labelContainer: { flexShrink: 1 },
  label: { color: colors.textMuted, fontSize: 15 },
  boldLabel: { color: colors.chilled, fontWeight: '700' },
  hiddenLabel: { opacity: 0 },
  regularLabel: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
}));

// 냉장고 구역과 칸 구조 선택지가 같은 캡슐 모양과 선택 색을 사용한다.
export const getIconChipTabStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, maxWidth: '100%',
    minHeight: 42, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs,
    borderWidth: 1, borderRadius: 26, borderColor: 'transparent',
  },
  selectedChip: { backgroundColor: colors.chipSelected, borderColor: 'transparent' },
  icon: { flexShrink: 0 },
  label: { flexShrink: 1, color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  selectedLabel: { color: colors.chilled },
}));
