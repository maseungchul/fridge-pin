/**
 * @file
 * 본체 칸의 가로 분할을 선택하는 공통 입력으로 최초 등록과 기존 칸 설정에서 사용한다.
 * 선택값·저장 중 입력 제한은 부모가 관리하며, 이 컴포넌트는 선택 결과만 부모에게 전달한다.
 * 입력 상태 갱신과 칸의 자동 위치 안내는 호출자가 담당한다.
 */
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { getIconChipTabStyles } from '@/components/IconChipTabs';
import { SelectionCheck } from '@/components/SelectionCheck';
import { spacing, createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { DrawerCount } from '../model/fridgeLayout';
import { useTranslation } from '@/i18n/LanguageProvider';

const structureOptions = [
  { value: 0, label: 'fridge.noSplit', icon: require('../../../../assets/fridge-slot-whole.svg') },
  { value: 2, label: 'fridge.twoColumns', icon: require('../../../../assets/fridge-slot-split.svg') },
] as const;

// 선택값과 변경 처리는 부모에게서 받고, 화면 제목과 선택 버튼의 접근성 이름을 분리한다.
interface SlotStructureSelectorProps {
  label: string;
  // 표시 라벨이 반복되어도 선택 버튼을 구분하도록 칸 번호·경로를 받는다.
  accessibilityLabel?: string;
  value: DrawerCount;
  disabled?: boolean;
  // 툴바 한 줄에서는 제목을 생략하고 분할 버튼만 표시한다.
  inline?: boolean;
  onChange: (value: DrawerCount) => void;
}

/**
 * 본체 칸의 가로 분할 선택을 표시하고 변경값을 부모에게 전달한다.
 * @param props 표시 문구·선택 상태·입력 제한과 변경 콜백.
 * @param props.label 화면에 표시할 항목 제목.
 * @param props.accessibilityLabel 선택 버튼을 구분할 칸 번호·경로. 생략하면 label을 사용한다.
 * @param props.value 기존 값 0·1은 분할 없음, 2는 좌우 2칸으로 표시한다.
 * @param props.disabled 저장 중 선택 변경을 막을지 여부.
 * @param props.inline 툴바 한 줄 안에 제목 없이 분할 버튼만 표시할지 여부.
 * @param props.onChange 선택한 분할을 부모의 입력 상태에 반영할 콜백.
 * @returns 가로 분할 구조 선택 버튼.
 */
export function SlotStructureSelector({ label, accessibilityLabel = label, value, disabled, inline = false, onChange }: SlotStructureSelectorProps) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const selectedValue = value === 2 ? 2 : 0;
  const options = structureOptions.map(option => (
    <FeedbackPressable key={option.value} accessibilityRole="radio" accessibilityLabel={`${accessibilityLabel} ${t(option.label)}`}
      accessibilityState={{ checked: selectedValue === option.value, disabled: !!disabled }} disabled={disabled}
      hitSlop={inline ? 2 : undefined} feedback={inline ? 'chip' : undefined} onPress={() => onChange(option.value)}
      style={inline ? [styles.segment, selectedValue === option.value && styles.selectedSegment]
        : [styles.option, selectedValue === option.value && styles.selected]}>
      <Image source={option.icon} style={{ width: inline ? 16 : 18, height: inline ? 16 : 18 }} contentFit="contain"
        tintColor={inline ? selectedValue === option.value ? colors.chilled : colors.textMuted : colors.text} accessible={false} />
      <Text numberOfLines={1} style={inline ? [styles.segmentLabel, selectedValue === option.value && styles.selectedSegmentLabel]
        : [styles.label, styles.optionLabel]}>
        {t(inline ? option.value === 0 ? 'fridge.wholeSlot' : 'fridge.splitSlot' : option.label)}
      </Text>
      {!inline ? <SelectionCheck selected={selectedValue === option.value} /> : null}
    </FeedbackPressable>
  ));
  return (
    <View style={[styles.container, inline && styles.inline]}>
      {!inline ? <Text style={styles.label}>{label}</Text> : null}
      {/* 칸별로 같은 선택지가 반복되므로 접근성 이름에는 부모가 전달한 칸 번호·경로를 함께 넣는다. */}
      <View style={[styles.options, inline && styles.segments]}>{options}</View>
    </View>
  );
}

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  inline: {
    flexShrink: 0,
  },
  options: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  segments: { gap: 4, padding: 4, borderRadius: 26,
    backgroundColor: mode === 'light' ? colors.navigationBackground : colors.background },
  option: {
    flexShrink: 0,
    minWidth: 0,
    minHeight: 44,
    padding: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.button,
    backgroundColor: colors.sageLight,
  },
  segment: { ...getIconChipTabStyles(mode).chip, maxWidth: undefined, flexShrink: 0 },
  selectedSegment: getIconChipTabStyles(mode).selectedChip,
  segmentLabel: { ...getIconChipTabStyles(mode).label, fontSize: 12, flexShrink: 0 },
  selectedSegmentLabel: getIconChipTabStyles(mode).selectedLabel,
  label: {
    color: colors.text,
    fontSize: 12,
  },
  optionLabel: {
    flexShrink: 0,
    fontWeight: '600',
    textAlign: 'center',
  },
}));
