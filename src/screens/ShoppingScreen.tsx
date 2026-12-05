/**
 * @file
 * 장보기 목록을 관리하고, 등록할 구매 완료 품목을 홈 도면의 가져오기 패널로 전달한다.
 */
import { Image } from 'expo-image';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { EmptyListState } from '@/components/EmptyListState';
import { ListCountSummary } from '@/components/ListCountSummary';
import { IconChipTabs } from '@/components/IconChipTabs';
import { PrimaryButton } from '@/components/PrimaryButton';
import { getRefrigeratorSummary } from '@/db/refrigeratorRepository';
import { deleteShoppingItems, getShoppingItems, setShoppingItemsPurchased } from '@/db/shoppingRepository';
import { ShoppingItemRow } from '@/features/shopping/components/ShoppingItemRow';
import type { IngredientImportRequest } from '@/features/ingredient/model/ingredient';
import type { MainTabParamList } from '@/navigation/MainTabNavigator';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import { spacing, createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import { HEADER_CONTENT_HEIGHT, HEADER_ICON_INSET, COMPACT_HEADER_ICON_SIZE, getHeaderStyles } from '@/theme/headerStyles';
import { useTranslation } from '@/i18n/LanguageProvider';
import { alertTitles } from '@/constants/alertTitles';
import { useDelayedLoading } from '@/hooks/useDelayedLoading';

export interface ShoppingSelectionActions {
  disabled: boolean;
  registrationDisabled: boolean;
  isUndo: boolean;
  onPurchase: () => void;
  onDelete?: () => void;
  onRegister?: () => void;
}

type ShoppingScreenProps = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Shopping'>,
  NativeStackScreenProps<RootStackParamList>
> & {
  floatingTabBarInset: number;
  onSelectionModeChange: (actions: ShoppingSelectionActions | null) => void;
  onRequestIngredientImport: (request: IngredientImportRequest) => void;
};

const shoppingTabs = [
  { id: 'planned', label: 'shopping.plannedTab' },
  { id: 'purchased', label: 'shopping.purchasedTab' },
] as const;

type ShoppingTab = (typeof shoppingTabs)[number]['id'];

export function ShoppingScreen({ navigation, floatingTabBarInset = 0, onSelectionModeChange, onRequestIngredientImport }: ShoppingScreenProps) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const [activeTab, setActiveTab] = useState<ShoppingTab>('planned');
  const [allItems, setItems] = useState<Awaited<ReturnType<typeof getShoppingItems>>>([]);
  const [hasRefrigerator, setHasRefrigerator] = useState(false);
  const { isLoading, showLoading, hasLoaded, runLoad, cancelLoad } = useDelayedLoading();
  const [hasLoadError, setHasLoadError] = useState(false);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const processing = useRef(false);
  const openingRegistration = useRef(false);
  const isPlannedTab = activeTab === 'planned';
  const items = allItems.filter(item => (item.purchasedAt === null) === isPlannedTab);
  const allSelected = isSelecting && items.length > 0 && items.every(item => selectedIds.includes(item.id));

  // 화면에 돌아올 때 품목과 냉장고 등록 상태를 함께 갱신한다.
  const loadItems = useCallback(() => runLoad(async isCurrent => {
    setHasLoadError(false);

    try {
      const [result, refrigerator] = await Promise.all([getShoppingItems(db), getRefrigeratorSummary(db)]);
      if (isCurrent()) {
        setItems(result);
        setHasRefrigerator(refrigerator !== null);
      }
    } catch {
      if (isCurrent()) setHasLoadError(true);
    }
  }), [db, runLoad]);

  useFocusEffect(useCallback(() => {
    openingRegistration.current = false;
    void loadItems();
    return () => { cancelLoad(); setIsSelecting(false); setSelectedIds([]); };
  }, [cancelLoad, loadItems]));

  const requestDelete = useCallback(() => {
    if (processing.current || openingRegistration.current || selectedIds.length === 0) return;
    const targets = selectedIds;
    processing.current = true;
    setIsProcessing(true);
    const unlock = () => { processing.current = false; setIsProcessing(false); };
    Alert.alert(t(alertTitles.warning), t('shopping.deleteConfirm', { count: targets.length }), [
      { text: t('common.cancel'), style: 'cancel', onPress: unlock },
      { text: t('common.delete'), style: 'destructive', onPress: async () => {
        try {
          await deleteShoppingItems(db, targets);
          setItems(current => current.filter(item => !targets.includes(item.id)));
          setSelectedIds([]);
          setIsSelecting(false);
        } catch {
          Alert.alert(t(alertTitles.error), t('shopping.deleteError'));
        } finally { unlock(); }
      } },
    ], { cancelable: false });
  }, [db, selectedIds, t]);

  const changePurchaseState = useCallback(async () => {
    if (processing.current || openingRegistration.current || selectedIds.length === 0) return;
    processing.current = true;
    setIsProcessing(true);
    try {
      await setShoppingItemsPurchased(db, selectedIds, isPlannedTab);
      setSelectedIds([]);
      setIsSelecting(false);
      await loadItems();
    } catch {
      Alert.alert(t(alertTitles.error), t('shopping.purchaseError'));
    } finally {
      processing.current = false;
      setIsProcessing(false);
    }
  }, [db, isPlannedTab, loadItems, selectedIds, t]);

  const openRegistration = useCallback(() => {
    if (!hasRefrigerator || processing.current || openingRegistration.current || isLoading || hasLoadError) return;
    const ids = allItems.filter(item => item.purchasedAt !== null && selectedIds.includes(item.id)).map(item => item.id);
    if (ids.length === 0) return;
    openingRegistration.current = true;
    onRequestIngredientImport({ source: 'purchased', ids });
    navigation.navigate('Home');
  }, [allItems, hasLoadError, hasRefrigerator, isLoading, navigation, onRequestIngredientImport, selectedIds]);

  useLayoutEffect(() => {
    onSelectionModeChange(isSelecting ? {
      disabled: selectedIds.length === 0 || isProcessing || isLoading || hasLoadError,
      registrationDisabled: !hasRefrigerator,
      isUndo: !isPlannedTab,
      onPurchase: changePurchaseState,
      onDelete: isPlannedTab ? requestDelete : undefined,
      onRegister: isPlannedTab ? undefined : openRegistration,
    } : null);
    return () => onSelectionModeChange(null);
  }, [isSelecting, selectedIds.length, isProcessing, isLoading, hasLoadError, hasRefrigerator, isPlannedTab, changePurchaseState, requestDelete,
    openRegistration, onSelectionModeChange]);

  function openTab(tab: ShoppingTab) {
    if (tab === activeTab || processing.current || openingRegistration.current) return;
    setIsSelecting(false);
    setSelectedIds([]);
    setActiveTab(tab);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.container}>
      <View style={styles.header}>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t(isSelecting ? 'ingredient.selectAll' : 'ingredient.select')}
          disabled={isLoading || hasLoadError || isProcessing || items.length === 0}
          accessibilityState={isSelecting ? { selected: allSelected } : undefined}
          onPress={() => { if (!isSelecting) setIsSelecting(true); else setSelectedIds(allSelected ? [] : items.map(item => item.id)); }}
          style={[styles.headerButton, styles.leftButton]}>
          <Image source={isSelecting ? require('../../assets/ingredient-select-all.svg') : require('../../assets/ingredient-select.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={allSelected ? colors.chilled : colors.text} accessible={false} />
        </FeedbackPressable>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{t('tabs.shopping')}</Text>
        {isPlannedTab || isSelecting ? <FeedbackPressable accessibilityRole="button" accessibilityLabel={t(isSelecting ? 'ingredient.cancelSelection' : 'shopping.add')}
          accessibilityState={{ disabled: isLoading || hasLoadError || isProcessing }} disabled={isLoading || hasLoadError || isProcessing}
          onPress={() => { if (isSelecting) { setIsSelecting(false); setSelectedIds([]); } else navigation.navigate('ShoppingForm'); }} style={[styles.headerButton, styles.rightButton]}>
          <Image source={isSelecting ? require('../../assets/ingredient-close.svg') : require('../../assets/ingredient-add.svg')}
            style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={colors.text} accessible={false} />
        </FeedbackPressable> : <View style={[styles.headerButton, styles.rightButton]} />}
      </View>
      <IconChipTabs tabs={shoppingTabs.map(tab => ({ ...tab, label: t(tab.label) }))}
        activeTab={activeTab} onChange={openTab} interactionBlocked={isProcessing} animateIndicator style={styles.listTabs} />
      {!isLoading && !hasLoadError && !isPlannedTab && isSelecting && !hasRefrigerator ? (
        <View style={styles.registrationHint}>
          <Image source={require('../../assets/icon-important.svg')} style={styles.registrationHintIcon}
            contentFit="contain" tintColor={colors.textMuted} accessible={false} />
          <Text accessibilityLiveRegion="polite" style={styles.registrationHintText}>{t('shopping.registrationRequiresFridge')}</Text>
        </View>
      ) : null}
      {isLoading && (!hasLoaded || showLoading) ? (
        <View style={styles.feedback}>
          {showLoading ? <ActivityIndicator color={colors.text} accessibilityLabel={t('common.loading')} /> : null}
        </View>
      ) : hasLoadError ? (
        <View style={styles.feedback}>
          <Text accessibilityRole="alert" style={styles.error}>{t('shopping.loadError')}</Text>
          <PrimaryButton label={t('common.retry')} variant="secondary" onPress={loadItems} />
        </View>
      ) : (
        <>
        <ListCountSummary total={items.length}
          selectedCount={isSelecting ? selectedIds.length : undefined} />
        <FlatList
          data={items} extraData={selectedIds} keyExtractor={item => item.id} indicatorStyle={mode === 'dark' ? 'white' : 'black'}
          contentContainerStyle={[items.length === 0 ? styles.emptyList : styles.listContent,
            !isSelecting && { paddingBottom: floatingTabBarInset + (items.length > 0 ? spacing.lg : 0) }]}
          scrollIndicatorInsets={{ bottom: isSelecting ? 0 : floatingTabBarInset }}
          ListEmptyComponent={(
            <EmptyListState key={activeTab} message={t(isPlannedTab ? 'shopping.empty' : 'shopping.purchasedEmpty')}
              description={t(isPlannedTab ? 'shopping.emptyGuide' : 'shopping.purchasedEmptyGuide')} />
          )}
          renderItem={({ item }) => (
            <ShoppingItemRow item={item} selected={isSelecting ? selectedIds.includes(item.id) : undefined}
              disabled={isLoading || isProcessing}
              onPress={isSelecting || isPlannedTab ? () => {
                if (isSelecting) setSelectedIds(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id]);
                else navigation.navigate('ShoppingForm', { item });
              } : undefined} />
          )}
        />
        </>
      )}
    </SafeAreaView>
  );
}

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  ...getHeaderStyles(mode),
  title: { ...getHeaderStyles(mode).title, flex: 1, textAlign: 'center' },
  headerButton: { width: HEADER_CONTENT_HEIGHT, height: HEADER_CONTENT_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  leftButton: { marginLeft: -HEADER_ICON_INSET },
  rightButton: { marginRight: -HEADER_ICON_INSET },
  listTabs: { marginHorizontal: spacing.md, marginBottom: 3 },
  listContent: { paddingBottom: spacing.lg },
  registrationHint: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  registrationHintIcon: { width: 18, height: 18 },
  registrationHintText: { flex: 1, color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  feedback: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.md, gap: spacing.md },
  error: { color: colors.error, marginTop: spacing.xs },
  emptyList: { flexGrow: 1, justifyContent: 'center' },
}));
