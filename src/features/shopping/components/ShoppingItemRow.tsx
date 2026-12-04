/**
 * @file
 * 장보기 품목의 표시와 선택 상태를 장보기 목록과 구매 완료 품목 선택 화면에서 공유한다.
 */
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import type { ShoppingItem } from '@/db/shoppingRepository';
import { useTranslation } from '@/i18n/LanguageProvider';
import { spacing, createThemedStyles, listItemTypography } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';

interface ShoppingItemRowProps {
  item: ShoppingItem;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}

export function ShoppingItemRow({ item, selected, disabled = false, onPress }: ShoppingItemRowProps) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const isSelectable = selected !== undefined;

  return (
    <FeedbackPressable feedback="none" accessibilityRole={isSelectable ? 'checkbox' : onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? t(isSelectable ? 'shopping.selectItem' : 'shopping.editItem', { name: item.name }) : undefined}
      accessibilityValue={{ text: item.memo ? `${item.quantity}, ${item.memo}` : item.quantity }}
      accessibilityState={{ disabled, ...(isSelectable ? { checked: selected } : {}) }}
      interactionBlocked={disabled || !onPress}
      onPress={onPress} style={styles.item} contentStyle={isSelectable && styles.selectableItem} scaleContentStyle={styles.itemDetails}
      leadingContent={isSelectable ? selected ? (
          <Image source={require('../../../../assets/selection-checked-filled.svg')} style={{ width: 24, height: 24 }}
            contentFit="contain" tintColor={colors.chilled} accessible={false} />
        ) : <View style={styles.selectionCircleContainer}><View style={styles.selectionCircle} /></View> : null}>
      <Text style={styles.name}>{item.name}<Text style={styles.quantity}>  {item.quantity}</Text></Text>
      {item.memo ? <Text style={styles.memo}>{item.memo}</Text> : null}
    </FeedbackPressable>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  item: {
    marginHorizontal: spacing.md, paddingVertical: spacing.md, gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  selectableItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  itemDetails: { flex: 1, gap: spacing.xs },
  selectionCircleContainer: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  selectionCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.textMuted },
  name: { ...listItemTypography.name, color: colors.text },
  quantity: listItemTypography.quantity,
  memo: { ...listItemTypography.detail, color: colors.textMuted },
}));
