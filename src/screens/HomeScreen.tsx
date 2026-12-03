/**
 * @file
 * 저장된 냉장고를 공통 도면으로 표시하며, 홈에서는 영역 대신 개별 수납 칸을 선택한다.
 * 칸 선택으로 재료 목록을 열고, 미등록 상태에서는 안내·등록 버튼을 표시한다.
 */
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CompositeScreenProps } from '@react-navigation/native';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, RefObject } from 'react';
import { MaskedView } from '@expo/ui/community/masked-view';
import { ActivityIndicator, Alert, Animated, AppState, BackHandler, Easing, ScrollView, StyleSheet, Text, View, useAnimatedValue, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { spacing, createThemedStyles, pressedOpacity } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import { getHeaderStyles } from '@/theme/headerStyles';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/PrimaryButton';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { useToast } from '@/components/ToastProvider';
import { getRefrigerator } from '@/db/refrigeratorRepository';
import { assignIngredients, deleteUnassignedIngredients, getIngredients, getUnassignedIngredients, moveIngredients } from '@/db/ingredientRepository';
import type { UnassignedIngredient } from '@/db/ingredientRepository';
import { getShoppingItems, preparePurchasedIngredientRegistrations, registerPurchasedIngredients } from '@/db/shoppingRepository';
import type { PurchasedShoppingItem } from '@/db/shoppingRepository';
import { FridgeStructurePreview } from '@/features/fridge/components/FridgeStructurePreview';
import { FridgeIngredientLegend } from '@/features/fridge/components/FridgeIngredientLegend';
import { FridgeFocusView, FridgeInteriorMap, useFridgeFocus } from '@/features/fridge/components/FridgeInteriorMap';
import type { FridgeFocusPhase } from '@/features/fridge/components/FridgeInteriorMap';
import { getDraftLayout, getIngredientLocationPath } from '@/features/fridge/model/fridgeLayout';
import type { Refrigerator } from '@/features/fridge/model/fridgeLayout';
import { IngredientListSheet } from '@/features/ingredient/components/IngredientListSheet';
import { ConsumedIngredientsScreen } from '@/screens/ConsumedIngredientsScreen';
import { IngredientMoveQueueSheet } from '@/features/ingredient/components/IngredientMoveQueueSheet';
import type { Ingredient, IngredientDraft, IngredientImportRequest } from '@/features/ingredient/model/ingredient';
import { useIngredientMoveQueue } from '@/features/ingredient/IngredientMoveQueueProvider';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import type { MainTabParamList } from '@/navigation/MainTabNavigator';
import { FRIDGE_HEADER_BUTTON_SIZE } from '@/features/fridge/components/fridgeDiagramLayout';
import { getFridgeToolbarStyles } from '@/features/fridge/components/fridgeToolbarStyles';
import { useTranslation } from '@/i18n/LanguageProvider';
import { AppError, getErrorMessage } from '@/i18n/errors';
import { useDelayedLoading } from '@/hooks/useDelayedLoading';

type HomeScreenProps = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Home'>,
  NativeStackScreenProps<RootStackParamList>
> & {
  onTabInteractionBlockedChange?: (blocked: boolean) => void;
  clearDeletedRefrigeratorRef?: RefObject<(() => void) | null>;
  takeIngredientFormResult: () => Ingredient | null;
  takeIngredientSearchResult?: () => string | null;
  importRequest: IngredientImportRequest | null;
  onImportRequestChange: (request: IngredientImportRequest | null) => void;
};

const EMPTY_PREVIEW_ROWS = [{ id: 'top', doorCount: 1 }, { id: 'bottom', doorCount: 1 }];
const HOME_MENU_SIZE = 40;
const HOME_TOOL_LABEL_SIZE = 14;
const HOME_TOOLBAR_EDGE_SPACE = 8;
const HOME_TOOLBAR_TOGGLE_OVERLAP = HOME_MENU_SIZE / 2 + spacing.xs;
const UNSEEN_CONSUMED_STORAGE_KEY = 'ingredients.hasUnseenConsumed';
const EMPTY_INGREDIENT_DRAFT: IngredientDraft = { name: '', quantity: '', memo: '', expirationDate: null };

// 하단 탭과 같은 방식으로 SVG에 테마 색상을 입힌다.
const homeToolbarIcons = {
  unassigned: require('../../assets/home-toolbar-unassigned.svg'),
  queue: require('../../assets/home-toolbar-queue.svg'),
  consumed: require('../../assets/home-toolbar-consumed.svg'),
  legend: require('../../assets/home-toolbar-legend.svg'),
  toggle: require('../../assets/home-toolbar-toggle.svg'),
};

export function HomeScreen({ navigation, onTabInteractionBlockedChange, takeIngredientFormResult, takeIngredientSearchResult,
  clearDeletedRefrigeratorRef, importRequest, onImportRequestChange }: HomeScreenProps) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const showToast = useToast();
  const { fontScale } = useWindowDimensions();
  const db = useSQLiteContext();
  const { ingredientIds: queuedIds, retain: retainMoveQueue, remove: removeFromQueue } = useIngredientMoveQueue();
  const [refrigerator, setRefrigerator] = useState<Refrigerator | null>(null);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [unassignedIngredients, setUnassignedIngredients] = useState<UnassignedIngredient[]>([]);
  const { isLoading, showLoading, hasLoaded, runLoad, cancelLoad } = useDelayedLoading();
  const [error, setError] = useState<'home.loadError' | null>(null);
  useEffect(() => {
    if (!clearDeletedRefrigeratorRef) return;
    clearDeletedRefrigeratorRef.current = () => {
      setRefrigerator(null);
      setIngredients([]);
      setUnassignedIngredients([]);
      setError(null);
    };
    return () => { clearDeletedRefrigeratorRef.current = null; };
  }, [clearDeletedRefrigeratorRef]);
  const [selectedSlot, setSelectedSlot] = useState<{ index: number; positionId?: string } | null>(null);
  const [isIngredientListOpen, setIsIngredientListOpen] = useState(false);
  const ingredientFormPending = useRef(false);
  const [isIngredientFormOpen, setIsIngredientFormOpen] = useState(false);
  const [ingredientFormResultVersion, setIngredientFormResultVersion] = useState(0);
  const [ingredientListIndex, setIngredientListIndex] = useState(0);
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [searchPosition, setSearchPosition] = useState<Pick<Ingredient, 'slotId' | 'drawerNumber'> | null>(null);
  const [markedPositionId, setMarkedPositionId] = useState<string | null>(null);
  const [isConsumedOpen, setIsConsumedOpen] = useState(false);
  const [hasUnseenConsumed, setHasUnseenConsumed] = useState<boolean | null>(null);
  const consumedBadgeWrite = useRef(Promise.resolve());
  const [openLocationList, setOpenLocationList] = useState<'queue' | 'unassigned' | null>(null);
  const savingPlacement = useRef(false);
  const [isSavingPlacement, setIsSavingPlacement] = useState(false);
  const [isToolbarExpanded, setIsToolbarExpanded] = useState(true);
  const [isToolbarChanging, setIsToolbarChanging] = useState(false);
  const [toolbarWidth, setToolbarWidth] = useState(0);
  const [toolbarContentWidth, setToolbarContentWidth] = useState(0);
  const toolbarLabelHeight = Math.ceil(HOME_TOOL_LABEL_SIZE * fontScale * 1.5);
  const toolbarButtonInsets = (styles.action.paddingVertical + styles.action.borderWidth) * 2;
  const toolbarHeight = Math.max(HOME_MENU_SIZE, toolbarLabelHeight + toolbarButtonInsets) + spacing.sm * 2;
  const toolbarProgress = useAnimatedValue(1);
  const toolbarChanging = useRef(false);
  const toolbarScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const toolbarInitiallyScrolled = useRef(false);
  const setToolbarScroll = useCallback((node: ComponentRef<typeof ScrollView> | null) => {
    toolbarScroll.current = node;
    if (!node) toolbarInitiallyScrolled.current = false;
  }, []);
  const isFocusBlocked = useCallback(() => toolbarChanging.current || savingPlacement.current, []);
  const isSheetOpen = isIngredientListOpen || openLocationList !== null || isConsumedOpen;
  const queuedIngredients = queuedIds.flatMap(id => ingredients.find(ingredient => ingredient.id === id) ?? []);
  const hasQueuedIngredients = queuedIngredients.length > 0;
  const unassignedCount = unassignedIngredients.length;
  const [badgeDate, setBadgeDate] = useState(() => new Date());

  useEffect(() => {
    let active = true;
    void Storage.getItemAsync(UNSEEN_CONSUMED_STORAGE_KEY).then(saved => {
      if (active) setHasUnseenConsumed(current => current ?? (saved === 'true'));
    }).catch(() => {
      if (active) setHasUnseenConsumed(current => current ?? false);
    });
    return () => { active = false; };
  }, []);

  const updateConsumedBadge = useCallback((hasUnseen: boolean) => {
    setHasUnseenConsumed(hasUnseen);
    // 소비 직후 목록을 열어도 확인 상태가 발생 순서대로 저장되도록 한다.
    consumedBadgeWrite.current = consumedBadgeWrite.current.then(() =>
      Storage.setItemAsync(UNSEEN_CONSUMED_STORAGE_KEY, String(hasUnseen))
    ).catch(() => {});
  }, []);
  const markConsumedAsUnseen = useCallback(() => updateConsumedBadge(true), [updateConsumedBadge]);
  const markConsumedAsSeen = useCallback(() => updateConsumedBadge(false), [updateConsumedBadge]);
  const {
    selectedAreaId, setSelectedAreaId, focusPhase, focusBounds, focusViewport, activeFocus,
    hasSeenScrollHint, markScrollHintSeen, finishFocusTransition, resetFocus,
    layoutFocusViewport, openFocusedArea, closeFocusedArea, updateClosedScroll, diagramSizes,
  } = useFridgeFocus(0, isFocusBlocked);
  const finishHomeFocus = useCallback((phase: FridgeFocusPhase) => {
    finishFocusTransition(phase);
    if (phase === 'open') setSearchPosition(null);
    if (phase === 'closed') { setSelectedSlot(null); setIsIngredientListOpen(false); setMarkedPositionId(null); }
  }, [finishFocusTransition]);
  // 시트 종료 후 패널과 선택 상태를 함께 비운다.
  const closeIngredientList = useCallback(() => {
    setIsIngredientListOpen(false);
    setIngredientListIndex(0);
    setSelectedSlot(null);
    setSelectedAreaId(null);
  }, [setSelectedAreaId]);

  const loadRefrigerator = useCallback(() => runLoad(async isCurrent => {
    resetFocus();
    setSelectedSlot(null);
    setIsIngredientListOpen(false);
    setIsLegendOpen(false);
    setOpenLocationList(null);
    setError(null);
    try {
      const result = await getRefrigerator(db);
      const [storedIngredients, unassigned] = result
        ? await Promise.all([getIngredients(db), getUnassignedIngredients(db)]) : [[], []];
      if (isCurrent()) {
        setRefrigerator(result);
        setIngredients(storedIngredients);
        setUnassignedIngredients(unassigned);
        // 검색 화면에서 돌아오면 새로 조회한 재료의 현재 위치를 사용한다.
        const searchedId = takeIngredientSearchResult?.();
        if (searchedId && result) {
          const ingredient = storedIngredients.find(item => item.id === searchedId);
          if (ingredient) {
            setSearchPosition({ slotId: ingredient.slotId, drawerNumber: ingredient.drawerNumber });
            const position = getDraftLayout(result, []).positions.find(item => item.slotId === ingredient.slotId
              && (item.drawerNumber ?? 0) === ingredient.drawerNumber);
            setMarkedPositionId(position?.id ?? null);
          } else if (unassigned.some(item => item.id === searchedId)) {
            setOpenLocationList('unassigned');
          }
        }
        retainMoveQueue(storedIngredients.map(ingredient => ingredient.id));
      }
    } catch {
      if (isCurrent()) setError('home.loadError');
    }
  }), [db, resetFocus, retainMoveQueue, runLoad, takeIngredientSearchResult]);

  useFocusEffect(useCallback(() => {
    if (ingredientFormPending.current) {
      ingredientFormPending.current = false;
      const savedIngredient = takeIngredientFormResult();
      if (savedIngredient) {
        setIngredients(current => current.some(item => item.id === savedIngredient.id)
          ? current.map(item => item.id === savedIngredient.id ? savedIngredient : item) : [...current, savedIngredient]);
        setIngredientFormResultVersion(current => current + 1);
      }
      setIsIngredientFormOpen(false);
    } else {
      void loadRefrigerator();
    }
    return () => {
      cancelLoad();
      // 재료 입력 화면을 다녀올 때는 도면·선택·목록 높이를 유지한다.
      if (ingredientFormPending.current) return;
      setIngredientListIndex(0);
      resetFocus();
      setSelectedSlot(null); setIsIngredientListOpen(false); setIsLegendOpen(false);
      setSearchPosition(null); setMarkedPositionId(null);
      setOpenLocationList(null);
    };
  }, [cancelLoad, loadRefrigerator, resetFocus, takeIngredientFormResult]));

  // 자정과 앱 복귀 때 날짜를 갱신해 도면을 다시 열지 않아도 배지의 기한 분류를 맞춘다.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refreshBadgeDate() {
      const now = new Date();
      setBadgeDate(now);
      clearTimeout(timer);
      timer = setTimeout(refreshBadgeDate, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime());
    }
    refreshBadgeDate();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refreshBadgeDate(); });
    return () => { clearTimeout(timer); subscription.remove(); };
  }, []);

  // 네이티브 패널이 열린 동안에만 배경 탭의 조작을 막는다.
  useEffect(() => {
    onTabInteractionBlockedChange?.(isSheetOpen || isSavingPlacement);
    return () => onTabInteractionBlockedChange?.(false);
  }, [isSavingPlacement, isSheetOpen, onTabInteractionBlockedChange]);

  // 도면의 크기·스크롤은 유지하고 떠 있는 도구 버튼만 가로로 전환한다.
  useEffect(() => {
    if (!toolbarChanging.current) return;
    let active = true;
    const animation = Animated.timing(toolbarProgress, {
      toValue: isToolbarExpanded ? 1 : 0, duration: 240,
      easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (!active) return;
      if (!finished) toolbarProgress.setValue(isToolbarExpanded ? 1 : 0);
      toolbarChanging.current = false;
      setIsToolbarChanging(false);
    });
    return () => { active = false; animation.stop(); };
  }, [isToolbarExpanded, toolbarProgress]);

  useEffect(() => {
    // 위치 목록이 열린 동안에는 시트에서 선택 해제와 닫기를 처리한다.
    if (!activeFocus || openLocationList) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (ingredientFormPending.current) return false;
      if (toolbarChanging.current || savingPlacement.current) return true;
      if (isLegendOpen) setIsLegendOpen(false);
      else if (isIngredientListOpen) closeIngredientList();
      else closeFocusedArea();
      return true;
    });
    return () => subscription.remove();
  }, [activeFocus, closeFocusedArea, closeIngredientList, isIngredientListOpen, isLegendOpen, openLocationList]);

  const layout = useMemo(() => refrigerator ? getDraftLayout(refrigerator, [], t) : null, [refrigerator, t]);
  const requestedPosition = !isLoading && searchPosition ? layout?.positions.find(position =>
    position.slotId === searchPosition.slotId && (position.drawerNumber ?? 0) === searchPosition.drawerNumber) : undefined;
  // 검색으로 문을 열었을 때는 사용자가 다른 칸을 누르기 전까지 결과의 칸을 강조한다.
  const focusedPosition = activeFocus?.position;
  const focusedSlotIndex = focusedPosition && layout ? layout.positions
    .filter(position => position.areaId === focusedPosition.areaId && position.drawerNumber !== 2)
    .findIndex(position => position.slotId === focusedPosition.slotId) : undefined;
  const selectedPosition = layout?.positions.find(position => position.id === selectedSlot?.positionId
    && position.areaId === selectedAreaId);
  const isToolbarAvailable = !!refrigerator && (!isLoading || (hasLoaded && !showLoading)) && !error;
  const isOverlayOpen = isSheetOpen || isLegendOpen || isSavingPlacement;
  const isToolbarBlocked = isLoading || focusPhase === 'opening' || focusPhase === 'closing' || isToolbarChanging;
  const canUseToolbar = isToolbarExpanded && !isToolbarBlocked && !isOverlayOpen;
  const importGuide = importRequest ? t('ingredient.importChoosePosition', { selection: '{selection}' }).split('{selection}') : null;
  const importSelectionLabel = importRequest ? t('ingredient.importSelectionCount', {
    source: t(importRequest.source === 'queue' ? 'queue.pending'
      : importRequest.source === 'unassigned' ? 'unassigned.label' : 'shopping.purchasedTab'),
    count: importRequest.ids.length,
  }) : '';

  function applyMovedIngredients(moved: Ingredient[]) {
    setIngredients(current => current.map(item => moved.find(ingredient => ingredient.id === item.id) ?? item));
  }

  function applyAssignedIngredients(assigned: Ingredient[]) {
    const ids = new Set(assigned.map(item => item.id));
    setUnassignedIngredients(current => current.filter(item => !ids.has(item.id)));
    applyRegisteredIngredients(assigned);
  }

  function applyRegisteredIngredients(registered: Ingredient[]) {
    setIngredients(current => [...current, ...registered]);
  }

  /** 확인한 목적지에 목록에서 먼저 고른 항목을 저장한다. */
  async function placeSelectedItems({ source, ids }: IngredientImportRequest, destination: Pick<Ingredient, 'slotId' | 'drawerNumber'>) {
    const selectedIds = new Set(ids);
    savingPlacement.current = true;
    setIsSavingPlacement(true);
    try {
      if (source === 'queue') {
        const targets = queuedIngredients.filter(item => selectedIds.has(item.id)
          && (item.slotId !== destination.slotId || item.drawerNumber !== destination.drawerNumber));
        if (targets.length === 0) {
          Alert.alert(t('common.info'), t('queue.importEmpty'));
          return;
        }
        const moved = await moveIngredients(db, targets, destination);
        applyMovedIngredients(moved);
        for (const item of moved) removeFromQueue(item.id);
        showToast(t('queue.moved', { count: moved.length }));
      } else if (source === 'unassigned') {
        await assignIngredients(db, ids, destination);
        const assigned = unassignedIngredients.filter(item => selectedIds.has(item.id))
          .map(({ id, name, quantity, memo, expirationDate }) => ({ id, name, quantity, memo, expirationDate, ...destination }));
        applyAssignedIngredients(assigned);
        showToast(t('unassigned.assigned', { count: assigned.length }));
      } else {
        const items = (await getShoppingItems(db)).filter((item): item is PurchasedShoppingItem =>
          item.purchasedAt !== null && selectedIds.has(item.id));
        if (items.length !== selectedIds.size) throw new AppError('shopping.importMissing');
        const registered = await registerPurchasedIngredients(db, preparePurchasedIngredientRegistrations(items), destination);
        applyRegisteredIngredients(registered);
        showToast(t('shopping.importRegistered', { count: registered.length }));
      }
      onImportRequestChange(null);
    } catch (cause) {
      const fallback = source === 'queue' ? 'queue.moveError'
        : source === 'unassigned' ? 'unassigned.assignError' : 'ingredient.saveError';
      Alert.alert(t('common.error'), getErrorMessage(cause, t, t(fallback)));
    } finally {
      savingPlacement.current = false;
      setIsSavingPlacement(false);
    }
  }

  function toggleToolbar() {
    if (toolbarChanging.current || isOverlayOpen || isToolbarBlocked || toolbarWidth <= 0) return;
    toolbarChanging.current = true;
    setIsToolbarChanging(true);
    setIsToolbarExpanded(current => !current);
  }

  // 하단 안전 영역은 탭바가 확보하며, 도구와 도면은 탭바 위의 같은 영역을 사용한다.
  return (
    <View style={styles.container}>
      <View style={styles.container}>
        <View style={styles.scene}>
          <SafeAreaView style={[styles.container, ((isLoading && (!hasLoaded || showLoading)) || error !== null) && styles.feedback]}
            edges={['top', 'left', 'right']}
            pointerEvents={activeFocus || isOverlayOpen || isToolbarChanging || isLoading ? 'none' : 'auto'} accessibilityElementsHidden={!!activeFocus || isOverlayOpen || isToolbarChanging || (isLoading && !showLoading)}
            importantForAccessibility={activeFocus || isOverlayOpen || isToolbarChanging || (isLoading && !showLoading) ? 'no-hide-descendants' : 'auto'}>
            {isLoading && (!hasLoaded || showLoading) ? (showLoading ? <ActivityIndicator color={colors.text} accessibilityLabel={t('home.loading')} /> : null)
              : error ? <>
                <Text accessibilityRole="alert">{t(error)}</Text>
                <PrimaryButton label={t('common.retry')} onPress={loadRefrigerator} />
              </> : <>
                <View style={[styles.header, refrigerator && importRequest && styles.importGuideHeader]}>
                  {refrigerator && importRequest && importGuide ? (
                    <>
                      <Image source={require('../../assets/icon-location-filled.svg')} style={styles.importGuideIcon}
                        contentFit="contain" tintColor={colors.chilled} accessible={false} />
                      <View style={styles.importGuideMessage} accessible accessibilityRole="text"
                        accessibilityLabel={importGuide.join(importSelectionLabel)} accessibilityLiveRegion="polite">
                        {importGuide[0] ? <Text style={styles.importGuideText}>{importGuide[0].trimEnd()}</Text> : null}
                        <View style={styles.importGuideBadge}>
                          <Text style={styles.importGuideSelection}>{importSelectionLabel}</Text>
                        </View>
                        <Text style={styles.importGuideText}>{importGuide[1]}</Text>
                      </View>
                      <View style={styles.headerActions}>
                        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('common.cancel')}
                          onPress={() => onImportRequestChange(null)} style={styles.headerIconButton}>
                          <Image source={require('../../assets/ingredient-close.svg')} style={{ width: 20, height: 20 }}
                            contentFit="contain" tintColor={colors.text} accessible={false} />
                        </FeedbackPressable>
                      </View>
                    </>
                  ) : <>
                  <View style={styles.headerText}>
                    <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{t('tabs.fridge')}</Text>
                    {refrigerator && <Text numberOfLines={1} ellipsizeMode="tail" accessibilityLabel={refrigerator.name} style={styles.refrigeratorName}>{refrigerator.name}</Text>}
                  </View>
                  {refrigerator ? <View style={styles.headerActions}>
                    <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('fridge.edit')} style={styles.headerIconButton}
                      onPress={() => navigation.navigate('RefrigeratorRegistration', { refrigeratorId: refrigerator.id })}>
                      <Image source={require('../../assets/home-edit.svg')} style={{ width: 24, height: 24 }}
                        contentFit="contain" tintColor={colors.text} accessible={false} />
                    </FeedbackPressable>
                  </View> : null}
                  </>}
                </View>
                {refrigerator ? <View style={styles.diagram}>
                  <View style={StyleSheet.absoluteFill}>
                    <FridgeInteriorMap draft={refrigerator} ingredients={ingredients} now={badgeDate} selectedAreaId={selectedAreaId ?? undefined}
                      onSelectArea={setSelectedAreaId} focus={activeFocus} onFocus={openFocusedArea} fitHeight layoutSize={diagramSizes.closed}
                      scrollVertically onCanvasOffsetChange={updateClosedScroll} requestedPosition={requestedPosition} />
                  </View>
                </View> : (
                  <ScrollView style={styles.emptyScroll} contentContainerStyle={styles.emptyContent}
                    alwaysBounceVertical={false}>
                    <View style={styles.emptyState}>
                      <View style={styles.emptyIllustration} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
                        <FridgeStructurePreview rows={EMPTY_PREVIEW_ROWS} style={styles.emptyPreview} />
                      </View>
                      <Text accessibilityRole="header" style={styles.emptyTitle}>{t('home.emptyTitle')}</Text>
                      <Text style={styles.emptyDescription}>{t('home.emptyDescription')}</Text>
                      <PrimaryButton label={t('home.register')} icon="plus" style={styles.emptyButton}
                        onPress={() => navigation.navigate('RefrigeratorRegistration')} />
                    </View>
                  </ScrollView>
                )}
              </>}
          </SafeAreaView>
          {/* 떠 있는 도구 버튼의 높이를 제외하지 않고 전체 도면 영역을 측정한다. */}
          <View ref={focusViewport} collapsable={false} pointerEvents={isOverlayOpen || isToolbarChanging ? 'none' : 'box-none'}
            accessibilityElementsHidden={isOverlayOpen || isToolbarChanging}
            importantForAccessibility={isOverlayOpen || isToolbarChanging ? 'no-hide-descendants' : 'auto'}
            style={StyleSheet.absoluteFill} onLayout={layoutFocusViewport}>
            {refrigerator && activeFocus && focusBounds ? (
              <FridgeFocusView draft={refrigerator} ingredients={ingredients} now={badgeDate} target={activeFocus} viewport={focusBounds} phase={focusPhase}
                sizeViewport={diagramSizes.opened} flushVerticalEdges bottomToolbarHeight={toolbarHeight}
                selectedAreaId={selectedAreaId ?? undefined} scrollHintEnabled={!hasSeenScrollHint}
                selectedSlotIndex={selectedSlot?.index ?? focusedSlotIndex}
                selectedPositionId={selectedSlot ? selectedSlot.positionId : focusedPosition?.id}
                markedPositionId={focusPhase === 'open' ? markedPositionId ?? undefined : undefined}
                scrollHintBlocked={isOverlayOpen || isToolbarChanging}
                onSelectSlot={(areaId, index, positionId) => {
                  if (focusPhase !== 'open' || isOverlayOpen || toolbarChanging.current || savingPlacement.current) return;
                  const position = layout?.positions.find(item => item.id === positionId && item.areaId === areaId);
                  if (!position) return;
                  setMarkedPositionId(null);
                  if (importRequest && layout) {
                    const destination = { slotId: position.slotId, drawerNumber: position.drawerNumber ?? 0 } as const;
                    const path = getIngredientLocationPath(layout, destination, t);
                    if (!path) return;
                    savingPlacement.current = true;
                    Alert.alert(t('ingredient.confirmPlacement'), path.join(' › '), [
                      { text: t('common.cancel'), style: 'cancel', onPress: () => { savingPlacement.current = false; } },
                      { text: t('ingredient.confirmPlacementAction'), onPress: () => placeSelectedItems(importRequest, destination) },
                    ], { cancelable: false });
                    return;
                  }
                  setSelectedAreaId(areaId);
                  setSelectedSlot({ index, positionId });
                  setIsIngredientListOpen(true);
                }}
                onScrollHintSeen={markScrollHintSeen} onPhaseChange={finishHomeFocus}
                onClose={closeFocusedArea} />
            ) : null}
          </View>
        </View>
        {isToolbarAvailable ? (
          <SafeAreaView edges={['left', 'right']}
            pointerEvents={isOverlayOpen || isToolbarBlocked ? 'none' : 'box-none'} accessibilityElementsHidden={isOverlayOpen || isToolbarBlocked}
            importantForAccessibility={isOverlayOpen || isToolbarBlocked ? 'no-hide-descendants' : 'auto'}
            style={styles.toolbarOverlay}>
            <View pointerEvents="box-none" style={styles.toolbarAnchor}>
              <View pointerEvents="box-none" style={styles.toolbarRow}>
                <View style={styles.toolbarToolsViewport}
                  onLayout={({ nativeEvent: { layout } }) => setToolbarWidth(layout.width)}
                  pointerEvents={canUseToolbar ? 'box-none' : 'none'} accessibilityElementsHidden={!canUseToolbar}
                  importantForAccessibility={canUseToolbar ? 'auto' : 'no-hide-descendants'}>
                  <MaskedView style={[styles.toolbarMask, { width: toolbarContentWidth || '100%', height: toolbarHeight }]}
                    pointerEvents="box-none" maskElement={<View style={styles.toolbarCutout} />}>
                    <Animated.ScrollView ref={setToolbarScroll} horizontal showsHorizontalScrollIndicator={false} alwaysBounceHorizontal={false}
                      contentContainerStyle={[styles.actions, styles.homeActions]}
                      onContentSizeChange={width => {
                        setToolbarContentWidth(width);
                        if (!toolbarInitiallyScrolled.current) {
                          toolbarScroll.current?.scrollToEnd({ animated: false });
                          toolbarInitiallyScrolled.current = true;
                        }
                      }}
                      style={{ opacity: toolbarProgress,
                        transform: [{ translateX: toolbarProgress.interpolate({ inputRange: [0, 1], outputRange: [toolbarWidth, 0] }) }],
                      }}
                      scrollEnabled={canUseToolbar}
                      pointerEvents={canUseToolbar ? 'auto' : 'none'} accessibilityElementsHidden={!canUseToolbar}
                      importantForAccessibility={canUseToolbar ? 'auto' : 'no-hide-descendants'}>
                        <FeedbackPressable accessibilityRole="button" accessibilityState={{ disabled: !canUseToolbar }}
                          interactionBlocked={!canUseToolbar}
                          onPress={() => { if (canUseToolbar && !toolbarChanging.current) setOpenLocationList('unassigned'); }}
                          style={[styles.action, styles.homeAction]} hitSlop={4} feedback="none">
                            {({ pressed }) => <>
                              <View>
                                <Image source={homeToolbarIcons.unassigned} style={[styles.homeActionIcon, pressed && styles.pressedHomeTool]}
                                  contentFit="contain" tintColor={colors.textMuted} accessible={false} />
                                {unassignedCount > 0 && isToolbarExpanded ? <View style={styles.toolbarDot} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /> : null}
                              </View>
                              <Text style={[styles.label, styles.homeLabel, pressed && styles.pressedHomeTool]} numberOfLines={1}>{t('unassigned.label')}</Text>
                            </>}
                        </FeedbackPressable>
                      <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('queue.open')}
                        accessibilityHint={hasQueuedIngredients ? t('queue.openHint', { count: queuedIngredients.length }) : t('queue.emptyDescription')}
                        accessibilityState={{ disabled: !canUseToolbar }} disabled={false} interactionBlocked={!canUseToolbar}
                        onPress={() => { if (canUseToolbar && !toolbarChanging.current) setOpenLocationList('queue'); }}
                        style={[styles.action, styles.homeAction]} hitSlop={4} feedback="none">
                          {({ pressed }) => <>
                            <View>
                              <Image source={homeToolbarIcons.queue} style={[styles.homeActionIcon, pressed && styles.pressedHomeTool]}
                                contentFit="contain" tintColor={colors.textMuted} accessible={false} />
                              {hasQueuedIngredients && isToolbarExpanded ? <View style={styles.toolbarDot} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /> : null}
                            </View>
                            <Text style={[styles.label, styles.homeLabel, pressed && styles.pressedHomeTool]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{t('queue.pending')}</Text>
                          </>}
                      </FeedbackPressable>
                      <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('consumed.title')}
                        accessibilityHint={hasUnseenConsumed ? t('consumed.unseenHint') : undefined}
                        accessibilityState={{ disabled: !canUseToolbar }} disabled={false} interactionBlocked={!canUseToolbar}
                        onPress={() => { if (canUseToolbar && !toolbarChanging.current) setIsConsumedOpen(true); }}
                        style={[styles.action, styles.homeAction]} hitSlop={4} feedback="none">
                          {({ pressed }) => <>
                            <View>
                              <Image source={homeToolbarIcons.consumed} style={[styles.homeActionIcon, pressed && styles.pressedHomeTool]}
                                contentFit="contain" tintColor={colors.textMuted} accessible={false} />
                              {hasUnseenConsumed && isToolbarExpanded ? <View style={styles.toolbarDot} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" /> : null}
                            </View>
                            <Text style={[styles.label, styles.homeLabel, pressed && styles.pressedHomeTool]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{t('consumed.title')}</Text>
                          </>}
                      </FeedbackPressable>
                      <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('legend.open')}
                        accessibilityState={{ disabled: !canUseToolbar }} disabled={false} interactionBlocked={!canUseToolbar}
                        onPress={() => { if (canUseToolbar && !toolbarChanging.current) setIsLegendOpen(true); }}
                        style={[styles.action, styles.homeAction]} hitSlop={4} feedback="none">
                          {({ pressed }) => <>
                            <Image source={homeToolbarIcons.legend} style={[styles.homeActionIcon, pressed && styles.pressedHomeTool]}
                              contentFit="contain" tintColor={colors.textMuted} accessible={false} />
                            <Text style={[styles.label, styles.homeLabel, pressed && styles.pressedHomeTool]} numberOfLines={1}>{t('legend.label')}</Text>
                          </>}
                      </FeedbackPressable>
                    </Animated.ScrollView>
                  </MaskedView>
                </View>
                <FeedbackPressable accessibilityRole="button" accessibilityLabel={isToolbarExpanded ? t('home.collapseTools') : t('home.expandTools')}
                  accessibilityHint={!isToolbarExpanded ? [
                    unassignedCount ? t('unassigned.title', { count: unassignedCount }) : '',
                    hasQueuedIngredients ? t('queue.openHint', { count: queuedIngredients.length }) : '',
                    hasUnseenConsumed ? t('consumed.unseenHint') : '',
                  ].filter(Boolean).join(' ') || undefined : undefined}
                  accessibilityState={{ expanded: isToolbarExpanded, disabled: isToolbarBlocked }}
                  disabled={false} interactionBlocked={isToolbarBlocked} onPress={toggleToolbar} feedback="none"
                  style={styles.toolbarToggle} hitSlop={4}>
                  {({ pressed }) => <>
                    <Image source={homeToolbarIcons.toggle} style={[styles.toolbarToggleIcon, isToolbarExpanded && styles.toolbarToggleIconReversed, pressed && styles.pressedHomeTool]}
                      contentFit="contain" tintColor={colors.textMuted} accessible={false} />
                    {!isToolbarExpanded && (unassignedCount > 0 || hasQueuedIngredients || hasUnseenConsumed) ? (
                      <View style={styles.toolbarDotOnToggle} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
                    ) : null}
                  </>}
                </FeedbackPressable>
              </View>
            </View>
          </SafeAreaView>
        ) : null}
        {isConsumedOpen ? <ConsumedIngredientsScreen onClose={() => setIsConsumedOpen(false)}
          onRecordsLoaded={markConsumedAsSeen}
          onPickRestorePosition={record => navigation.navigate('IngredientRestore', record)} /> : null}
        {isLegendOpen ? <FridgeIngredientLegend onClose={() => setIsLegendOpen(false)} /> : null}
        {openLocationList === 'queue' && layout ? <IngredientMoveQueueSheet ingredients={queuedIngredients} layout={layout}
          onClose={() => setOpenLocationList(null)}
          onAssign={ids => onImportRequestChange({ source: 'queue', ids })} /> : null}
        {openLocationList === 'unassigned' ? <IngredientMoveQueueSheet ingredients={unassignedIngredients}
          onClose={() => setOpenLocationList(null)}
          onAssign={ids => onImportRequestChange({ source: 'unassigned', ids })}
          onDelete={async ids => {
            await deleteUnassignedIngredients(db, ids);
            setUnassignedIngredients(current => current.filter(item => !ids.includes(item.id)));
          }} /> : null}
        {isIngredientListOpen && focusPhase === 'open' && selectedPosition && layout ? (
          <IngredientListSheet key={selectedPosition.id} position={selectedPosition} layout={layout} allIngredients={ingredients}
            unassignedIngredients={unassignedIngredients}
            storageMode={refrigerator?.rows.flatMap(row => row.compartments).find(body => body.id === selectedPosition.areaId || body.doorIds.includes(selectedPosition.areaId))?.storageMode}
            initialIndex={ingredientListIndex} onIndexChange={setIngredientListIndex}
            isFormOpen={isIngredientFormOpen} formResultVersion={ingredientFormResultVersion}
            onOpenForm={ingredient => {
              if (ingredientFormPending.current) return;
              ingredientFormPending.current = true;
              setIsIngredientFormOpen(true);
              navigation.navigate('IngredientForm', {
                position: { slotId: selectedPosition.slotId, drawerNumber: selectedPosition.drawerNumber ?? 0 },
                ingredient,
                draft: ingredient ? { name: ingredient.name, quantity: ingredient.quantity,
                  memo: ingredient.memo, expirationDate: ingredient.expirationDate } : EMPTY_INGREDIENT_DRAFT,
              });
            }}
            onDeleted={ingredientId => setIngredients(current => current.filter(item => item.id !== ingredientId))}
            onConsumed={markConsumedAsUnseen}
            onMoved={applyMovedIngredients}
            onAssigned={applyAssignedIngredients}
            onRegistered={applyRegisteredIngredients}
            onClose={closeIngredientList} />
        ) : null}
      </View>
    </View>
  );
}

const getStyles = createThemedStyles(({ colors, fridgeDoorColors }, mode) => StyleSheet.create({
  ...getFridgeToolbarStyles(mode),
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  feedback: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  emptyScroll: {
    flex: 1,
  },
  emptyContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg * 3,
  },
  emptyState: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
    alignItems: 'center',
  },
  emptyIllustration: {
    width: 176,
    height: 176,
    borderRadius: 88,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: fridgeDoorColors.CHILLED.background,
    marginBottom: spacing.lg,
  },
  emptyPreview: {
    width: 72,
  },
  emptyTitle: {
    fontSize: 22,
    lineHeight: 32,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  emptyDescription: {
    marginTop: spacing.sm,
    maxWidth: 288,
    fontSize: 15,
    lineHeight: 24,
    color: colors.textMuted,
    textAlign: 'center',
  },
  emptyButton: {
    width: '100%',
    marginTop: spacing.lg,
  },
  header: {
    ...getHeaderStyles(mode).header,
  },
  headerText: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  title: { ...getHeaderStyles(mode).title },
  importGuideHeader: { backgroundColor: mode === 'dark' ? '#263D31' : '#DFE8E0' },
  importGuideIcon: { width: 26, height: 26, flexShrink: 0, marginRight: -4 },
  importGuideMessage: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  importGuideText: { flexShrink: 1, color: colors.text, fontSize: 14, lineHeight: 20 },
  importGuideBadge: { maxWidth: '100%', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2,
    backgroundColor: mode === 'dark' ? '#476C55' : '#4C7057' },
  importGuideSelection: { color: colors.buttonText, fontSize: 14, lineHeight: 20 },
  refrigeratorName: { flex: 1, color: colors.textMuted, fontSize: 14, lineHeight: 20, includeFontPadding: false },
  headerActions: { flexDirection: 'row', marginRight: -(FRIDGE_HEADER_BUTTON_SIZE - 24) / 2 },
  headerIconButton: {
    width: FRIDGE_HEADER_BUTTON_SIZE,
    height: FRIDGE_HEADER_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  scene: { flex: 1, minHeight: 0, overflow: 'hidden' },
  toolbarOverlay: { ...StyleSheet.absoluteFill, zIndex: 30 },
  toolbarAnchor: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: HOME_TOOLBAR_EDGE_SPACE },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  toolbarToolsViewport: { flex: 1, minWidth: 0, overflow: 'hidden', marginRight: -HOME_TOOLBAR_TOGGLE_OVERLAP },
  toolbarMask: { alignSelf: 'flex-end', maxWidth: '100%' },
  // 원의 중심을 여닫이 버튼과 맞추고, 반지름에 버튼 사이 간격을 더해 투명한 원호를 만든다.
  toolbarCutout: { ...StyleSheet.absoluteFill,
    experimental_backgroundImage: `radial-gradient(circle ${HOME_TOOLBAR_TOGGLE_OVERLAP}px at right center, transparent 98%, black 100%)` },
  // 끝까지 스크롤하면 마지막 도구가 여닫이 버튼에 가려지지 않도록 콘텐츠 끝에 여백을 둔다.
  homeActions: { alignItems: 'center', paddingVertical: spacing.sm, paddingLeft: HOME_TOOLBAR_EDGE_SPACE,
    paddingRight: HOME_TOOLBAR_EDGE_SPACE + HOME_TOOLBAR_TOGGLE_OVERLAP },
  homeAction: { flex: 0, flexShrink: 0, maxWidth: undefined, minHeight: HOME_MENU_SIZE, flexDirection: 'row', gap: spacing.xs,
    paddingHorizontal: spacing.sm, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    backgroundColor: colors.navigationBackground },
  pressedHomeTool: { opacity: pressedOpacity },
  homeActionIcon: { width: 22, height: 22 },
  toolbarToggleIcon: { width: 22, height: 22 },
  toolbarToggleIconReversed: { transform: [{ scaleX: -1 }] },
  homeLabel: { color: colors.textMuted, fontSize: HOME_TOOL_LABEL_SIZE },
  toolbarDot: { position: 'absolute', top: -3, right: -2, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.chilled },
  toolbarDotOnToggle: { position: 'absolute', top: 7, right: 7, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.chilled },
  toolbarToggle: { zIndex: 1, width: HOME_MENU_SIZE, height: HOME_MENU_SIZE, flexShrink: 0, alignItems: 'center', justifyContent: 'center',
    borderRadius: HOME_MENU_SIZE / 2, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    backgroundColor: colors.navigationBackground },
  diagram: {
    flex: 1,
  },
}));
