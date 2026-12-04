/**
 * @file
 * 재료 위치의 경로를 표시하고, 위치 미지정 목록에서는 냉장고 아이콘으로 원래 위치 경로를 시작한다.
 */
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles, spacing } from '@/theme/tokens';

export function IngredientLocationBreadcrumb({ path, sectionHeader = false, showFridgeIcon = false }: {
  path: readonly string[]; sectionHeader?: boolean; showFridgeIcon?: boolean;
}) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);

  return (
    <View accessible={sectionHeader || undefined} accessibilityRole={sectionHeader ? 'header' : undefined}
      accessibilityLabel={sectionHeader ? path.join(', ') : undefined}
      style={[styles.location, showFridgeIcon && styles.fridgePath]}>
      {showFridgeIcon ? (
        <View style={styles.fridgeIconCircle}>
          <Image source={require('../../../../assets/tab-fridge-filled.svg')} style={styles.fridgeIcon}
            contentFit="contain" tintColor={colors.chilled} accessible={false} />
        </View>
      ) : null}
      {path.map((part, index) => (
        <View key={index} style={styles.part}>
          {showFridgeIcon || index > 0 ? <Image source={require('../../../../assets/chevron-left.svg')}
            style={[styles.chevron, showFridgeIcon && styles.fridgeChevron]} contentFit="contain"
            tintColor={colors.chilled} accessible={false} /> : null}
          <Text style={[styles.text, showFridgeIcon && styles.fridgePathText]}>{part}</Text>
        </View>
      ))}
    </View>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  location: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs, backgroundColor: colors.chilledBackground },
  fridgePath: { backgroundColor: 'transparent', rowGap: spacing.xs },
  fridgeIconCircle: { width: 28, height: 28, borderRadius: 14, alignItems: 'center',
    justifyContent: 'center', backgroundColor: colors.chilledBackground },
  fridgeIcon: { width: 20, height: 20 },
  chevron: { width: 16, height: 16, transform: [{ scaleX: -1 }] },
  fridgeChevron: { width: 18, height: 18, marginHorizontal: 4 },
  part: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  text: { color: colors.chilled, fontSize: 14, lineHeight: 21, fontWeight: '600', flexShrink: 1 },
  fridgePathText: { fontWeight: '400' },
}));
