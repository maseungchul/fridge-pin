/**
 * @file
 * IconChipTabs는 활성 탭을 작은 원으로 표시하는 탭 전환 UI다.
 * 활성 탭과 전환 동작은 사용하는 화면에서 관리한다.
 */
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles, spacing } from '@/theme/tokens';

interface IconChipTabsProps<TabId extends string> {
  tabs: readonly { id: TabId; label: string; icon?: number }[];
  activeTab: TabId;
  onChange: (tab: TabId) => void;
  interactionBlocked?: boolean;
  style?: StyleProp<ViewStyle>;
  chipStyle?: StyleProp<ViewStyle>;
}

export function IconChipTabs<TabId extends string>({ tabs, activeTab, onChange, interactionBlocked = false, style, chipStyle }: IconChipTabsProps<TabId>) {
  const { mode, colors } = useAppTheme();
  const styles = getTabStyles(mode);

  return (
    <View accessibilityRole="tablist" style={[styles.tabs, style]}>
      {tabs.map(({ id, label, icon }) => {
        const selected = id === activeTab;
        return (
          <FeedbackPressable key={id} accessibilityRole="tab" accessibilityLabel={label}
            accessibilityState={{ selected, disabled: interactionBlocked }} interactionBlocked={interactionBlocked}
            onPress={() => onChange(id)} style={[styles.tab, chipStyle]}>
            <View style={[styles.indicator, selected && styles.selectedIndicator]} />
            {icon != null && <Image source={icon} style={[styles.icon, { width: 16, height: 16 }]} contentFit="contain"
              tintColor={selected ? colors.chilled : colors.textMuted} accessible={false} />}
            <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
          </FeedbackPressable>
        );
      })}
    </View>
  );
}

const getTabStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  tab: { flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  indicator: { width: 6, height: 6, borderRadius: 3, flexShrink: 0 },
  selectedIndicator: { backgroundColor: colors.chilled },
  icon: { flexShrink: 0 },
  label: { flexShrink: 1, color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  selectedLabel: { color: colors.chilled },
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
