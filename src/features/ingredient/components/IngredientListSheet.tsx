/**
 * @file
 * 선택한 칸의 재료 목록과 그 칸으로 가져올 수 있는 항목을 같은 시트에 표시한다.
 * 저장된 재료와 이동 결과를 홈 도면에 전달해 배지를 갱신한다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, BackHandler, Keyboard, StyleSheet, Text, useAnimatedValue, useWindowDimensions, View } from 'react-native';
import { BottomSheetFlatList as FlatList } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet } from '@/features/ingredient/components/BottomSheet';
import type { BottomSheetRef } from '@/features/ingredient/components/BottomSheet';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { IconChipTabs } from '@/components/IconChipTabs';
import { SelectionToolbar, SelectionToolbarButton } from '@/components/SelectionToolbar';
import { EmptyListState } from '@/components/EmptyListState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useToast } from '@/components/ToastProvider';
import { alertTitles } from '@/constants/alertTitles';
import { assignIngredients, consumeIngredients, deleteIngredients, getIngredientsByPosition, moveIngredients } from '@/db/ingredientRepository';
import type { UnassignedIngredient } from '@/db/ingredientRepository';
import { getShoppingItems, preparePurchasedIngredientRegistrations, registerPurchasedIngredients } from '@/db/shoppingRepository';
import type { PurchasedShoppingItem } from '@/db/shoppingRepository';
import type { FridgeLayout, SlotPosition, StorageMode } from '@/features/fridge/model/fridgeLayout';
import type { Ingredient, IngredientImportRequest } from '@/features/ingredient/model/ingredient';
import { getIngredientExpirationStatus } from '@/features/ingredient/model/ingredient';
import { getUnassignedIngredientSourcePath, IngredientMoveQueueList, useMoveQueueSelection } from '@/features/ingredient/components/IngredientMoveQueueList';
import { useIngredientMoveQueue } from '@/features/ingredient/IngredientMoveQueueProvider';
import { PurchasedItemPicker } from '@/features/shopping/components/PurchasedItemPicker';
import { spacing, createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import { HEADER_CONTENT_HEIGHT, COMPACT_HEADER_ICON_INSET, COMPACT_HEADER_ICON_SIZE, getCompactHeaderStyles } from '@/theme/headerStyles';
import { useTranslation } from '@/i18n/LanguageProvider';
import { getErrorMessage } from '@/i18n/errors';

interface IngredientListSheetProps {
  position: SlotPosition;
  storageMode?: StorageMode | null;
  layout: FridgeLayout;
  allIngredients: Ingredient[];
  unassignedIngredients: UnassignedIngredient[];
  initialImport?: IngredientImportRequest | null;
  onClose: () => void;
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  onOpenForm: (ingredient?: Ingredient) => void;
  isFormOpen: boolean;
  formResultVersion: number;
  onDeleted?: (ingredientId: string) => void;
  onConsumed?: () => void;
  onMoved?: (ingredients: Ingredient[]) => void;
  onAssigned: (ingredients: Ingredient[]) => void;
  onRegistered: (ingredients: Ingredient[]) => void;
}

const importTabs = [
  { id: 'queue', label: 'queue.pending' },
  { id: 'unassigned', label: 'unassigned.label' },
  { id: 'purchased', label: 'shopping.purchasedTab' },
] as const;

type ImportSource = (typeof importTabs)[number]['id'];

export function IngredientListSheet({ position, storageMode, layout, allIngredients, unassignedIngredients, initialImport,
  initialIndex, onIndexChange, onClose, onOpenForm, isFormOpen, formResultVersion, onDeleted, onConsumed, onMoved, onAssigned,
  onRegistered }: IngredientListSheetProps) {
  const { mode, colors, ingredientBadgeColors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const showToast = useToast();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const moveQueue = useIngredientMoveQueue();
  const importSelection = useMoveQueueSelection(initialImport?.ids ?? []);
  const { selectedIds: importIds, setSelectedIds: setImportIds, toggleItem: toggleImportItem } = importSelection;
  const sheetRef = useRef<BottomSheetRef>(null);
  const formRequest = useRef<{ ingredient?: Ingredient } | null>(null);
  const deleting = useRef(false);
  const importing = useRef(false);
  const transition = useRef<{ active: boolean; animation?: Animated.CompositeAnimation }>({ active: false });
  const panelProgress = useAnimatedValue(initialImport ? 1 : 0);
  const { width: windowWidth } = useWindowDimensions();
  const [pageWidth, setPageWidth] = useState(windowWidth);
  const [isChanging, setIsChanging] = useState(false);
  const [isSecondaryOpen, setIsSecondaryOpen] = useState(!!initialImport);
  const [importSource, setImportSource] = useState<ImportSource>(initialImport?.source ?? 'queue');
  const [purchasedItems, setPurchasedItems] = useState<PurchasedShoppingItem[] | null>();
  const [purchasedReloadCount, setPurchasedReloadCount] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const isBusy = isFormOpen || isDeleting || isImporting;
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<{ requestKey: string; ingredients: Ingredient[]; error: 'ingredient.loadError' | null } | null>(null);
  const { slotId } = position;
  const drawerNumber = position.drawerNumber ?? 0;
  const requestKey = `${slotId}:${drawerNumber}:${reloadCount}:${formResultVersion}`;
  const currentResult = result?.requestKey === requestKey ? result : null;
  const ingredients = currentResult?.ingredients ?? [];
  const error = currentResult?.error ?? null;
  const isLoading = currentResult === null;
  const selectedIngredients = ingredients.filter(item => selectedIds.includes(item.id));
  const allSelected = ingredients.length > 0 && selectedIngredients.length === ingredients.length;
  const queuedIngredients = moveQueue.ingredientIds.flatMap(id => {
    const item = allIngredients.find(ingredient => ingredient.id === id);
    return item && (item.slotId !== slotId || item.drawerNumber !== drawerNumber) ? [item] : [];
  });
  const importItems = importSource === 'queue' ? queuedIngredients
    : importSource === 'unassigned' ? unassignedIngredients : purchasedItems ?? [];
  const importTargets = importItems.filter(item => importIds?.includes(item.id));
  const allImportItemsSelected = importItems.length > 0 && importTargets.length === importItems.length;

  useEffect(() => {
    if (!isSecondaryOpen || importSource !== 'purchased') return;
    let active = true;
    void getShoppingItems(db).then(items => {
      if (active) setPurchasedItems(items.filter((item): item is PurchasedShoppingItem => item.purchasedAt !== null));
    }, () => {
      if (active) setPurchasedItems(null);
    });
    return () => { active = false; };
  }, [db, importSource, isSecondaryOpen, purchasedReloadCount]);

  useEffect(() => {
    let active = true;
    async function loadIngredients() {
      try {
        const ingredients = await getIngredientsByPosition(db, { slotId, drawerNumber });
        if (active) setResult({ requestKey, ingredients, error: null });
      } catch {
        if (active) setResult({ requestKey, ingredients: [], error: 'ingredient.loadError' });
      }
    }
    void loadIngredients();
    // 닫기·위치 변경 전에 시작한 조회가 늦게 끝나도 이전 목록을 반영하지 않는다.
    return () => { active = false; };
  }, [db, slotId, drawerNumber, requestKey]);

  useEffect(() => {
    if (isFormOpen || !formRequest.current) return;
    formRequest.current = null;
  }, [isFormOpen]);

  useEffect(() => {
    const currentTransition = transition.current;
    return () => {
      currentTransition.active = false;
      currentTransition.animation?.stop();
    };
  }, []);

  // 제목·버튼·본문을 함께 전환하고 완료 전까지 연속 조작을 막는다.
  const changePanel = useCallback((showSecondary: boolean) => {
    if (transition.current.active || showSecondary === isSecondaryOpen) return;
    Keyboard.dismiss();
    transition.current.active = true;
    setIsChanging(true);
    setIsSecondaryOpen(showSecondary);
    const target = showSecondary ? 1 : 0;
    const animation = Animated.timing(panelProgress, { toValue: target, duration: 240, useNativeDriver: true });
    transition.current.animation = animation;
    animation.start(({ finished }) => {
      if (!transition.current.active) return;
      if (!finished) panelProgress.setValue(target);
      transition.current.active = false;
      setIsChanging(false);
    });
  }, [isSecondaryOpen, panelProgress]);

  function openForm(ingredient?: Ingredient) {
    if (formRequest.current || deleting.current || importing.current || transition.current.active || isSecondaryOpen || isSelecting || isLoading || error !== null) return;
    formRequest.current = { ingredient };
    onOpenForm(ingredient);
  }

  function closeSheet() {
    if (formRequest.current || deleting.current || importing.current || transition.current.active) return;
    Keyboard.dismiss();
    sheetRef.current?.close();
  }

  const returnToList = useCallback(() => {
    if (formRequest.current || deleting.current || importing.current || transition.current.active) return;
    changePanel(false);
  }, [changePanel]);

  useEffect(() => {
    // 저장·전환 중에는 홈의 종료 동작을 막고, 하위 화면에서는 먼저 목록으로 돌아간다.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (formRequest.current || deleting.current || importing.current || transition.current.active) return true;
      if (isSelecting) { setIsSelecting(false); setSelectedIds([]); return true; }
      if (!isSecondaryOpen) return false;
      returnToList();
      return true;
    });
    return () => subscription.remove();
  }, [isSelecting, isSecondaryOpen, returnToList]);

  function requestRemoval(kind: 'delete' | 'consume') {
    if (!canChangeSelection() || !isSelecting || selectedIngredients.length === 0) return;
    // 처리 대상을 확인창에 표시한 선택 목록으로 고정한다.
    const targets = selectedIngredients;
    deleting.current = true;
    setIsDeleting(true);
    let handled = false;
    function unlock() {
      deleting.current = false;
      setIsDeleting(false);
    }
    Alert.alert(t(kind === 'consume' ? alertTitles.info : alertTitles.warning),
      t(kind === 'consume' ? 'ingredient.consumeSelectedConfirm' : 'ingredient.deleteSelectedConfirm', { count: targets.length }), [
      { text: t('common.cancel'), style: 'cancel', onPress: () => {
        if (handled) return;
        handled = true;
        unlock();
      } },
      { text: t(kind === 'consume' ? 'ingredient.consume' : 'common.delete'), style: kind === 'consume' ? 'default' : 'destructive', onPress: async () => {
        if (handled) return;
        handled = true;
        let hasShoppingDuplicates = false;
        try {
          if (kind === 'consume') hasShoppingDuplicates = await consumeIngredients(db, targets);
          else await deleteIngredients(db, targets);
        } catch (error) {
          unlock();
          Alert.alert(t(alertTitles.error), getErrorMessage(error, t, t(kind === 'consume' ? 'ingredient.consumeError' : 'ingredient.deleteError')), [{ text: t('common.ok') }]);
          return;
        }
        setResult(current => current?.requestKey === requestKey
          ? { ...current, ingredients: current.ingredients.filter(item => !targets.some(target => target.id === item.id)) } : current);
        for (const ingredient of targets) {
          moveQueue.remove(ingredient.id);
          onDeleted?.(ingredient.id);
        }
        setIsSelecting(false);
        setSelectedIds([]);
        if (kind === 'consume') {
          onConsumed?.();
          showToast(t(hasShoppingDuplicates ? 'ingredient.consumedWithShoppingDuplicates' : 'ingredient.consumed'));
        }
        unlock();
      } },
    ], { cancelable: false });
  }

  function canChangeSelection() {
    return !formRequest.current && !deleting.current && !importing.current && !transition.current.active
      && !isSecondaryOpen && !isLoading && error === null;
  }

  function toggleSelectionMode() {
    if (!canChangeSelection()) return;
    setIsSelecting(current => !current);
    setSelectedIds([]);

  }

  function toggleIngredient(id: string) {
    if (!canChangeSelection() || !isSelecting) return;
    setSelectedIds(current => current.includes(id) ? current.filter(candidate => candidate !== id) : [...current, id]);
  }

  function enqueueSelectedIngredients() {
    if (!canChangeSelection() || !isSelecting || selectedIngredients.length === 0) return;
    for (const ingredient of selectedIngredients) moveQueue.add(ingredient.id);
    setIsSelecting(false);
    setSelectedIds([]);

  }

  function openImportPanel() {
    if (formRequest.current || deleting.current || importing.current || transition.current.active || isSecondaryOpen || isSelecting) return;
    setImportIds([]);
    if (importSource === 'purchased') setPurchasedItems(undefined);
    changePanel(true);
  }

  function changeImportSource(source: ImportSource) {
    if (source === importSource || importing.current || transition.current.active) return;
    setImportIds([]);
    if (source === 'purchased') setPurchasedItems(undefined);
    setImportSource(source);
  }

  function reloadPurchasedItems() {
    setPurchasedItems(undefined);
    setPurchasedReloadCount(count => count + 1);
  }

  async function importSelected() {
    if (importing.current || transition.current.active || !isSecondaryOpen || importTargets.length === 0) return;
    importing.current = true;
    setIsImporting(true);
    const destination: Pick<Ingredient, 'slotId' | 'drawerNumber'> = { slotId, drawerNumber };
    const selected = new Set(importTargets.map(item => item.id));
    try {
      if (importSource === 'queue') {
        const moved = await moveIngredients(db, queuedIngredients.filter(item => selected.has(item.id)), destination);
        onMoved?.(moved);
        for (const item of moved) moveQueue.remove(item.id);
        showToast(t('queue.moved', { count: moved.length }));
      } else if (importSource === 'unassigned') {
        await assignIngredients(db, [...selected], destination);
        const assigned = unassignedIngredients.filter(item => selected.has(item.id))
          .map(({ id, name, quantity, memo, expirationDate }) => ({ id, name, quantity, memo, expirationDate, ...destination }));
        onAssigned(assigned);
        showToast(t('unassigned.assigned', { count: assigned.length }));
      } else {
        const registrations = preparePurchasedIngredientRegistrations(purchasedItems?.filter(item => selected.has(item.id)) ?? []);
        const registered = await registerPurchasedIngredients(db, registrations, destination);
        setPurchasedItems(current => current?.filter(item => !selected.has(item.id)) ?? current);
        onRegistered(registered);
        showToast(t('shopping.importRegistered', { count: registered.length }));
      }
      setReloadCount(count => count + 1);
      changePanel(false);
    } catch (error) {
      const fallback = importSource === 'queue' ? 'queue.moveError'
        : importSource === 'unassigned' ? 'unassigned.assignError' : 'ingredient.saveError';
      Alert.alert(t(alertTitles.error), getErrorMessage(error, t, t(fallback)), [{ text: t('common.ok') }]);
      if (importSource === 'purchased') reloadPurchasedItems();
    } finally {
      importing.current = false;
      setIsImporting(false);
    }
  }

  return (
    <BottomSheet ref={sheetRef} disabled={isBusy || isChanging} initialIndex={initialIndex} onIndexChange={onIndexChange}
      header={
        <View style={styles.headerViewport}>
          <Animated.View style={[styles.headerTrack, { width: pageWidth * 2, transform: [{
            translateX: panelProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -pageWidth] }),
          }] }]}>
            {([false, true] as const).map(secondary => {
              return (
                <View key={secondary ? 'detail' : 'list'} style={{ width: pageWidth }}
                  pointerEvents={secondary === isSecondaryOpen && !isChanging && !isBusy ? 'auto' : 'none'}
                  accessibilityElementsHidden={secondary !== isSecondaryOpen || isChanging}
                  importantForAccessibility={secondary === isSecondaryOpen && !isChanging ? 'auto' : 'no-hide-descendants'}>
                  {secondary === isSecondaryOpen || isChanging ? (
                    <View style={styles.header}>
                      {secondary ? (
                        <View style={styles.headerActions}>
                          <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('ingredient.back')}
                            disabled={isBusy} interactionBlocked={isChanging} accessibilityState={{ disabled: isBusy || isChanging }}
                            onPress={returnToList} style={[styles.headerIconButton, styles.headerLeftButton]}>
                            <Image source={require('../../../../assets/arrow-left.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={colors.text} accessible={false} />
                          </FeedbackPressable>
                        </View>
                      ) : (
                        <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t(isSelecting ? 'ingredient.selectAll' : 'ingredient.select')}
                          accessibilityState={isSelecting ? { selected: allSelected } : undefined}
                          disabled={isBusy || isLoading || error !== null || ingredients.length === 0} interactionBlocked={isChanging}
                          onPress={() => {
                            if (!canChangeSelection()) return;
                            if (!isSelecting) toggleSelectionMode();
                            else setSelectedIds(allSelected ? [] : ingredients.map(item => item.id));
                          }} style={[styles.headerIconButton, styles.headerLeftButton]}>
                          {isSelecting ? (
                            <Image source={require('../../../../assets/ingredient-select-all.svg')}
                              style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
                              contentFit="contain" tintColor={allSelected ? colors.chilled : colors.text} accessible={false} />
                          ) : (
                            <Image source={require('../../../../assets/ingredient-select.svg')}
                              style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
                              contentFit="contain" tintColor={colors.text} accessible={false} />
                          )}
                        </FeedbackPressable>
                      )}
                      <View style={[styles.heading, !secondary && !isSelecting && styles.headingWithActions]}>
                        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                          style={styles.title}>{t(secondary ? 'ingredient.import' : 'ingredient.list')}</Text>
                      </View>
                      {secondary ? (
                        <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('ingredient.selectAll')}
                          accessibilityState={{ selected: allImportItemsSelected, disabled: isBusy || isChanging || importItems.length === 0 }}
                          disabled={isBusy || importItems.length === 0} interactionBlocked={isChanging}
                          onPress={() => setImportIds(allImportItemsSelected ? [] : importItems.map(item => item.id))}
                          style={[styles.headerIconButton, styles.headerRightButton]}>
                          <Image source={require('../../../../assets/ingredient-select-all.svg')}
                            style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain"
                            tintColor={allImportItemsSelected ? colors.chilled : colors.text} accessible={false} />
                        </FeedbackPressable>
                      ) : isSelecting ? (
                        <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('ingredient.cancelSelection')}
                          disabled={isBusy} interactionBlocked={isChanging} onPress={toggleSelectionMode} style={[styles.headerIconButton, styles.headerRightButton]}>
                          <Image source={require('../../../../assets/ingredient-close.svg')}
                            style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
                            contentFit="contain" tintColor={colors.text} accessible={false} />
                        </FeedbackPressable>
                      ) : (
                        <View style={styles.headerActions}>
                          <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('ingredient.import')}
                            disabled={isBusy} interactionBlocked={isChanging} onPress={openImportPanel} style={styles.headerIconButton}>
                            <Image source={require('../../../../assets/ingredient-import.svg')}
                              style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
                              contentFit="contain" tintColor={colors.text} accessible={false} />
                          </FeedbackPressable>
                          <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('ingredient.add')}
                            accessibilityState={{ disabled: isLoading || error !== null || isChanging || isBusy }} disabled={isLoading || error !== null || isBusy}
                            interactionBlocked={isChanging} onPress={() => openForm()} style={[styles.headerIconButton, styles.headerRightButton]}>
                            <Image source={require('../../../../assets/ingredient-add.svg')}
                              style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
                              contentFit="contain" tintColor={colors.text} accessible={false} />
                          </FeedbackPressable>
                        </View>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Animated.View>
        </View>
      }
      onClose={() => {
        if (deleting.current || importing.current || transition.current.active) return;
        if (!formRequest.current) onClose();
      }}>
        <View style={styles.panel} onAccessibilityEscape={() => {
          if (isSecondaryOpen) returnToList();
          else if (isSelecting) toggleSelectionMode();
          else closeSheet();
        }}>
          <View style={styles.content} onLayout={({ nativeEvent }) => {
            if (nativeEvent.layout.width > 0) setPageWidth(nativeEvent.layout.width);
          }}>
            <Animated.View style={[styles.pageTrack, { width: pageWidth * 2, transform: [{
              translateX: panelProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -pageWidth] }),
            }] }]}>
              {([false, true] as const).map(secondary => {
                return (
                <View key={secondary ? 'detail' : 'list'} style={[styles.page, { width: pageWidth }]}
                  pointerEvents={secondary === isSecondaryOpen && !isChanging && !isBusy ? 'auto' : 'none'}
                  accessibilityElementsHidden={secondary !== isSecondaryOpen || isChanging}
                  importantForAccessibility={secondary === isSecondaryOpen && !isChanging ? 'auto' : 'no-hide-descendants'}>
                  {secondary === isSecondaryOpen || isChanging ? (
                    <>
                      {secondary ? (
                        <IconChipTabs tabs={importTabs.map(tab => ({ ...tab, label: t(tab.label) }))}
                          activeTab={importSource} onChange={changeImportSource} interactionBlocked={isBusy || isChanging}
                          style={styles.importTabs} />
                      ) : null}
                      <View style={styles.pageContent}>
                        {secondary ? importSource !== 'purchased' ? (
                          <IngredientMoveQueueList key={importSource} ingredients={importSource === 'queue' ? queuedIngredients : unassignedIngredients}
                            layout={layout} disabled={isBusy || isChanging} selection={importSelection}
                            getSourcePath={importSource === 'unassigned'
                              ? id => getUnassignedIngredientSourcePath(unassignedIngredients.find(item => item.id === id), t) : undefined} />
                        ) : purchasedItems === undefined ? (
                          <View style={styles.feedback}>
                            <ActivityIndicator color={colors.text} accessibilityLabel={t('ingredient.loading')} />
                          </View>
                        ) : purchasedItems === null ? (
                          <View style={styles.feedback}>
                            <Text accessibilityRole="alert" style={styles.error}>{t('shopping.loadError')}</Text>
                            <PrimaryButton label={t('common.retry')} onPress={reloadPurchasedItems}
                              variant="secondary" style={styles.retryButton} />
                          </View>
                        ) : (
                          <PurchasedItemPicker disabled={isBusy || isChanging} items={purchasedItems} selectedIds={importIds ?? []}
                            onToggle={toggleImportItem} />
                        ) : isLoading ? (
                          <View style={styles.feedback}>
                            <ActivityIndicator color={colors.text} accessibilityLabel={t('ingredient.loading')} />
                          </View>
                        ) : error ? (
                          <View style={styles.feedback}>
                            <Text accessibilityRole="alert" style={styles.error}>{t(error)}</Text>
                            <PrimaryButton label={t('common.retry')} onPress={() => setReloadCount(count => count + 1)}
                              variant="secondary" style={styles.retryButton} />
                          </View>
                        ) : (
                          <FlatList data={ingredients} keyExtractor={item => item.id}
                            extraData={{ isSelecting, selectedIds, queuedIds: moveQueue.ingredientIds }}
                            showsVerticalScrollIndicator indicatorStyle={mode === 'dark' ? 'white' : 'black'} automaticallyAdjustsScrollIndicatorInsets={false}
                            scrollIndicatorInsets={{ top: 0, bottom: spacing.md + (isSelecting ? 0 : insets.bottom), left: 0, right: spacing.xs }}
                            style={styles.list} contentContainerStyle={[ingredients.length === 0 ? styles.emptyList : undefined, { paddingBottom: isSelecting ? 0 : insets.bottom }]}
                            ListEmptyComponent={
                              <EmptyListState storageMode={storageMode} message={t('ingredient.emptyTitle')} description={t('ingredient.emptyDescription')} />
                            }
                            renderItem={({ item }) => {
                              const expiration = getIngredientExpirationStatus(item.expirationDate, undefined, t);
                              const isQueued = moveQueue.ingredientIds.includes(item.id);
                              return (
                                <FeedbackPressable accessibilityRole={isSelecting ? 'checkbox' : 'button'}
                                  accessibilityLabel={t(isSelecting ? 'ingredient.selectItem' : 'ingredient.editItem', { name: item.name })}
                                  accessibilityValue={{ text: `${item.quantity}, ${expiration.label}${item.memo ? `, ${item.memo}` : ''}` }}
                                  accessibilityHint={isSelecting ? t('ingredient.selectionHint') : isQueued ? t('ingredient.queuedHint') : t('ingredient.actionsHint')}
                                  accessibilityState={{ disabled: isBusy || isChanging, ...(isSelecting ? { checked: selectedIds.includes(item.id) } : {}) }}
                                  disabled={isBusy} interactionBlocked={isChanging}
                                  onPress={() => { if (isSelecting) toggleIngredient(item.id); else openForm(item); }}
                                  style={[styles.item, isSelecting && styles.selectableItem, isSelecting && selectedIds.includes(item.id) && styles.selectedItem]}>
                                  {isSelecting ? selectedIds.includes(item.id) ? (
                                    <Image source={require('../../../../assets/selection-checked.svg')} style={{ width: 24, height: 24 }} contentFit="contain" tintColor={colors.chilled} accessible={false} />
                                  ) : <View style={styles.selectionCircleContainer}><View style={styles.selectionCircle} /></View> : null}
                                  <View style={styles.itemDetails}>
                                    <View style={styles.itemHeader}>
                                      <View style={styles.itemTitle}>
                                        <Text style={styles.itemName}>{item.name}<Text style={styles.quantity}>  {item.quantity}</Text></Text>
                                        {isQueued ? <Text style={styles.queuedBadge} accessible={false}>{t('queue.pending')}</Text> : null}
                                      </View>
                                      <Text style={[styles.expirationDate, item.expirationDate !== null && {
                                        color: ingredientBadgeColors[expiration.isExpired ? 'expired' : expiration.isUrgent ? 'warning' : 'normal'],
                                      }]}>{expiration.label}</Text>
                                    </View>
                                    {item.memo ? <Text style={styles.memo}>{item.memo}</Text> : null}
                                  </View>
                                </FeedbackPressable>
                              );
                            }} />
                        )}
                      </View>
                      {secondary ? (
                        <SelectionToolbar compact>
                          <SelectionToolbarButton icon="checkbox-marked-circle-plus-outline"
                            label={t(isImporting ? 'ingredient.importing' : 'ingredient.importHere')}
                            disabled={isBusy || importTargets.length === 0} interactionBlocked={isChanging} onPress={importSelected} />
                        </SelectionToolbar>
                      ) : isSelecting ? (
                        <SelectionToolbar>
                          <SelectionToolbarButton icon="swap-horizontal" label={t('ingredient.enqueueLabel')} accessibilityLabel={t('ingredient.enqueueSelected')}
                            disabled={selectedIngredients.length === 0 || isBusy} interactionBlocked={isChanging} onPress={enqueueSelectedIngredients} />
                          <SelectionToolbarButton icon="sticker-check-outline" label={t('ingredient.consume')} accessibilityLabel={t('ingredient.consumeSelected')}
                            disabled={selectedIngredients.length === 0 || isBusy} interactionBlocked={isChanging} onPress={() => requestRemoval('consume')} />
                          <SelectionToolbarButton icon="trash-can-outline" label={t('common.delete')} accessibilityLabel={t('ingredient.deleteSelected')}
                            disabled={selectedIngredients.length === 0 || isBusy} interactionBlocked={isChanging} destructive onPress={() => requestRemoval('delete')} />
                        </SelectionToolbar>
                      ) : null}
                    </>
                  ) : null}
                </View>
                );
              })}
            </Animated.View>
          </View>
        </View>
    </BottomSheet>
  );
}

const getStyles = createThemedStyles(({ colors, ingredientBadgeColors }, mode) => StyleSheet.create({
  panel: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  headerViewport: { overflow: 'hidden' },
  headerTrack: { flexDirection: 'row' },
  header: {
    ...getCompactHeaderStyles(mode).header,
  },
  heading: { flex: 1, minHeight: HEADER_CONTENT_HEIGHT, justifyContent: 'center' },
  title: { ...getCompactHeaderStyles(mode).title, textAlign: 'center' },
  headerIconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  headerLeftButton: { marginLeft: -COMPACT_HEADER_ICON_INSET },
  headerRightButton: { marginRight: -COMPACT_HEADER_ICON_INSET },
  headingWithActions: { marginLeft: HEADER_CONTENT_HEIGHT },
  headerActions: { flexDirection: 'row' },
  selectionCircleContainer: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  selectionCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.textMuted },
  selectableItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  selectedItem: { backgroundColor: colors.chilledBackground },
  itemDetails: { flex: 1, gap: spacing.xs },
  content: { flex: 1, overflow: 'hidden' },
  pageTrack: { flex: 1, flexDirection: 'row' },
  page: { height: '100%' },
  pageContent: { flex: 1 },
  importTabs: { justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  feedback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  error: { color: colors.error, fontSize: 16, textAlign: 'center' },
  retryButton: { alignSelf: 'stretch' },
  list: { flex: 1 },
  emptyList: { flexGrow: 1, justifyContent: 'center' },
  item: { paddingHorizontal: spacing.md, paddingVertical: spacing.md, gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  itemHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  itemTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  itemName: { flexShrink: 1, color: colors.text, fontSize: 17, lineHeight: 24, fontWeight: '600' },
  queuedBadge: { alignSelf: 'flex-start', color: colors.chilled, backgroundColor: colors.chilledBackground, fontSize: 12, overflow: 'hidden',
    lineHeight: 16, marginTop: 2, paddingHorizontal: spacing.xs, paddingVertical: 2, borderRadius: 6 },
  quantity: { fontSize: 17, fontWeight: '400' },
  memo: { color: colors.textMuted, fontSize: 15 },
  expirationDate: { color: ingredientBadgeColors.unknown, fontSize: 14, lineHeight: 24, textAlign: 'right', fontVariant: ['tabular-nums'] },
}));
