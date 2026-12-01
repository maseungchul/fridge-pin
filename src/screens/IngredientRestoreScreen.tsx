/**
 * @file
 * 원래 위치가 사라진 소비 완료 재료의 복구 위치를 냉장고 도면에서 선택한다.
 * 복구가 완료될 때까지 소비 완료 기록을 유지한다.
 */
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Alert, BackHandler, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { PrimaryButton } from '@/components/PrimaryButton';
import { getConsumedIngredient, getIngredients, restoreConsumedIngredient } from '@/db/ingredientRepository';
import { getRefrigerator } from '@/db/refrigeratorRepository';
import { FridgeFocusView, FridgeInteriorMap, useFridgeFocus } from '@/features/fridge/components/FridgeInteriorMap';
import type { FridgeFocusPhase } from '@/features/fridge/components/FridgeInteriorMap';
import { getDraftLayout, getPositionName } from '@/features/fridge/model/fridgeLayout';
import type { Refrigerator } from '@/features/fridge/model/fridgeLayout';
import type { ConsumedIngredient, Ingredient } from '@/features/ingredient/model/ingredient';
import { useTranslation } from '@/i18n/LanguageProvider';
import { AppError, getErrorMessage } from '@/i18n/errors';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import { HEADER_CONTENT_HEIGHT, COMPACT_HEADER_ICON_SIZE, getCompactHeaderStyles } from '@/theme/headerStyles';
import { spacing, createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';

type IngredientRestoreScreenProps = NativeStackScreenProps<RootStackParamList, 'IngredientRestore'>;
type RestoreResult = { refrigerator: Refrigerator | null; record: ConsumedIngredient; ingredients: Ingredient[] } | { error: unknown };

export function IngredientRestoreScreen({ navigation, route }: IngredientRestoreScreenProps) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const params = route.params;
  const [result, setResult] = useState<RestoreResult | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<{ index: number; positionId?: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const saving = useRef(false);
  const leaving = useRef(false);
  const loadRequest = useRef(0);
  const isFocusBlocked = useCallback(() => saving.current, []);
  const { selectedAreaId, setSelectedAreaId, focusPhase, focusBounds, focusViewport, activeFocus,
    hasSeenScrollHint, markScrollHintSeen, finishFocusTransition, resetFocus,
    layoutFocusViewport, openFocusedArea, closeFocusedArea, updateClosedScroll, diagramSizes } = useFridgeFocus(0, isFocusBlocked);
  const finishPositionFocus = useCallback((phase: FridgeFocusPhase) => {
    finishFocusTransition(phase);
    if (phase === 'closed') setSelectedSlot(null);
  }, [finishFocusTransition]);

  const loadPosition = useCallback(async () => {
    const request = ++loadRequest.current;
    setResult(null);
    resetFocus();
    setSelectedSlot(null);
    try {
      const record = await getConsumedIngredient(db, params);
      if (!record) throw new AppError('errors.consumedIngredientMissing');
      const refrigerator = await getRefrigerator(db);
      const ingredients = refrigerator ? await getIngredients(db) : [];
      if (request === loadRequest.current) setResult({ refrigerator, record, ingredients });
    } catch (error) {
      if (request === loadRequest.current) setResult({ error });
    }
  }, [db, params, resetFocus]);
  useFocusEffect(useCallback(() => {
    void loadPosition();
    return () => { loadRequest.current++; };
  }, [loadPosition]));

  usePreventRemove(isSaving, ({ data }) => {
    if (leaving.current) navigation.dispatch(data.action);
  });
  useEffect(() => {
    if (!activeFocus) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving.current) closeFocusedArea();
      return true;
    });
    return () => subscription.remove();
  }, [activeFocus, closeFocusedArea]);

  const loaded = result && !('error' in result) ? result : null;
  const layout = loaded?.refrigerator ? getDraftLayout(loaded.refrigerator, [], t) : null;
  const position = layout?.positions.find(candidate => candidate.id === selectedSlot?.positionId && candidate.areaId === selectedAreaId);
  const area = layout?.areas.find(candidate => candidate.id === position?.areaId);
  const canConfirm = !!position && focusPhase === 'open';

  function goBack() {
    if (!saving.current) navigation.goBack();
  }

  async function confirmPosition() {
    if (!loaded || !position || saving.current || !canConfirm) return;
    saving.current = true;
    setIsSaving(true);
    const destination: Pick<Ingredient, 'slotId' | 'drawerNumber'> = { slotId: position.slotId, drawerNumber: position.drawerNumber ?? 0 };
    try {
      await restoreConsumedIngredient(db, loaded.record, destination);
    } catch (error) {
      saving.current = false;
      setIsSaving(false);
      Alert.alert(t('common.error'), getErrorMessage(error, t, t('consumed.restoreError')), [{ text: t('common.ok') }]);
      return;
    }
    Alert.alert(t('common.info'), t('consumed.restored'), [{ text: t('common.ok'), onPress: () => {
      if (leaving.current) return;
      leaving.current = true;
      navigation.goBack();
    } }], { cancelable: false });
  }

  return (
    <SafeAreaView style={styles.container} onAccessibilityEscape={goBack}>
      <View style={styles.header}>
        <FeedbackPressable iconFeedback accessibilityRole="button" accessibilityLabel={t('consumed.back')}
          disabled={isSaving} accessibilityState={{ disabled: isSaving }} onPress={goBack} style={styles.backButton}>
          <Image source={require('../../assets/arrow-left.svg')} style={{ width: COMPACT_HEADER_ICON_SIZE, height: COMPACT_HEADER_ICON_SIZE }} contentFit="contain" tintColor={colors.text} accessible={false} />
        </FeedbackPressable>
        <Text accessibilityRole="header" style={styles.title}>{t('consumed.selectPosition')}</Text>
      </View>
      {!result ? <View style={styles.feedback}><ActivityIndicator color={colors.text} accessibilityLabel={t('home.loading')} /></View>
        : 'error' in result ? <View style={styles.feedback}>
          <Text accessibilityRole="alert" style={styles.error}>{getErrorMessage(result.error, t, t('consumed.loadError'))}</Text>
          <PrimaryButton label={t('common.retry')} variant="secondary" onPress={loadPosition} style={styles.retry} />
        </View> : !result.refrigerator ? <View style={styles.feedback}>
          <Text style={styles.emptyTitle}>{t('consumed.noFridge')}</Text>
          <Text style={styles.description}>{t('consumed.noFridgeDescription')}</Text>
        </View> : <>
          <Text style={styles.guide}>{t('consumed.selectDescription', { name: result.record.name })}</Text>
          <View style={styles.scene} pointerEvents={isSaving ? 'none' : 'auto'} accessibilityElementsHidden={isSaving}
            importantForAccessibility={isSaving ? 'no-hide-descendants' : 'auto'}>
            <View style={styles.scene} pointerEvents={activeFocus ? 'none' : 'auto'} accessibilityElementsHidden={!!activeFocus}
              importantForAccessibility={activeFocus ? 'no-hide-descendants' : 'auto'}>
              <FridgeInteriorMap draft={result.refrigerator} ingredients={result.ingredients} selectedAreaId={selectedAreaId ?? undefined}
                onSelectArea={setSelectedAreaId} focus={activeFocus} onFocus={openFocusedArea} fitHeight layoutSize={diagramSizes.closed}
                scrollVertically onCanvasOffsetChange={updateClosedScroll} />
            </View>
            <View ref={focusViewport} collapsable={false} pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={layoutFocusViewport}>
              {activeFocus && focusBounds ? <FridgeFocusView draft={result.refrigerator} ingredients={result.ingredients}
                target={activeFocus} viewport={focusBounds} phase={focusPhase} sizeViewport={diagramSizes.opened} flushVerticalEdges
                selectedAreaId={selectedAreaId ?? undefined} selectedSlotIndex={selectedSlot?.index} selectedPositionId={selectedSlot?.positionId}
                scrollHintEnabled={!hasSeenScrollHint} onScrollHintSeen={markScrollHintSeen}
                onPhaseChange={finishPositionFocus} onClose={closeFocusedArea}
                onSelectSlot={(areaId, index, positionId) => {
                  if (focusPhase !== 'open' || saving.current) return;
                  setSelectedAreaId(areaId);
                  setSelectedSlot({ index, positionId });
                }} /> : null}
            </View>
          </View>
          <View style={styles.footer}>
            {position && area ? (
              <Text style={styles.description}>{`${area.compartment} · ${area.name} · ${getPositionName(position, t)}`}</Text>
            ) : null}
            <PrimaryButton label={t('consumed.restoreHere')} icon="restore"
              disabled={!canConfirm} loading={isSaving} onPress={confirmPosition} />
          </View>
        </>}
    </SafeAreaView>
  );
}

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  ...getCompactHeaderStyles(mode),
  header: { ...getCompactHeaderStyles(mode).header, gap: 0 },
  title: { ...getCompactHeaderStyles(mode).title, flexShrink: 1 },
  backButton: { width: HEADER_CONTENT_HEIGHT, height: HEADER_CONTENT_HEIGHT, marginLeft: -spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  scene: { flex: 1, minHeight: 0, overflow: 'hidden' },
  guide: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, color: colors.textMuted, fontSize: 14, lineHeight: 22 },
  footer: { padding: spacing.md, gap: spacing.sm },
  description: { color: colors.textMuted, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  feedback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  error: { color: colors.error, fontSize: 16, textAlign: 'center' },
  retry: { alignSelf: 'stretch' },
}));
