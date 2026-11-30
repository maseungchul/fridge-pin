/**
 * @file
 * 이동 대기와 위치 지정 필요 목록의 재료를 출발 위치별로 묶어 표시한다.
 * 목록 종류에 따라 선택한 재료를 대기 목록에서 빼거나, 삭제·새 위치 지정으로 연결한다.
 */
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { BottomSheetSectionList } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { SelectionToolbar, SelectionToolbarButton } from '@/components/SelectionToolbar';
import { EmptyListState } from '@/components/EmptyListState';
import { getIngredientLocationPath } from '@/features/fridge/model/fridgeLayout';
import type { FridgeLayout } from '@/features/fridge/model/fridgeLayout';
import { IngredientLocationBreadcrumb } from '@/features/ingredient/components/IngredientLocationBreadcrumb';
import type { Ingredient } from '@/features/ingredient/model/ingredient';
import { getIngredientExpirationStatus } from '@/features/ingredient/model/ingredient';
import { spacing, createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useTranslation } from '@/i18n/LanguageProvider';
import { getErrorMessage } from '@/i18n/errors';
import { formatDate } from '@/i18n/translations';
import { COMPACT_HEADER_ICON_INSET, COMPACT_HEADER_ICON_SIZE, HEADER_CONTENT_HEIGHT, getCompactHeaderStyles } from '@/theme/headerStyles';

export function useMoveQueueSelection() {
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  return { selectedIds, setSelectedIds };
}

type QueueSelection = ReturnType<typeof useMoveQueueSelection>;

export function IngredientMoveQueueHeader({ ingredients, selection, disabled, onBack, unassigned }: {
  ingredients: Ingredient[];
  selection: QueueSelection;
  disabled: boolean;
  onBack?: () => void;
  unassigned?: boolean;
}) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const { selectedIds, setSelectedIds } = selection;
  const allSelected = ingredients.length > 0 && ingredients.every(item => selectedIds?.includes(item.id));
  const title = t(unassigned ? 'unassigned.title' : 'queue.title', { count: ingredients.length });

  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        {onBack ? (
          <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('ingredient.back')}
            disabled={disabled} onPress={onBack} style={styles.headerButton}>
            <Image source={require('../../../../assets/arrow-left.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={colors.text} accessible={false} />
          </FeedbackPressable>
        ) : null}
        <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t(selectedIds ? 'ingredient.selectAll' : 'ingredient.select')}
          accessibilityState={{ disabled: disabled || ingredients.length === 0, ...(selectedIds ? { selected: allSelected } : {}) }}
          disabled={disabled || ingredients.length === 0} style={styles.headerButton}
          onPress={() => setSelectedIds(selectedIds && !allSelected ? ingredients.map(item => item.id) : [])}>
          <Image source={selectedIds ? require('../../../../assets/ingredient-select-all.svg') : require('../../../../assets/ingredient-select.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={allSelected ? colors.chilled : colors.text} accessible={false} />
        </FeedbackPressable>
      </View>
      {onBack ? (
        <View accessible accessibilityRole="header" accessibilityLabel={ingredients.length > 0 ? title : t('queue.pending')}
          style={styles.titleGroup}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
            style={[styles.title, styles.groupedTitle]}>{t('queue.pending')}</Text>
          {ingredients.length > 0 ? (
            <View style={styles.titleCountBadge}>
              <Text style={styles.titleCount}>{ingredients.length}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
          style={styles.title}>{title}</Text>
      )}
      <View style={[styles.headerRight, onBack && styles.headerRightWithBack]}>
        {selectedIds ? (
          <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('ingredient.cancelSelection')}
            disabled={disabled} onPress={() => setSelectedIds(null)} style={styles.headerButton}>
            <Image source={require('../../../../assets/ingredient-close.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={colors.text} accessible={false} />
          </FeedbackPressable>
        ) : null}
      </View>
    </View>
  );
}

interface IngredientMoveQueueListProps {
  ingredients: Ingredient[];
  layout?: FridgeLayout;
  disabled: boolean;
  selection: QueueSelection;
  onRemove: (ids: string[]) => void | Promise<void>;
  onAssign?: (ids: string[]) => void;
  getSourcePath?: (id: string) => string[] | undefined;
}

export function IngredientMoveQueueList({ ingredients, layout, disabled, selection, onRemove, onAssign,
  getSourcePath }: IngredientMoveQueueListProps) {
  const { mode, colors, ingredientBadgeColors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const removalPending = useRef(false);
  const { selectedIds, setSelectedIds } = selection;
  const targets = ingredients.filter(item => selectedIds?.includes(item.id));

  function requestRemoval() {
    if (disabled || targets.length === 0 || removalPending.current) return;
    removalPending.current = true;
    Alert.alert(t('common.warning'), t(onAssign ? 'ingredient.deleteSelectedConfirm' : 'queue.deleteSelectedConfirm', { count: targets.length }), [
      { text: t('common.cancel'), style: 'cancel', onPress: () => { removalPending.current = false; } },
      { text: t('common.delete'), style: 'destructive', onPress: async () => {
        if (!removalPending.current) return;
        try {
          await onRemove(targets.map(item => item.id));
          setSelectedIds(null);
        } catch (error) {
          Alert.alert(t('common.error'), getErrorMessage(error, t, t('ingredient.deleteError')), [{ text: t('common.ok') }]);
        } finally {
          removalPending.current = false;
        }
      } },
    ], { cancelable: false });
  }
  const sections: { key: string; title: string; path: string[]; data: Ingredient[] }[] = [];
  for (const ingredient of ingredients) {
    const sourcePath = getSourcePath?.(ingredient.id);
    const key = sourcePath?.join(' → ') ?? `${ingredient.slotId}:${ingredient.drawerNumber}`;
    let section = sections.find(candidate => candidate.key === key);
    if (!section) {
      const path = sourcePath ?? (layout && getIngredientLocationPath(layout, ingredient, t)) ?? [t('queue.locationMissing')];
      section = { key, title: path.join(' → '), path, data: [] };
      sections.push(section);
    }
    section.data.push(ingredient);
  }

  return (
    <>
      <BottomSheetSectionList sections={sections} extraData={selectedIds} keyExtractor={item => item.id} stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator indicatorStyle={mode === 'dark' ? 'white' : 'black'} automaticallyAdjustsScrollIndicatorInsets={false}
        scrollIndicatorInsets={{ top: 0, bottom: spacing.md + (selectedIds ? 0 : insets.bottom), left: 0, right: spacing.xs }}
        style={styles.list} contentContainerStyle={[ingredients.length === 0 ? styles.empty : undefined, { paddingBottom: selectedIds ? 0 : insets.bottom }]}
        ListHeaderComponent={onAssign && ingredients.length > 0
          ? <Text style={styles.guide}>{t('unassigned.guide')}</Text> : undefined}
        ListEmptyComponent={<EmptyListState message={t(onAssign ? 'unassigned.emptyTitle' : 'queue.emptyTitle')}
          description={t(onAssign ? 'unassigned.emptyGuide' : 'queue.emptyGuide')} />}
        renderSectionHeader={({ section }) => <View style={section !== sections[0] ? styles.sectionSpacing : undefined}>
          <IngredientLocationBreadcrumb path={section.path} sectionHeader />
        </View>}
        renderItem={({ item, section }) => {
          const expiration = getIngredientExpirationStatus(item.expirationDate, undefined, t);
          const checked = selectedIds?.includes(item.id) ?? false;
          const details = (
            <View style={styles.labels}>
              <Text style={styles.name}>{item.name}<Text style={styles.quantity}>  {item.quantity}</Text></Text>
              {item.memo ? <Text style={styles.detail}>{item.memo}</Text> : null}
              <Text style={[styles.detail, item.expirationDate !== null && {
                color: ingredientBadgeColors[expiration.isExpired ? 'expired' : expiration.isUrgent ? 'warning' : 'normal'],
              }]}>{item.expirationDate ? t('ingredient.expirationLabel', { date: formatDate(item.expirationDate, t) }) : t('ingredient.noExpiration')}</Text>
            </View>
          );
          return selectedIds ? (
            <FeedbackPressable accessibilityRole="checkbox" accessibilityLabel={t('ingredient.selectItem', { name: item.name })}
              accessibilityHint={section.title} accessibilityValue={{ text: `${item.quantity}, ${expiration.label}` }}
              accessibilityState={{ checked, disabled }} disabled={disabled} feedback="none"
              onPress={() => setSelectedIds(current => current && (current.includes(item.id)
                ? current.filter(id => id !== item.id) : [...current, item.id]))}
              style={[styles.item, checked && styles.selectedItem]}>
              <View style={styles.selectionCircleContainer}>
                {checked ? <Image source={require('../../../../assets/selection-checked.svg')} style={{ width: 24, height: 24 }} contentFit="contain" tintColor={colors.chilled} accessible={false} />
                  : <View style={styles.selectionCircle} />}
              </View>
              {details}
            </FeedbackPressable>
          ) : <View style={styles.item}>{details}</View>;
        }} />
      {selectedIds ? (
        <SelectionToolbar compact>
          {onAssign ? (
            <SelectionToolbarButton icon="map-marker-outline" label={t('unassigned.choose')} disabled={disabled || targets.length === 0}
              onPress={() => {
                if (!removalPending.current) onAssign(targets.map(item => item.id));
              }} />
          ) : null}
          <SelectionToolbarButton icon="trash-can-outline" label={t('common.delete')}
            accessibilityLabel={t(onAssign ? 'ingredient.deleteSelected' : 'queue.deleteSelected')}
            disabled={disabled || targets.length === 0} destructive onPress={requestRemoval} />
        </SelectionToolbar>
      ) : null}
    </>
  );
}

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  header: { ...getCompactHeaderStyles(mode).header, gap: 0 },
  title: { ...getCompactHeaderStyles(mode).title, flex: 1, textAlign: 'center' },
  titleGroup: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.xs },
  groupedTitle: { flex: 0, flexShrink: 1 },
  titleCountBadge: { minWidth: 18, minHeight: 18, paddingHorizontal: spacing.xs, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text, transform: [{ translateY: -7 }] },
  titleCount: { color: colors.background, fontSize: 12, lineHeight: 16,
    fontWeight: '700', includeFontPadding: false },
  headerLeft: { flexDirection: 'row', marginLeft: -COMPACT_HEADER_ICON_INSET },
  headerRight: { width: HEADER_CONTENT_HEIGHT, marginRight: -COMPACT_HEADER_ICON_INSET, alignItems: 'flex-end' },
  headerRightWithBack: { width: HEADER_CONTENT_HEIGHT * 2 },
  headerButton: { width: HEADER_CONTENT_HEIGHT, height: HEADER_CONTENT_HEIGHT, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1 },
  sectionSpacing: { paddingTop: spacing.lg },
  guide: { padding: spacing.md, color: colors.textMuted, fontSize: 14, lineHeight: 21 },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md,
    paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  labels: { flex: 1, gap: spacing.xs },
  name: { color: colors.text, fontSize: 16 },
  quantity: { color: colors.text, fontSize: 14 },
  detail: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  selectedItem: { backgroundColor: colors.chilledBackground },
  selectionCircleContainer: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  selectionCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.textMuted },
  empty: { flexGrow: 1, justifyContent: 'center' },
}));
