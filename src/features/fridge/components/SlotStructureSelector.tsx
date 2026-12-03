/**
 * @file
 * 냉장고 편집 툴바에서 본체 칸의 가로 분할을 선택한다.
 * 선택값·저장 중 입력 제한은 부모가 관리하며, 이 컴포넌트는 선택 결과만 부모에게 전달한다.
 * 입력 상태 갱신과 칸의 자동 위치 안내는 호출자가 담당한다.
 */
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { getIconChipTabStyles } from '@/components/IconChipTabs';
import { spacing, createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { DrawerCount } from '../model/fridgeLayout';
import { useTranslation } from '@/i18n/LanguageProvider';

const structureOptions = [
  { value: 0, label: 'fridge.noSplit', icon: require('../../../../assets/fridge-slot-whole.svg') },
  { value: 2, label: 'fridge.twoColumns', icon: require('../../../../assets/fridge-slot-split.svg') },
] as const;

// 칸마다 선택지가 반복되므로 접근성 이름에 칸의 경로를 포함한다.
interface SlotStructureSelectorProps {
  accessibilityLabel: string;
  value: DrawerCount;
  disabled?: boolean;
  onChange: (value: DrawerCount) => void;
}

/**
 * 본체 칸의 가로 분할 선택을 표시하고 변경값을 부모에게 전달한다.
 * @param props 표시 문구·선택 상태·입력 제한과 변경 콜백.
 * @param props.accessibilityLabel 선택 버튼을 구분할 칸 번호·경로.
 * @param props.value 기존 값 0·1은 분할 없음, 2는 좌우 2칸으로 표시한다.
 * @param props.disabled 저장 중 선택 변경을 막을지 여부.
 * @param props.onChange 선택한 분할을 부모의 입력 상태에 반영할 콜백.
 * @returns 가로 분할 구조 선택 버튼.
 */
export function SlotStructureSelector({ accessibilityLabel, value, disabled, onChange }: SlotStructureSelectorProps) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const selectedValue = value === 2 ? 2 : 0;
  const options = structureOptions.map(option => (
    <FeedbackPressable key={option.value} accessibilityRole="radio" accessibilityLabel={`${accessibilityLabel} ${t(option.label)}`}
      accessibilityState={{ checked: selectedValue === option.value, disabled: !!disabled }} disabled={disabled}
      hitSlop={2} onPress={() => onChange(option.value)}
      style={[styles.segment, selectedValue === option.value && styles.selectedSegment]}>
      <Image source={option.icon} style={{ width: 16, height: 16 }} contentFit="contain"
        tintColor={selectedValue === option.value ? colors.chilled : colors.textMuted} accessible={false} />
      <Text numberOfLines={1} style={[styles.segmentLabel, selectedValue === option.value && styles.selectedSegmentLabel]}>
        {t(option.value === 0 ? 'fridge.wholeSlot' : 'fridge.splitSlot')}
      </Text>
    </FeedbackPressable>
  ));
  return (
    <View style={styles.container}>
      <View style={styles.segments}>{options}</View>
    </View>
  );
}

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  container: { flexShrink: 0, gap: spacing.xs },
  segments: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 26,
    backgroundColor: mode === 'light' ? colors.navigationBackground : colors.background },
  segment: { ...getIconChipTabStyles(mode).chip, maxWidth: undefined, flexShrink: 0 },
  selectedSegment: getIconChipTabStyles(mode).selectedChip,
  segmentLabel: { ...getIconChipTabStyles(mode).label, fontSize: 12, flexShrink: 0 },
  selectedSegmentLabel: getIconChipTabStyles(mode).selectedLabel,
}));
