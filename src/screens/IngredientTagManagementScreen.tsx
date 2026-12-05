/**
 * @file
 * 더보기에서 공용 재료 태그를 추가하거나 기존 태그의 이름을 변경하고 삭제한다.
 * 불러온 태그에 이름 검색을 적용해 편집할 태그를 찾는다.
 * 태그를 삭제할 때는 연결된 재료에도 반영된다는 점을 먼저 안내한다.
 */
import { useIsFocused, usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import { SearchBar } from '@/components/SearchBar';
import { ListCountSummary } from '@/components/ListCountSummary';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { SelectionCheck } from '@/components/SelectionCheck';
import { PrimaryButton } from '@/components/PrimaryButton';
import { deleteIngredientTags, getIngredientTagOptions, saveIngredientTag } from '@/db/ingredientTagRepository';
import type { IngredientTag } from '@/features/ingredient/model/ingredient';
import { INGREDIENT_TAG_NAME_MAX_LENGTH, normalizeIngredientSearchText } from '@/features/ingredient/model/ingredient';
import { getErrorMessage } from '@/i18n/errors';
import { useTranslation } from '@/i18n/LanguageProvider';
import type { MoreStackParamList } from '@/navigation/MoreStackNavigator';
import { COMPACT_HEADER_ICON_INSET, COMPACT_HEADER_ICON_SIZE, HEADER_CONTENT_HEIGHT, getCompactHeaderStyles } from '@/theme/headerStyles';
import { useAppTheme } from '@/theme/ThemeProvider';
import { TAG_ICON_GAP, createThemedStyles, spacing } from '@/theme/tokens';

const NEW_TAG_ROW: IngredientTag = { id: 'new-tag', name: '' };

export interface TagSelectionActions {
  disabled: boolean;
  onDelete: () => void;
}

export function IngredientTagManagementScreen({ navigation, floatingTabBarInset, onSelectionModeChange }: NativeStackScreenProps<MoreStackParamList, 'IngredientTags'> & {
  floatingTabBarInset: number;
  onSelectionModeChange: (actions: TagSelectionActions | null) => void;
}) {
  const { colors, mode } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const isFocused = useIsFocused();
  const [tags, setTags] = useState<IngredientTag[] | null>(null);
  const [query, setQuery] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [inputRevision, setInputRevision] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState<{ cause: unknown; message: 'tag.saveError' | 'tag.deleteError' } | null>(null);
  // 검색 결과가 바뀌어도 전체 목록의 태그 ID를 기준으로 선택을 유지한다.
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null);
  const saving = useRef(false);
  const list = useRef<FlatList<IngredientTag>>(null);
  const newTagInput = useRef<ComponentRef<typeof TextInput>>(null);
  const searchDisabled = !tags?.length || loadError;
  const queryKey = normalizeIngredientSearchText(query);
  const visibleTags = queryKey ? tags?.filter(tag => normalizeIngredientSearchText(tag.name).includes(queryKey)) : tags;
  // 새 행은 검색 조건과 저장된 태그 건수에 관계없이 목록 맨 아래에서 편집한다.
  const listTags = isAdding ? [...(visibleTags ?? []), NEW_TAG_ROW] : visibleTags ?? [];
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

  async function saveTag(input: string, id?: string) {
    const saved = await saveIngredientTag(db, input, id);
    setTags(current => current && [...current.filter(item => item.id !== saved.id), saved]
      .sort((a, b) => a.name.localeCompare(b.name)));
    return saved;
  }

  function revealNewTag() {
    if (isAdding) list.current?.scrollToEnd({ animated: false });
  }

  function finishNewTag(input: string) {
    if (!input.trim()) {
      setIsAdding(false);
      setError(null);
      return;
    }
    void runMutation(async () => {
      const saved = await saveTag(input);
      // 기존 검색 조건에 가려지는 경우에도 방금 만든 태그를 목록에서 확인할 수 있게 한다.
      setQuery(current => normalizeIngredientSearchText(saved.name).includes(normalizeIngredientSearchText(current)) ? current : '');
      setIsAdding(false);
    });
  }

  function renameTag(tag: IngredientTag, input: string) {
    if (input === tag.name) return;
    void runMutation(async () => {
      try {
        if (input.trim() === tag.name) return;
        await saveTag(input, tag.id);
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
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('more.back')}
            disabled={busy} onPress={() => {
              if (newTagInput.current?.isFocused()) Keyboard.dismiss();
              else navigation.goBack();
            }} style={styles.backButton}>
            <Image source={require('../../assets/arrow-left.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
              contentFit="contain" tintColor={colors.text} accessible={false} />
          </FeedbackPressable>
          <Text accessibilityRole="header" style={styles.title}>{t('tag.manageTitle')}</Text>
          {selectedIds ? (
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('ingredient.selectAll')}
              accessibilityState={{ selected: allVisibleSelected }} disabled={busy || loadError || !visibleTags?.length}
              style={[styles.iconButton, styles.selectionButton]} onPress={toggleVisibleTags}>
              <Image source={require('../../assets/ingredient-select-all.svg')}
                style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
                contentFit="contain" tintColor={allVisibleSelected ? colors.chilled : colors.text} accessible={false} />
            </FeedbackPressable>
          ) : null}
          <FeedbackPressable accessibilityRole="button"
            accessibilityLabel={t(selectedIds ? 'ingredient.cancelSelection' : 'ingredient.select')}
            disabled={busy || isAdding || (!selectedIds && (!tags?.length || loadError))}
            style={[styles.iconButton, selectedIds ? styles.rightButton : styles.selectionButton]}
            onPress={() => {
              Keyboard.dismiss();
              setSelectedIds(current => current ? null : new Set());
            }}>
            <Image source={selectedIds ? require('../../assets/ingredient-close.svg') : require('../../assets/ingredient-select.svg')}
              style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
              contentFit="contain" tintColor={colors.text} accessible={false} />
          </FeedbackPressable>
          {!selectedIds ? (
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('tag.add')}
              disabled={busy || isAdding || !tags || loadError} style={[styles.iconButton, styles.rightButton]}
              onPress={() => {
                Keyboard.dismiss();
                setError(null);
                setIsAdding(true);
              }}>
              <Image source={require('../../assets/ingredient-add.svg')}
                style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }}
                contentFit="contain" tintColor={colors.text} accessible={false} />
            </FeedbackPressable>
          ) : null}
        </Pressable>
        <Pressable accessible={false} onPress={isAdding ? Keyboard.dismiss : undefined}>
          <SearchBar style={styles.search} value={searchDisabled ? '' : query} onChangeText={setQuery}
            label={t('search.tagPlaceholder')} disabled={searchDisabled} />
          {tags && !loadError ? (
            <ListCountSummary total={tags.length} selectedCount={selectedIds?.size} />
          ) : null}
          {error ? <Text accessibilityRole="alert" style={[styles.error, styles.saveError]}>{getErrorMessage(error.cause, t, t(error.message))}</Text> : null}
        </Pressable>
        <FlatList ref={list} data={loadError ? [] : listTags} extraData={selectedIds} keyExtractor={tag => tag.id}
          onContentSizeChange={revealNewTag} onLayout={revealNewTag}
          contentContainerStyle={[styles.content, !loadError && !!tags?.length && listTags.length > 0 && styles.contentBelowSummary,
            !selectedIds && { paddingBottom: spacing.md + floatingTabBarInset }]}
          scrollIndicatorInsets={{ bottom: selectedIds ? 0 : floatingTabBarInset }}
          keyboardShouldPersistTaps={selectedIds ? 'handled' : 'never'}
          ListFooterComponentStyle={isAdding ? styles.listFooter : undefined}
          ListFooterComponent={isAdding ? <Pressable accessible={false} style={styles.listFooter} onPress={Keyboard.dismiss} /> : undefined}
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
            const isNewTag = tag === NEW_TAG_ROW;
            const tagIcon = <Image source={require('../../assets/tag-hash.svg')} style={{ width: 18, height: 18 }}
              contentFit="contain" tintColor={colors.textMuted} accessible={false} />;
            return selectedIds ? (
              <FeedbackPressable feedback="none" accessibilityRole="checkbox" accessibilityLabel={tag.name}
                accessibilityState={{ checked: selectedIds.has(tag.id), disabled: busy }}
                disabled={busy} style={[styles.row, styles.selectableItem]} contentStyle={styles.selectableRow} scaleContentStyle={styles.tagContent}
                onPress={() => toggleTagSelection(tag.id)}
                leadingContent={<SelectionCheck selected={selectedIds.has(tag.id)} variant="circle" />}>
                {tagIcon}
                <Text style={styles.selectedName}>{tag.name}</Text>
              </FeedbackPressable>
            ) : (
              <Pressable style={styles.row} accessible={false} disabled={!isAdding || isNewTag} onPress={Keyboard.dismiss}>
                {tagIcon}
                <TextInput key={inputRevision[tag.id] ?? 0} ref={isNewTag ? newTagInput : undefined}
                  style={styles.name} autoFocus={isNewTag} defaultValue={tag.name}
                  accessibilityLabel={isNewTag ? t('tag.name') : t('tag.rename', { name: tag.name })}
                  maxLength={INGREDIENT_TAG_NAME_MAX_LENGTH} editable={!busy && (!isAdding || isNewTag)}
                  pointerEvents={isAdding && !isNewTag ? 'none' : 'auto'}
                  keyboardAppearance={mode} autoCorrect={false} returnKeyType="done" submitBehavior="blurAndSubmit"
                  onFocus={() => setError(null)} onEndEditing={({ nativeEvent }) => {
                    if (isNewTag) finishNewTag(nativeEvent.text);
                    else renameTag(tag, nativeEvent.text);
                  }} />
              </Pressable>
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
  contentBelowSummary: { paddingTop: 0 },
  listFooter: { flexGrow: 1 },
  search: { flex: 0, marginHorizontal: spacing.md, marginTop: spacing.md },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: TAG_ICON_GAP,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { flex: 1, minHeight: 44, paddingVertical: 0, color: colors.text, fontSize: 16 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  rightButton: { width: HEADER_CONTENT_HEIGHT, marginRight: -COMPACT_HEADER_ICON_INSET },
  selectionButton: { marginLeft: 'auto' },
  selectableItem: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center' },
  selectableRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tagContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: TAG_ICON_GAP },
  selectedName: { flex: 1, color: colors.text, fontSize: 16 },
  empty: { color: colors.textMuted, textAlign: 'center', padding: spacing.md },
  error: { color: colors.error, marginVertical: spacing.sm },
  saveError: { marginHorizontal: spacing.md },
}));
