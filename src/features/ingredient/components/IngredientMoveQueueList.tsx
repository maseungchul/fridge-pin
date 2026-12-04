/**
 * @file
 * 이동 대기와 위치 지정 필요 목록의 재료를 출발 위치별로 묶어 표시한다.
 * 관리 시트와 가져오기 패널에서 같은 목록과 선택 동작을 사용한다.
 */
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Alert, Modal, Pressable, SectionList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BottomSheetSectionList } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { SelectionToolbar, SelectionToolbarButton } from '@/components/SelectionToolbar';
import { EmptyListState } from '@/components/EmptyListState';
import { ListCountSummary } from '@/components/ListCountSummary';
import type { UnassignedIngredient } from '@/db/ingredientRepository';
import { getIngredientLocationPath } from '@/features/fridge/model/fridgeLayout';
import type { FridgeLayout } from '@/features/fridge/model/fridgeLayout';
import { IngredientLocationBreadcrumb } from '@/features/ingredient/components/IngredientLocationBreadcrumb';
import type { Ingredient } from '@/features/ingredient/model/ingredient';
import { getIngredientExpirationStatus } from '@/features/ingredient/model/ingredient';
import { spacing, createThemedStyles, listItemTypography } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useTranslation } from '@/i18n/LanguageProvider';
import { getErrorMessage } from '@/i18n/errors';
import { formatDate } from '@/i18n/translations';
import type { Translator } from '@/i18n/translations';
import { COMPACT_HEADER_ICON_INSET, COMPACT_HEADER_ICON_SIZE, HEADER_CONTENT_HEIGHT, getCompactHeaderStyles } from '@/theme/headerStyles';

export function useMoveQueueSelection(initialIds: string[] | null = null) {
  const [selectedIds, setSelectedIds] = useState(initialIds);
  function toggleItem(id: string) {
    setSelectedIds(current => current && (current.includes(id)
      ? current.filter(selectedId => selectedId !== id) : [...current, id]));
  }
  return { selectedIds, setSelectedIds, toggleItem };
}

type QueueSelection = ReturnType<typeof useMoveQueueSelection>;

/** 도면에서 사라진 칸은 저장 당시의 단·열·좌우 정보를 사용한다. */
export function getUnassignedIngredientSourcePath(item: UnassignedIngredient | undefined, t: Translator) {
  if (!item) return;
  const column = item.firstColumn === item.lastColumn ? item.firstColumn : `${item.firstColumn}~${item.lastColumn}`;
  const row = item.doorCount === 1 ? t('fridge.rowLocation', { row: item.rowNumber })
    : t('fridge.columnLocation', { row: item.rowNumber, column });
  const slot = t('fridge.shortSlotName', { index: item.slotNumber });
  const direction = item.drawerNumber ? t(item.drawerNumber === 1 ? 'fridge.left' : 'fridge.right') : null;
  return [row, item.isBody ? t('fridge.body') : t('fridge.doorPocket'), direction ? `${slot} · ${direction}` : slot];
}

export function IngredientMoveQueueHeader({ ingredients, selection, disabled, unassigned }: {
  ingredients: Ingredient[];
  selection: QueueSelection;
  disabled: boolean;
  unassigned?: boolean;
}) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const { selectedIds, setSelectedIds } = selection;
  const allSelected = ingredients.length > 0 && ingredients.every(item => selectedIds?.includes(item.id));
  const title = t(unassigned ? 'unassigned.label' : 'queue.pending');
  const helpButton = useRef<ComponentRef<typeof View>>(null);
  const [helpAnchor, setHelpAnchor] = useState<{ x: number; bottom: number } | null>(null);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const minLeft = insets.left + spacing.md;
  const maxRight = width - insets.right - spacing.md;
  const tooltipWidth = Math.min(280, maxRight - minLeft);
  const tooltipLeft = helpAnchor ? Math.max(minLeft, Math.min(helpAnchor.x - tooltipWidth / 2, maxRight - tooltipWidth)) : minLeft;

  function openHelp() {
    helpButton.current?.measureInWindow((x, y, buttonWidth, buttonHeight) => {
      if (buttonWidth > 0) setHelpAnchor({ x: x + buttonWidth / 2, bottom: y + buttonHeight });
    });
  }

  function closeHelp() {
    setHelpAnchor(null);
  }

  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t(selectedIds ? 'ingredient.selectAll' : 'ingredient.select')}
          accessibilityState={{ disabled: disabled || ingredients.length === 0, ...(selectedIds ? { selected: allSelected } : {}) }}
          disabled={disabled || ingredients.length === 0} style={styles.headerButton}
          onPress={() => setSelectedIds(selectedIds && !allSelected ? ingredients.map(item => item.id) : [])}>
          <Image source={selectedIds ? require('../../../../assets/ingredient-select-all.svg') : require('../../../../assets/ingredient-select.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={allSelected ? colors.chilled : colors.text} accessible={false} />
        </FeedbackPressable>
      </View>
      <View style={styles.titleGroup}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.title}>{title}</Text>
        {unassigned ? (
          <View ref={helpButton} collapsable={false}>
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('unassigned.help')}
              accessibilityState={{ expanded: helpAnchor !== null }} onPress={openHelp} style={styles.helpButton}>
              <View style={styles.helpIcon} accessible={false}>
                <Text allowFontScaling={false} style={styles.helpMark}>?</Text>
              </View>
            </FeedbackPressable>
          </View>
        ) : null}
      </View>
      {helpAnchor ? (
        // 바깥 터치는 말풍선만 닫고 시트의 버튼이나 목록으로 전달하지 않는다.
        <Modal transparent visible animationType="fade" presentationStyle="overFullScreen"
          statusBarTranslucent navigationBarTranslucent onRequestClose={closeHelp}>
          <View style={styles.helpOverlay} accessibilityViewIsModal onAccessibilityEscape={closeHelp}>
            <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button"
              accessibilityLabel={t('common.close')} onPress={closeHelp} />
            <View style={[styles.helpBubble, {
              width: tooltipWidth,
              top: helpAnchor.bottom + spacing.xs,
              left: tooltipLeft,
            }]}>
              <View pointerEvents="none" style={[styles.helpPointer, {
                left: Math.max(12, Math.min(helpAnchor.x - tooltipLeft - 4, tooltipWidth - 20)),
              }]} />
              <Text accessibilityLiveRegion="polite" style={styles.helpText}>
                {t(ingredients.length > 0 ? 'unassigned.guide' : 'unassigned.emptyGuide')}
              </Text>
            </View>
          </View>
        </Modal>
      ) : null}
      <View style={styles.headerRight}>
        {selectedIds ? (
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('ingredient.cancelSelection')}
            disabled={disabled} onPress={() => setSelectedIds(null)} style={styles.headerButton}>
            <Image source={require('../../../../assets/ingredient-close.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={colors.text} accessible={false} />
          </FeedbackPressable>
        ) : null}
      </View>
    </View>
  );
}

interface IngredientMoveQueueListProps {
  fullScreen?: boolean;
  ingredients: Ingredient[];
  layout?: FridgeLayout;
  disabled: boolean;
  selection: QueueSelection;
  onRemove?: (ids: string[]) => void | Promise<void>;
  onAssign?: (ids: string[]) => void;
  getSourcePath?: (id: string) => string[] | undefined;
}

export function IngredientMoveQueueList({ fullScreen = false, ingredients, layout, disabled, selection, onRemove, onAssign,
  getSourcePath }: IngredientMoveQueueListProps) {
  const { mode, colors, ingredientBadgeColors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const List = fullScreen ? SectionList : BottomSheetSectionList;
  const removalPending = useRef(false);
  const { selectedIds, setSelectedIds, toggleItem } = selection;
  const unassigned = !!getSourcePath;
  const targets = ingredients.filter(item => selectedIds?.includes(item.id));

  function requestRemoval() {
    if (!onRemove || disabled || targets.length === 0 || removalPending.current) return;
    removalPending.current = true;
    Alert.alert(t('common.warning'), t(unassigned ? 'ingredient.deleteSelectedConfirm' : 'queue.deleteSelectedConfirm', { count: targets.length }), [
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
      <ListCountSummary total={ingredients.length}
        selectedCount={selectedIds ? targets.length : undefined} />
      <List sections={sections} extraData={selectedIds} keyExtractor={item => item.id} stickySectionHeadersEnabled
        showsVerticalScrollIndicator indicatorStyle={mode === 'dark' ? 'white' : 'black'} automaticallyAdjustsScrollIndicatorInsets={false}
        scrollIndicatorInsets={{ top: 0, bottom: spacing.md + (selectedIds && onRemove ? 0 : insets.bottom), left: 0, right: spacing.xs }}
        style={[styles.list, ingredients.length > 0 && styles.listWithCount]}
        contentContainerStyle={[ingredients.length === 0 ? styles.empty : undefined, { paddingBottom: selectedIds && onRemove ? 0 : insets.bottom }]}
        ListEmptyComponent={<EmptyListState message={t(unassigned ? 'unassigned.emptyTitle' : onRemove ? 'queue.emptyTitle' : 'queue.importEmpty')}
          description={unassigned ? (onRemove ? undefined : t('unassigned.emptyGuide')) : t('queue.emptyGuide')} />}
        renderSectionHeader={({ section }) => <View style={styles.sectionHeader}>
          <IngredientLocationBreadcrumb path={section.path} sectionHeader />
        </View>}
        renderSectionFooter={({ section }) => section === sections[sections.length - 1]
          ? null : <View style={styles.sectionSpacing} />}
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
            <FeedbackPressable feedback="none" accessibilityRole="checkbox" accessibilityLabel={t('ingredient.selectItem', { name: item.name })}
              accessibilityHint={section.title} accessibilityValue={{ text: `${item.quantity}, ${expiration.label}` }}
              accessibilityState={{ checked, disabled }} disabled={disabled}
              onPress={() => toggleItem(item.id)}
              style={[styles.item, styles.selectableItem]} contentStyle={styles.selectableRow} scaleContentStyle={styles.selectableDetails}
              leadingContent={<View style={styles.selectionCircleContainer}>
                {checked ? <Image source={require('../../../../assets/selection-checked-filled.svg')} style={{ width: 24, height: 24 }} contentFit="contain" tintColor={colors.chilled} accessible={false} />
                  : <View style={styles.selectionCircle} />}
              </View>}>
              {details}
            </FeedbackPressable>
          ) : <View style={styles.item}>{details}</View>;
        }} />
      {selectedIds && onRemove ? (
        <SelectionToolbar compact>
          {onAssign ? (
            <SelectionToolbarButton icon="map-marker-outline" label={t(unassigned ? 'unassigned.choose' : 'queue.choosePosition')}
              disabled={disabled || targets.length === 0}
              onPress={() => {
                if (!removalPending.current) onAssign(targets.map(item => item.id));
              }} />
          ) : null}
          <SelectionToolbarButton icon="trash-can-outline" label={t('common.delete')}
            accessibilityLabel={t(unassigned ? 'ingredient.deleteSelected' : 'queue.deleteSelected')}
            disabled={disabled || targets.length === 0} destructive onPress={requestRemoval} />
        </SelectionToolbar>
      ) : null}
    </>
  );
}

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  header: { ...getCompactHeaderStyles(mode).header, gap: 0 },
  title: { ...getCompactHeaderStyles(mode).title, flexShrink: 1, textAlign: 'center' },
  titleGroup: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  headerLeft: { flexDirection: 'row', marginLeft: -COMPACT_HEADER_ICON_INSET },
  headerRight: { width: HEADER_CONTENT_HEIGHT, marginRight: -COMPACT_HEADER_ICON_INSET, alignItems: 'flex-end' },
  headerButton: { width: HEADER_CONTENT_HEIGHT, height: HEADER_CONTENT_HEIGHT, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1 },
  listWithCount: { marginTop: 3 },
  sectionHeader: { paddingBottom: 3, backgroundColor: colors.surface },
  sectionSpacing: { height: spacing.lg },
  helpButton: { width: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  helpIcon: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.textMuted,
    alignItems: 'center', justifyContent: 'center' },
  helpMark: { color: colors.textMuted, fontSize: 12, lineHeight: 14, fontWeight: '700', includeFontPadding: false },
  helpOverlay: { flex: 1 },
  helpBubble: { position: 'absolute', paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.sage, backgroundColor: colors.chilledBackground },
  helpPointer: { position: 'absolute', top: -4, width: 8, height: 8, transform: [{ rotate: '45deg' }],
    backgroundColor: colors.chilledBackground, borderColor: colors.sage,
    borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth },
  helpText: { color: colors.text, fontSize: 14, lineHeight: 21 },
  selectableRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  selectableItem: { flexDirection: 'column', alignItems: 'stretch' },
  selectableDetails: { flex: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.md,
    paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  labels: { flex: 1, gap: spacing.xs },
  name: { ...listItemTypography.name, color: colors.text },
  quantity: listItemTypography.quantity,
  detail: { ...listItemTypography.detail, color: colors.textMuted },
  selectionCircleContainer: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  selectionCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.textMuted },
  empty: { flexGrow: 1, justifyContent: 'center' },
}));
