/**
 * @file
 * 목록의 전체 건수와 선택 모드의 선택 건수를 같은 줄에 표시한다.
 */
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from '@/i18n/LanguageProvider';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles, spacing } from '@/theme/tokens';

export function ListCountSummary({ total, selectedCount }: {
  total: number;
  selectedCount?: number;
}) {
  const { t } = useTranslation();
  const { colors, mode } = useAppTheme();
  const styles = getStyles(mode);

  if (total === 0) return null;

  return (
    <View style={styles.summary}>
      {selectedCount !== undefined ? (
        <View style={styles.selection}>
          <Image source={require('../../assets/icon-check.svg')} style={styles.icon}
            contentFit="contain" tintColor={colors.chilled} accessible={false} />
          <Text style={styles.selectedCount}>{t('common.selectedCount', { count: selectedCount })}</Text>
        </View>
      ) : null}
      <Text style={styles.total}>{t('common.totalCount', { count: total })}</Text>
    </View>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginHorizontal: spacing.md, marginTop: spacing.md, paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  total: { marginLeft: 'auto', color: colors.textMuted, fontSize: 13 },
  selection: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  icon: { width: 14, height: 14 },
  selectedCount: { color: colors.chilled, fontSize: 13, fontWeight: '700' },
}));
