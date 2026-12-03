/**
 * @file
 * 도면·칸의 기한 상태별 재료 건수를 호출자가 정한 위치에 묶어 표시한다.
 * 홈은 세로·내부는 가로로 상태색을 연결하고, 범례는 숫자 없이 큰 상태 아이콘을 사용한다.
 */
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import type { IngredientCounts } from '@/features/ingredient/model/ingredient';
import { useAppTheme } from '@/theme/ThemeProvider';
import { defaultTranslate } from '@/i18n/translations';
import type { Translator } from '@/i18n/translations';

export const INGREDIENT_BADGE_SIZE = 28;
const countBadgeSize = 30;
const countBadgeGap = 2;
const badgeKinds = ['normal', 'warning', 'expired', 'unknown'] as const;
// 도면에서 쓰는 상태 모양을 범례에서도 같은 SVG로 표시한다.
const badgeIcons = {
  normal: require('../../../../assets/ingredient-badge-normal.svg'),
  warning: require('../../../../assets/ingredient-badge-warning.svg'),
  expired: require('../../../../assets/ingredient-badge-expired.svg'),
  unknown: require('../../../../assets/ingredient-badge-unknown.svg'),
};
// 라이트 모드의 게이지는 상태별 배경과 같은 계열의 밝은 색으로 표시한다.
const lightGaugeColors = {
  normal: '#C5E4CE',
  warning: '#FFDBB5',
  expired: '#FFD0D1',
  unknown: '#E0E0D8',
};
// 다크 모드에서도 배경과 같은 계열의 어두운 색으로 게이지와 숫자를 표시한다.
const darkGaugeColors = {
  normal: '#294B34',
  warning: '#663A1B',
  expired: '#683138',
  unknown: '#414A46',
};

/** 색을 구별하지 못하는 경우에도 실제 건수와 기한 상태를 함께 안내한다. */
export function getIngredientCountLabel(counts: IngredientCounts, t: Translator = defaultTranslate) {
  return [t('counts.total', { count: counts.total }),
    ...(counts.normal > 0 ? [t('counts.normal', { count: counts.normal })] : []),
    ...(counts.warning > 0 ? [t('counts.warning', { count: counts.warning })] : []),
    ...(counts.expired > 0 ? [t('counts.expired', { count: counts.expired })] : []),
    ...(counts.unknown > 0 ? [t('counts.unknown', { count: counts.unknown })] : []),
  ].join(', ');
}

export function IngredientCountBadge({ count, kind }: {
  count?: number; kind: typeof badgeKinds[number];
}) {
  const { mode, ingredientBadgeColors } = useAppTheme();
  const backgroundColor = ingredientBadgeColors[kind];
  const color = mode === 'light' ? lightGaugeColors[kind] : darkGaugeColors[kind];
  const isOverflow = count !== undefined && count > 99;
  const iconSize = count === undefined ? 24 : countBadgeSize + 1;
  // 문을 열 때 새 도면이 같은 배지를 그리므로 디코딩한 아이콘을 메모리에서 재사용한다.
  return (
    <View style={[styles.badge, count === undefined && styles.legendBadge, { backgroundColor }]}>
      <Image source={badgeIcons[kind]} contentFit="contain" tintColor={color} cachePolicy="memory-disk"
        style={[count !== undefined && styles.countIcon, { width: iconSize, height: iconSize }]} accessible={false} />
      {count !== undefined ? (
        <Text style={[styles.count, { color }]} numberOfLines={1} maxFontSizeMultiplier={1}>{isOverflow ? '99+' : count}</Text>
      ) : null}
    </View>
  );
}

export function IngredientCountBadges({ counts, placement = 'center', direction = 'vertical', twoColumns = false, style }: {
  counts: IngredientCounts;
  placement?: 'center' | 'center-left' | 'top-left' | 'top-right';
  direction?: 'vertical' | 'horizontal';
  twoColumns?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  if (counts.total === 0) return null;
  const upper = placement === 'top-left' || placement === 'top-right';
  const alignment = placement === 'top-right' ? 'flex-end' : 'flex-start';
  const visibleKinds = badgeKinds.filter(kind => counts[kind] > 0);
  const renderBadge = (kind: typeof badgeKinds[number]) => (
    <IngredientCountBadge key={kind} count={counts[kind]} kind={kind} />
  );
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.center, placement !== 'center' && { alignItems: alignment },
        upper && { justifyContent: 'flex-start' }, style]}>
      <View style={[styles.badges, placement === 'center-left' && styles.leftRows,
        !twoColumns && direction === 'horizontal' && styles.horizontalBadges,
        !twoColumns && direction === 'horizontal' && placement === 'center' && styles.centeredRows]}>
        {twoColumns ? (
          <>
            <View style={styles.badgeRow}>{visibleKinds.slice(0, 2).map(renderBadge)}</View>
            {visibleKinds.length > 2 && <View style={styles.badgeRow}>{visibleKinds.slice(2).map(renderBadge)}</View>}
          </>
        ) : visibleKinds.map(renderBadge)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  badges: {
    maxWidth: '100%', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: countBadgeGap,
  },
  // 좁은 수납칸에서는 배지를 두 줄로 배치해 본체 너비에 영향을 주지 않는다.
  horizontalBadges: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  centeredRows: { justifyContent: 'center' },
  leftRows: { alignItems: 'flex-start' },
  badgeRow: { flexDirection: 'row', gap: countBadgeGap },
  badge: { width: countBadgeSize, height: countBadgeSize, borderRadius: countBadgeSize / 2, alignItems: 'center', justifyContent: 'center' },
  legendBadge: {
    width: INGREDIENT_BADGE_SIZE, height: INGREDIENT_BADGE_SIZE, borderRadius: INGREDIENT_BADGE_SIZE / 2,
  },
  countIcon: { position: 'absolute' },
  count: { textAlign: 'center', fontSize: 10, textAlignVertical: 'center',
    fontWeight: '700', fontVariant: ['tabular-nums'], includeFontPadding: false },
});
