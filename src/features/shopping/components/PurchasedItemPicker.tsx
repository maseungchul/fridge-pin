/**
 * @file
 * 재료 가져오기 패널의 구매 완료 품목과 선택 상태, 건수를 표시한다.
 */
import { FlatList, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyListState } from '@/components/EmptyListState';
import { ListCountSummary } from '@/components/ListCountSummary';
import type { PurchasedShoppingItem } from '@/db/shoppingRepository';
import { ShoppingItemRow } from '@/features/shopping/components/ShoppingItemRow';
import { useTranslation } from '@/i18n/LanguageProvider';
import { spacing, createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';

interface PurchasedItemPickerProps {
  disabled: boolean;
  items: PurchasedShoppingItem[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
}

export function PurchasedItemPicker({ disabled, items, selectedIds, onToggle }: PurchasedItemPickerProps) {
  const { mode } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <FlatList data={items} extraData={selectedIds} keyExtractor={item => item.id}
      indicatorStyle={mode === 'dark' ? 'white' : 'black'} automaticallyAdjustsScrollIndicatorInsets={false}
      scrollIndicatorInsets={{ top: 0, bottom: spacing.md + insets.bottom, left: 0, right: spacing.xs }}
      style={styles.list} contentContainerStyle={[items.length === 0 && styles.empty, { paddingBottom: insets.bottom }]}
      ListHeaderComponent={<ListCountSummary total={items.length}
        selectedCount={items.filter(item => selectedIds.includes(item.id)).length} />}
      ListEmptyComponent={<EmptyListState message={t('shopping.purchasedEmpty')} description={t('shopping.purchasedEmptyGuide')} />}
      renderItem={({ item }) => (
        <ShoppingItemRow item={item} selected={selectedIds.includes(item.id)} disabled={disabled} onPress={() => onToggle(item.id)} />
      )} />
  );
}

const getStyles = createThemedStyles(() => StyleSheet.create({
  list: { flex: 1 },
  empty: { flexGrow: 1, justifyContent: 'center' },
}));
