/**
 * @file
 * SelectionCheck는 선택 버튼과 목록 행의 선택 상태를 표시하는 공통 체크 아이콘이다.
 * 미선택 상태에도 같은 너비를 확보하며, 선택 상태의 접근성 정보는 호출자가 관리한다.
 */
import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';

interface SelectionCheckProps {
  selected: boolean;
  variant?: 'plain' | 'circle';
}

/** 체크의 표시 여부만 바꿔 선택 전후에도 버튼 내부 배치를 유지한다. */
export const SelectionCheck = memo(function SelectionCheck({ selected, variant = 'plain' }: SelectionCheckProps) {
  const { colors } = useAppTheme();
  if (variant === 'circle') {
    return (
      <View style={styles.circleContainer} accessible={false}>
        {selected ? (
          <Image source={require('../../assets/selection-checked-filled.svg')} contentFit="contain"
            tintColor={colors.chilled} accessible={false} style={styles.circleContainer} />
        ) : <View style={[styles.circleOutline, { borderColor: colors.textMuted }]} />}
      </View>
    );
  }
  return (
    <Image source={require('../../assets/icon-check.svg')} contentFit="contain" tintColor={colors.text} accessible={false}
      style={[styles.icon, !selected && styles.hidden]} />
  );
});

const styles = StyleSheet.create({
  circleContainer: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  circleOutline: { width: 20, height: 20, borderRadius: 10, borderWidth: 1 },
  icon: {
    width: 16,
    flexShrink: 0,
    height: 16,
  },
  hidden: {
    opacity: 0,
  },
});
