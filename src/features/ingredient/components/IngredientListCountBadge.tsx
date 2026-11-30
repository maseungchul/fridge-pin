/**
 * @file
 * 재료 검색과 목록 헤더에서 건수를 같은 배지로 표시한다.
 */
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles, spacing } from '@/theme/tokens';

export function IngredientListCountBadge({ count }: { count: number }) {
  const { mode } = useAppTheme();
  const styles = getStyles(mode);

  return (
    <View style={styles.badge}>
      <Text style={styles.count}>{count}</Text>
    </View>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  badge: { minWidth: 28, minHeight: 22, paddingHorizontal: spacing.sm, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.border },
  count: { color: colors.text, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
}));
