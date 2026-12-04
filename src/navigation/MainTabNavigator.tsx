/**
 * @file
 * 공통 하단 탭에서 선택한 탭의 아이콘과 메뉴명을 녹색 배경으로 함께 강조한다.
 * 냉장고·재료·장보기 입력은 상위 Stack에서 열어 입력 중에는 탭을 표시하지 않는다.
 * 탭바에서 하단 안전 영역을 확보하고, 재료 패널·소비 기록 처리 중에는 탭 입력을 막는다.
 * 장보기와 태그 관리에서 항목을 선택할 때는 하단 탭을 작업 도구막대로 전환한다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBar, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarButtonProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import Animated, {
  Easing, FadeIn, FadeInRight, FadeOut, LinearTransition, ReduceMotion,
  useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { SelectionToolbar, SelectionToolbarButton } from '@/components/SelectionToolbar';
import { HomeScreen } from '@/screens/HomeScreen';
import type { TagSelectionActions } from '@/screens/IngredientTagManagementScreen';
import { ShoppingScreen, type ShoppingSelectionActions } from '@/screens/ShoppingScreen';
import { MoreStackNavigator } from '@/navigation/MoreStackNavigator';
import { spacing, createThemedStyles, pressedOpacity } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useTranslation } from '@/i18n/LanguageProvider';
import type { Ingredient, IngredientImportRequest } from '@/features/ingredient/model/ingredient';

export type MainTabParamList = {
  Home: undefined;
  Search: undefined;
  Shopping: undefined;
  More: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();
const tabContentTransition = LinearTransition.duration(200).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);
const tabLabelEntering = FadeInRight.duration(200).withInitialValues({ opacity: 0, translateX: 8 })
  .easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);
const tabBackgroundEntering = FadeIn.duration(180).reduceMotion(ReduceMotion.System);
const tabBackgroundExiting = FadeOut.duration(120).reduceMotion(ReduceMotion.System);
const selectedTabIcons = {
  Home: require('../../assets/tab-fridge-filled.svg'),
  Shopping: require('../../assets/tab-shopping-filled.svg'),
  More: require('../../assets/tab-more-filled.svg'),
};

const tabIcons = {
  Home: require('../../assets/tab-fridge.svg'),
  Search: require('../../assets/tab-search.svg'),
  Shopping: require('../../assets/tab-shopping.svg'),
  More: require('../../assets/tab-more.svg'),
};

/** 터치 영역을 유지하면서 탭의 아이콘과 라벨에 누름 효과를 표시한다. */
function MainTabButton({ children, disabled, onPressIn, onPressOut, onLongPress: _onLongPress,
  ...props }: BottomTabBarButtonProps) {
  const pressProgress = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => {
    const progress = disabled ? 0 : pressProgress.get();
    return {
      transform: [{ scale: 1 - 0.1 * progress }],
      opacity: 1 - (1 - pressedOpacity) * progress,
    };
  });

  useEffect(() => {
    if (disabled) pressProgress.set(0);
  }, [disabled, pressProgress]);

  return (
    <Pressable {...props} disabled={disabled} android_ripple={undefined}
      onPressIn={event => {
        pressProgress.set(withTiming(1, { duration: 100, reduceMotion: ReduceMotion.System }));
        if (!disabled) Haptics.selectionAsync().catch(() => {});
        onPressIn?.(event);
      }}
      onPressOut={event => {
        pressProgress.set(withTiming(0, { duration: 160, reduceMotion: ReduceMotion.System }));
        onPressOut?.(event);
      }}>
      <Animated.View pointerEvents="none" style={[{ alignSelf: 'stretch', alignItems: 'center' }, animatedStyle]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

export function MainTabNavigator({ takeIngredientFormResult, takeIngredientSearchResult, openSearch }: {
  openSearch: () => void;
  takeIngredientFormResult: () => Ingredient | null;
  takeIngredientSearchResult: () => string | null;
}) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { t } = useTranslation();
  const tabLabels = {
    Home: t('tabs.fridge'),
    Search: t('tabs.search'),
    Shopping: t('tabs.shopping'),
    More: t('tabs.more'),
  };
  const [isTabInteractionBlocked, setIsTabInteractionBlocked] = useState(false);
  const [shoppingAction, setShoppingAction] = useState<ShoppingSelectionActions | null>(null);
  const [tagAction, setTagAction] = useState<TagSelectionActions | null>(null);
  const [importRequest, setImportRequest] = useState<IngredientImportRequest | null>(null);
  const clearDeletedRefrigerator = useRef<(() => void) | null>(null);
  const [isDeleteTransition, setIsDeleteTransition] = useState(false);
  const navigateAfterDelete = useRef<(() => void) | null>(null);

  const handleTabInteractionBlockedChange = useCallback((blocked: boolean) => {
    setIsTabInteractionBlocked(blocked);
  }, []);
  const handleShoppingSelectionChange = useCallback((action: ShoppingSelectionActions | null) => {
    setShoppingAction(action);
  }, []);
  const handleTagSelectionChange = useCallback((action: TagSelectionActions | null) => {
    setTagAction(action);
  }, []);

  useEffect(() => {
    if (!isDeleteTransition || !navigateAfterDelete.current) return;
    const navigate = navigateAfterDelete.current;
    navigateAfterDelete.current = null;
    navigate();
  }, [isDeleteTransition]);

  return (
    <Tab.Navigator initialRouteName="Home" tabBar={props => tagAction && props.state.routes[props.state.index]?.name === 'More' ? (
      <SelectionToolbar background="background">
        <SelectionToolbarButton icon="trash-can-outline"
          label={t('common.delete')}
          disabled={tagAction.disabled} destructive onPress={tagAction.onDelete} />
      </SelectionToolbar>
    ) : shoppingAction ? (
      <SelectionToolbar background="background">
        <SelectionToolbarButton icon={shoppingAction.isUndo ? 'restore' : 'check-circle-outline'}
          label={t(shoppingAction.isUndo ? 'shopping.undoPurchase' : 'shopping.purchasedTab')}
          disabled={shoppingAction.disabled} onPress={shoppingAction.onPurchase} />
        {shoppingAction.onRegister ? (
          <SelectionToolbarButton icon="checkbox-marked-circle-plus-outline" label={t('shopping.registerAsIngredient')}
            disabled={shoppingAction.disabled || shoppingAction.registrationDisabled} onPress={shoppingAction.onRegister} />
        ) : null}
        {shoppingAction.onDelete ? (
          <SelectionToolbarButton icon="trash-can-outline" label={t('common.delete')} accessibilityLabel={t('shopping.deleteSelected')}
            disabled={shoppingAction.disabled} destructive onPress={shoppingAction.onDelete} />
        ) : null}
      </SelectionToolbar>
    ) : <BottomTabBar {...props} />} screenListeners={{
      tabPress: () => setIsDeleteTransition(false),
    }} screenOptions={({ route }) => ({
      headerShown: false,
      animation: isDeleteTransition ? 'shift' : 'none',
      sceneStyleInterpolator: isDeleteTransition ? ({ current }) => ({
        sceneStyle: { transform: [{ translateX: current.progress.interpolate({
          inputRange: [-1, 0, 1], outputRange: [-width, 0, width],
        }) }] },
      }) : undefined,
      title: tabLabels[route.name],
      tabBarLabelVisibilityMode: 'unlabeled',
      tabBarAccessibilityLabel: tabLabels[route.name],
      sceneStyle: styles.scene,
      tabBarStyle: [styles.tabBar, {
        height: 50 + insets.bottom,
        paddingBottom: insets.bottom,
        paddingLeft: spacing.sm + insets.left,
        paddingRight: spacing.sm + insets.right,
      }],
      tabBarButton: props => {
        const focused = props['aria-selected'] === true;
        const icon = focused && route.name !== 'Search' ? selectedTabIcons[route.name] : tabIcons[route.name];

        return (
          <MainTabButton {...props} disabled={isTabInteractionBlocked}
            accessibilityState={{ ...props.accessibilityState, selected: focused, disabled: isTabInteractionBlocked }}
            accessibilityElementsHidden={isTabInteractionBlocked}
            importantForAccessibility={isTabInteractionBlocked ? 'no-hide-descendants' : 'auto'}
            style={[props.style, styles.button]}>
            <Animated.View layout={tabContentTransition}
              style={[styles.tabContent, focused && styles.selectedTabContent,
                focused && route.name === 'Shopping' && styles.selectedShoppingTabContent]}>
              {focused && <Animated.View entering={tabBackgroundEntering} exiting={tabBackgroundExiting} style={styles.selectedTabBackground} />}
              <Image source={icon} style={[styles.icon, route.name === 'Shopping' && styles.shoppingIcon]}
                contentFit="contain" tintColor={focused ? colors.chilled : colors.textMuted} accessible={false} />
              {focused && <Animated.Text entering={tabLabelEntering} numberOfLines={1} style={styles.label}>{tabLabels[route.name]}</Animated.Text>}
            </Animated.View>
          </MainTabButton>
        );
      },
    })}>
      <Tab.Screen name="Home">
        {props => <HomeScreen {...props} onTabInteractionBlockedChange={handleTabInteractionBlockedChange}
          clearDeletedRefrigeratorRef={clearDeletedRefrigerator}
          takeIngredientFormResult={takeIngredientFormResult} takeIngredientSearchResult={takeIngredientSearchResult}
          importRequest={importRequest} onImportRequestChange={setImportRequest} />}
      </Tab.Screen>
      <Tab.Screen name="Shopping">
        {props => <ShoppingScreen {...props} onSelectionModeChange={handleShoppingSelectionChange} onRequestIngredientImport={setImportRequest} />}
      </Tab.Screen>
      {/* 검색은 별도 화면으로 열어 현재 탭의 선택 상태를 유지한다. */}
      <Tab.Screen name="Search" component={EmptySearchTab} listeners={{
        tabPress: event => {
          event.preventDefault();
          openSearch();
        },
      }} />
      <Tab.Screen name="More">
        {() => <MoreStackNavigator onTabInteractionBlockedChange={setIsTabInteractionBlocked} onTagSelectionModeChange={handleTagSelectionChange}
          onRefrigeratorDeleted={navigate => {
            clearDeletedRefrigerator.current?.();
            navigateAfterDelete.current = navigate;
            setIsDeleteTransition(true);
          }} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

function EmptySearchTab() { return null; }

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  scene: { backgroundColor: colors.background },
  tabBar: {
    backgroundColor: colors.navigationBackground, paddingTop: 0,
    borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth,
    elevation: 0, shadowOpacity: 0,
  },
  button: { minHeight: 44, borderRadius: 18, padding: 0, flexDirection: 'column', justifyContent: 'center' },
  tabContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 36, maxWidth: '100%' },
  selectedTabContent: {
    // SVG 안쪽의 빈 공간을 포함해 아이콘과 메뉴명 바깥 여백을 맞춘다.
    gap: spacing.xs, paddingStart: 3, paddingEnd: 8, paddingVertical: 4,
  },
  selectedShoppingTabContent: { paddingStart: 6 },
  selectedTabBackground: {
    ...StyleSheet.absoluteFill, borderRadius: 6,
    backgroundColor: mode === 'light' ? `${colors.chipSelected}B3` : `${colors.chilledBackground}80`,
  },
  icon: { width: 28, height: 28 },
  shoppingIcon: { width: 32, height: 32, transform: [{ translateY: -1 }] },
  label: { flexShrink: 1, fontSize: 14, color: colors.chilled },
}));
