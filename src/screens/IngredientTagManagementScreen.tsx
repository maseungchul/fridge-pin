/**
 * @file
 * 더보기에서 공용 재료 태그의 이름을 변경하거나 하나 이상 삭제한다.
 * 불러온 태그에 이름 검색을 적용해 편집할 태그를 찾는다.
 * 태그를 삭제할 때는 연결된 재료에도 반영된다는 점을 먼저 안내한다.
 */
import { useIsFocused, usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import { SearchBar } from '@/components/SearchBar';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { PrimaryButton } from '@/components/PrimaryButton';
import { deleteIngredientTags, getIngredientTagOptions, saveIngredientTag } from '@/db/ingredientTagRepository';
import type { IngredientTag } from '@/features/ingredient/model/ingredient';
import { INGREDIENT_TAG_NAME_MAX_LENGTH, normalizeIngredientSearchText } from '@/features/ingredient/model/ingredient';
import { getErrorMessage } from '@/i18n/errors';
import { useTranslation } from '@/i18n/LanguageProvider';
import type { MoreStackParamList } from '@/navigation/MoreStackNavigator';
import { COMPACT_HEADER_ICON_SIZE, HEADER_CONTENT_HEIGHT, getCompactHeaderStyles } from '@/theme/headerStyles';
import { useAppTheme } from '@/theme/ThemeProvider';
import { TAG_ICON_GAP, createThemedStyles, spacing } from '@/theme/tokens';

export interface TagSelectionActions {
  disabled: boolean;
  onDelete: () => void;
}

export function IngredientTagManagementScreen({ navigation, onSelectionModeChange }: NativeStackScreenProps<MoreStackParamList, 'IngredientTags'> & {
  onSelectionModeChange: (actions: TagSelectionActions | null) => void;
}) {
  const { colors, mode } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const isFocused = useIsFocused();
  const [tags, setTags] = useState<IngredientTag[] | null>(null);
  const [query, setQuery] = useState('');
  const [inputRevision, setInputRevision] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState<{ cause: unknown; message: 'tag.saveError' | 'tag.deleteError' } | null>(null);
  // 검색 결과가 바뀌어도 전체 목록의 태그 ID를 기준으로 선택을 유지한다.
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null);
  const saving = useRef(false);
  const queryKey = normalizeIngredientSearchText(query);
  const visibleTags = queryKey ? tags?.filter(tag => normalizeIngredientSearchText(tag.name).includes(queryKey)) : tags;
  const allVisibleSelected = !!selectedIds && !!visibleTags?.length && visibleTags.every(tag => selectedIds.has(tag.id));

  useEffect(() => {
    if (!isFocused) return;
    let active = true;
    void getIngredientTagOptions(db).then(result => {
      if (!active) return;
      setTags(result);
      setLoadError(false);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [db, isFocused, loadAttempt]);

  usePreventRemove(busy, () => {});

  const runMutation = useCallback(async (mutate: () => Promise<void>, message: 'tag.saveError' | 'tag.deleteError' = 'tag.saveError') => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      await mutate();
    } catch (cause) {
      setError({ cause, message });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, []);

  function renameTag(tag: IngredientTag, input: string) {
    if (input === tag.name) return;
    void runMutation(async () => {
      try {
        if (input.trim() === tag.name) return;
        const updated = await saveIngredientTag(db, input, tag.id);
        setTags(current => current?.map(item => item.id === updated.id ? updated : item)
          .sort((a, b) => a.name.localeCompare(b.name)) ?? null);
      } finally {
        // 입력을 마치면 성공 여부에 따라 화면에 저장된 이름을 다시 표시한다.
        setInputRevision(current => ({ ...current, [tag.id]: (current[tag.id] ?? 0) + 1 }));
      }
    });
  }

  const confirmDelete = useCallback(() => {
    const ids = [...(selectedIds ?? [])];
    if (saving.current || ids.length === 0) return;
    Keyboard.dismiss();
    Alert.alert(
      t('tag.deleteSelectedConfirm', { count: ids.length }),
      t('tag.deleteSelectedMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => void runMutation(async () => {
        await deleteIngredientTags(db, ids);
        const deletedIds = new Set(ids);
        setTags(current => current?.filter(item => !deletedIds.has(item.id)) ?? null);
        setSelectedIds(null);
      }, 'tag.deleteError') },
    ]);
  }, [db, runMutation, selectedIds, t]);

  // 선택 중인 화면에서만 공통 하단 탭을 삭제 도구막대로 전환한다.
  useLayoutEffect(() => {
    onSelectionModeChange(isFocused && selectedIds ? {
      disabled: selectedIds.size === 0 || busy || loadError,
      onDelete: confirmDelete,
    } : null);
    return () => onSelectionModeChange(null);
  }, [busy, confirmDelete, isFocused, loadError, onSelectionModeChange, selectedIds]);

  function toggleTagSelection(id: string) {
    setSelectedIds(current => {
      if (!current) return current;
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleVisibleTags() {
    if (!visibleTags?.length) return;
    setSelectedIds(current => {
      if (!current) return current;
      const next = new Set(current);
      for (const tag of visibleTags) {
        if (allVisibleSelected) next.delete(tag.id);
        else next.add(tag.id);
      }
      return next;
    });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.header} accessible={false} onPress={Keyboard.dismiss}>
          <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('more.back')}
            disabled={busy} onPress={() => navigation.goBack()} style={styles.backButton}>
            <Image source={require('../../assets/arrow-left.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
              contentFit="contain" tintColor={colors.text} accessible={false} />
          </FeedbackPressable>
          <Text accessibilityRole="header" style={styles.title}>{t('tag.manageTitle')}</Text>
          {selectedIds ? (
            <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('ingredient.selectAll')}
              accessibilityState={{ selected: allVisibleSelected }} disabled={busy || loadError || !visibleTags?.length}
              style={[styles.iconButton, styles.selectionButton]} onPress={toggleVisibleTags}>
              <Image source={require('../../assets/ingredient-select-all.svg')}
                style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
                contentFit="contain" tintColor={allVisibleSelected ? colors.chilled : colors.text} accessible={false} />
            </FeedbackPressable>
          ) : null}
          <FeedbackPressable iconFeedback accessibilityRole="button"
            accessibilityLabel={t(selectedIds ? 'ingredient.cancelSelection' : 'ingredient.select')}
            disabled={busy || (!selectedIds && (!tags?.length || loadError))}
            style={[styles.iconButton, !selectedIds && styles.selectionButton]}
            onPress={() => {
              Keyboard.dismiss();
              setSelectedIds(current => current ? null : new Set());
            }}>
            <Image source={selectedIds ? require('../../assets/ingredient-close.svg') : require('../../assets/ingredient-select.svg')}
              style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
              contentFit="contain" tintColor={colors.text} accessible={false} />
          </FeedbackPressable>
        </Pressable>
        {tags?.length && !loadError ? (
          <SearchBar style={styles.search} value={query} onChangeText={setQuery} label={t("search.tagPlaceholder")} />
        ) : null}
        {tags?.length && !loadError ? (
          <View style={styles.selectionSummary}>
            <Text style={styles.selectionTotal}>{t('tag.selectionTotal', { total: tags.length })}</Text>
            {selectedIds ? (
              <View style={styles.selectionStatus}>
                <Image source={require('../../assets/icon-check.svg')} style={styles.selectionStatusIcon}
                  contentFit="contain" tintColor={colors.chilled} accessible={false} />
                <Text style={styles.selectedCount}>{t('tag.selectedCount', { count: selectedIds.size })}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {error ? <Text accessibilityRole="alert" style={[styles.error, styles.saveError]}>{getErrorMessage(error.cause, t, t(error.message))}</Text> : null}
        <FlatList data={loadError ? [] : visibleTags ?? []} extraData={selectedIds} keyExtractor={tag => tag.id}
          contentContainerStyle={styles.content} keyboardShouldPersistTaps={selectedIds ? 'handled' : 'never'}
          ListEmptyComponent={
          loadError ? (
            <>
              <Text accessibilityRole="alert" style={styles.error}>{t('tag.loadError')}</Text>
              <PrimaryButton label={t('common.retry')} onPress={() => {
                setLoadError(false);
                setLoadAttempt(current => current + 1);
              }} />
            </>
          ) : !tags ? <ActivityIndicator color={colors.text} accessibilityLabel={t('common.loading')} />
            : <Text style={styles.empty}>{t(tags.length ? 'tag.noResults' : 'tag.empty')}</Text>
          }
          renderItem={({ item: tag }) => {
            const tagIcon = <Image source={require('../../assets/tag-hash.svg')} style={{ width: 18, height: 18 }}
              contentFit="contain" tintColor={colors.textMuted} accessible={false} />;
            return selectedIds ? (
              <FeedbackPressable accessibilityRole="checkbox" accessibilityLabel={tag.name}
                accessibilityState={{ checked: selectedIds.has(tag.id), disabled: busy }}
                disabled={busy} feedback="none" style={[styles.row, styles.selectableRow]}
                onPress={() => toggleTagSelection(tag.id)}>
                {selectedIds.has(tag.id) ? <View pointerEvents="none" style={styles.selectionBackground} /> : null}
                {selectedIds.has(tag.id) ? (
                  <Image source={require('../../assets/selection-checked-filled.svg')} style={styles.selectionIcon}
                    contentFit="contain" tintColor={colors.chilled} accessible={false} />
                ) : <View style={styles.selectionIcon}><View style={styles.selectionCircle} /></View>}
                <View style={styles.tagContent}>
                  {tagIcon}
                  <Text style={styles.selectedName}>{tag.name}</Text>
                </View>
              </FeedbackPressable>
            ) : (
              <View style={styles.row}>
                {tagIcon}
                <TextInput key={inputRevision[tag.id] ?? 0} style={styles.name} defaultValue={tag.name}
                  accessibilityLabel={t('tag.rename', { name: tag.name })} maxLength={INGREDIENT_TAG_NAME_MAX_LENGTH}
                  editable={!busy} keyboardAppearance={mode} autoCorrect={false} returnKeyType="done" submitBehavior="blurAndSubmit"
                  onFocus={() => setError(null)} onEndEditing={({ nativeEvent }) => renameTag(tag, nativeEvent.text)} />
              </View>
            );
          }} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { ...getCompactHeaderStyles(mode).header, gap: 0 },
  title: getCompactHeaderStyles(mode).title,
  backButton: { width: HEADER_CONTENT_HEIGHT, height: HEADER_CONTENT_HEIGHT, marginLeft: -spacing.sm,
    alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  content: { flexGrow: 1, padding: spacing.md },
  search: { flex: 0, marginHorizontal: spacing.md, marginTop: spacing.md },
  selectionSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm,
    marginHorizontal: spacing.md, marginTop: spacing.md, paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  selectionStatus: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  selectionStatusIcon: { width: 14, height: 14 },
  selectedCount: { color: colors.chilled, fontSize: 13, fontWeight: '700' },
  selectionTotal: { color: colors.textMuted, fontSize: 13 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: TAG_ICON_GAP,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { flex: 1, minHeight: 44, paddingVertical: 0, color: colors.text, fontSize: 16 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  selectionButton: { marginLeft: 'auto' },
  selectableRow: { gap: spacing.sm },
  selectionBackground: { position: 'absolute', top: 0, bottom: 0, left: -spacing.md, right: -spacing.md,
    backgroundColor: colors.chilledBackground },
  selectionIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  selectionCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.textMuted },
  tagContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: TAG_ICON_GAP },
  selectedName: { flex: 1, color: colors.text, fontSize: 16 },
  empty: { color: colors.textMuted, textAlign: 'center', padding: spacing.md },
  error: { color: colors.error, marginVertical: spacing.sm },
  saveError: { marginHorizontal: spacing.md },
}));
