/**
 * @file
 * 재료 목록과 검색 결과에서 위치 경로를 냉장고 아이콘과 함께 표시한다.
 */
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles, spacing } from '@/theme/tokens';

export function IngredientLocationBreadcrumb({ path, sectionHeader = false }: {
  path: readonly string[]; sectionHeader?: boolean;
}) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);

  return (
    <View accessible={sectionHeader || undefined} accessibilityRole={sectionHeader ? 'header' : undefined}
      accessibilityLabel={sectionHeader ? path.join(', ') : undefined}
      style={styles.location}>
      <View style={styles.fridgeIconCircle}>
        <Image source={require('../../../../assets/tab-fridge-filled.svg')} style={styles.fridgeIcon}
          contentFit="contain" tintColor={colors.chilled} accessible={false} />
      </View>
      {path.map((part, index) => (
        <View key={index} style={styles.part}>
          <Image source={require('../../../../assets/chevron-left.svg')}
            style={styles.chevron} contentFit="contain" tintColor={colors.chilled} accessible={false} />
          <Text style={styles.text}>{part}</Text>
        </View>
      ))}
    </View>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  location: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs, rowGap: spacing.xs },
  fridgeIconCircle: { width: 28, height: 28, borderRadius: 14, alignItems: 'center',
    justifyContent: 'center', backgroundColor: colors.chilledBackground },
  fridgeIcon: { width: 20, height: 20 },
  chevron: { width: 18, height: 18, marginHorizontal: 4, transform: [{ scaleX: -1 }] },
  part: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  text: { color: colors.chilled, fontSize: 14, lineHeight: 21, flexShrink: 1 },
}));
