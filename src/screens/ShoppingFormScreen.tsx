/**
 * @file
 * 장보기 품목의 이름·수량·메모를 추가하거나 편집하고 목록으로 돌아간다.
 */
import { Image } from 'expo-image';
import { useRef, useState, type ComponentRef } from 'react';
import { usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { FormTextInput } from '@/components/FormTextInput';
import { useToast } from '@/components/ToastProvider';
import { addShoppingItem, updateShoppingItem } from '@/db/shoppingRepository';
import { INGREDIENT_MEMO_MAX_LENGTH, INGREDIENT_NAME_MAX_LENGTH, INGREDIENT_QUANTITY_MAX_LENGTH } from '@/features/ingredient/model/ingredient';
import { getErrorMessage } from '@/i18n/errors';
import { useTranslation } from '@/i18n/LanguageProvider';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import { HEADER_CONTENT_HEIGHT, COMPACT_HEADER_ICON_INSET, COMPACT_HEADER_ICON_SIZE, getCompactHeaderStyles } from '@/theme/headerStyles';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles, spacing } from '@/theme/tokens';

export function ShoppingFormScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'ShoppingForm'>) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const showToast = useToast();
  const db = useSQLiteContext();
  const editingItem = route.params?.item;
  const [name, setName] = useState(editingItem?.name ?? '');
  const [quantity, setQuantity] = useState(editingItem?.quantity ?? '');
  const [memo, setMemo] = useState(editingItem?.memo ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ cause: unknown } | null>(null);
  const quantityInput = useRef<ComponentRef<typeof FormTextInput>>(null);
  const saving = useRef(false);
  const leaving = useRef(false);
  const hasChanges = !editingItem || name.trim() !== editingItem.name || quantity.trim() !== editingItem.quantity
    || (memo.trim() || null) !== (editingItem.memo || null);
  const canSave = !!name.trim() && !!quantity.trim()
    && name.trim().length <= INGREDIENT_NAME_MAX_LENGTH && quantity.trim().length <= INGREDIENT_QUANTITY_MAX_LENGTH
    && memo.trim().length <= INGREDIENT_MEMO_MAX_LENGTH && hasChanges;

  usePreventRemove(isSaving, ({ data }) => {
    if (leaving.current) navigation.dispatch(data.action);
  });

  function returnToList() {
    if (saving.current || leaving.current) return;
    leaving.current = true;
    Keyboard.dismiss();
    navigation.goBack();
  }

  async function saveItem() {
    if (!canSave || saving.current || leaving.current) return;
    saving.current = true;
    setIsSaving(true);
    setSaveError(null);
    Keyboard.dismiss();

    try {
      if (editingItem) await updateShoppingItem(db, { id: editingItem.id, name, quantity, memo });
      else await addShoppingItem(db, { name, quantity, memo });
    } catch (cause) {
      setSaveError({ cause });
      saving.current = false;
      setIsSaving(false);
      return;
    }

    leaving.current = true;
    navigation.goBack();
    showToast(t(editingItem ? 'shopping.updated' : 'shopping.registered'));
  }

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={returnToList} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']} onAccessibilityEscape={returnToList}>
          <KeyboardAvoidingView style={styles.content} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={styles.header}>
              <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('common.cancel')}
                disabled={isSaving} accessibilityState={{ disabled: isSaving }} onPress={returnToList}
                style={[styles.headerButton, styles.leftButton]}>
                <Image source={require('../../assets/ingredient-close.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={colors.text} accessible={false} />
              </FeedbackPressable>
              <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                style={styles.title}>{t(editingItem ? 'shopping.edit' : 'shopping.add')}</Text>
              <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('shopping.save')}
                disabled={!canSave || isSaving} accessibilityState={{ disabled: !canSave || isSaving, busy: isSaving }}
                onPress={saveItem} style={[styles.headerButton, styles.rightButton]}>
                {isSaving ? <ActivityIndicator color={colors.text} /> : (
                  <Image source={editingItem ? require('../../assets/ingredient-save.svg') : require('../../assets/ingredient-register.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={colors.text} accessible={false} />
                )}
              </FeedbackPressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none"
              contentContainerStyle={[styles.form, { paddingBottom: spacing.lg + insets.bottom }]}>
              <FormTextInput label={t('shopping.name')} placeholder={t('shopping.namePlaceholder')} required value={name} onChangeText={setName}
                maxLength={INGREDIENT_NAME_MAX_LENGTH} editable={!isSaving} returnKeyType="next"
                onSubmitEditing={() => { if (!saving.current && !leaving.current) quantityInput.current?.focus(); }} />
              <FormTextInput ref={quantityInput} label={t('shopping.quantity')} required value={quantity} onChangeText={setQuantity}
                placeholder={t('shopping.quantityPlaceholder')} maxLength={INGREDIENT_QUANTITY_MAX_LENGTH} editable={!isSaving} />
              <FormTextInput label={t('shopping.memo')} accessibilityLabel={t('shopping.memoLabel')} placeholder={t('shopping.memoPlaceholder')}
                value={memo} onChangeText={setMemo} maxLength={INGREDIENT_MEMO_MAX_LENGTH} editable={!isSaving} multiline />
              {saveError ? (
                <Text accessibilityRole="alert" style={styles.error}>{getErrorMessage(saveError.cause, t, t('shopping.saveError'))}</Text>
              ) : null}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1 },
  ...getCompactHeaderStyles(mode),
  header: { ...getCompactHeaderStyles(mode).header, backgroundColor: colors.background },
  title: { ...getCompactHeaderStyles(mode).title, flex: 1, textAlign: 'center' },
  headerButton: { width: HEADER_CONTENT_HEIGHT, height: HEADER_CONTENT_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  leftButton: { marginLeft: -COMPACT_HEADER_ICON_INSET },
  rightButton: { marginRight: -COMPACT_HEADER_ICON_INSET },
  form: { paddingHorizontal: spacing.md, paddingTop: spacing.lg },
  error: { color: colors.error },
}));
