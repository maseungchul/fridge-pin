/**
 * @file
 * 공통 하단 탭에는 이동 메뉴를 묶어 표시하고 검색 버튼은 오른쪽에 따로 둔다.
 * 냉장고·재료·장보기 입력은 상위 Stack에서 열어 입력 중에는 탭을 표시하지 않는다.
 * 탭바에서 하단 안전 영역을 확보하고, 재료 패널·소비 기록 처리 중에는 탭 입력을 막는다.
 * 장보기와 태그 관리에서 항목을 선택할 때는 하단 탭을 작업 도구막대로 전환한다.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBar, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { BottomTabBarButtonProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SelectionToolbar, SelectionToolbarButton } from '@/components/SelectionToolbar';
import { SlidingTabIndicator, TAB_INDICATOR_SIZE, TAB_INDICATOR_TRAVEL_DURATION } from '@/components/SlidingTabIndicator';
import { getHomeControlSurface, HOME_TOOLBAR_EDGE_SPACE } from '@/features/fridge/components/fridgeToolbarStyles';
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
const TAB_BUTTON_SIZE = 50;
const SELECTED_TAB_LIFT = 5;
const NAVIGATION_TAB_WIDTH = 64;
// 툴바의 행 간격과 마지막 도구 뒤쪽 여백을 합친 값에 맞춘다.
const TAB_GROUP_SEARCH_GAP = spacing.xs + HOME_TOOLBAR_EDGE_SPACE;
const selectedTabIcons = {
  Home: require('../../assets/tab-fridge-filled.svg'),
  Shopping: require('../../assets/tab-shopping-filled.svg'),
  More: require('../../assets/tab-more-filled.svg'),
};

// 이동 탭의 표시 순서는 화면 등록 순서와 같다.
const tabGroupRoutes = Object.keys(selectedTabIcons);
const TAB_GROUP_WIDTH = NAVIGATION_TAB_WIDTH * tabGroupRoutes.length;

const tabIcons = {
  Home: require('../../assets/tab-fridge.svg'),
  Search: require('../../assets/search.svg'),
  Shopping: require('../../assets/tab-shopping.svg'),
  More: require('../../assets/tab-more.svg'),
};

/** 터치 영역을 유지하면서 아이콘의 누름 효과와 선택 시 높이 변화를 표시한다. */
function MainTabButton({ children, disabled, focused, onPressIn, onPressOut, onLongPress: _onLongPress,
  ...props }: BottomTabBarButtonProps & { focused: boolean }) {
  const pressProgress = useSharedValue(0);
  const iconOffsetY = useSharedValue(focused ? -SELECTED_TAB_LIFT : 0);
  const animatedStyle = useAnimatedStyle(() => {
    const progress = disabled ? 0 : pressProgress.get();
    return {
      transform: [{ translateY: iconOffsetY.get() }, { scale: 1 - 0.1 * progress }],
      opacity: 1 - (1 - pressedOpacity) * progress,
    };
  });

  useLayoutEffect(() => {
    // 원이 이동하는 동안 이전 아이콘은 내려오고 새 아이콘은 올라간다.
    iconOffsetY.set(withTiming(focused ? -SELECTED_TAB_LIFT : 0, {
      duration: TAB_INDICATOR_TRAVEL_DURATION,
      reduceMotion: ReduceMotion.System,
    }));
  }, [focused, iconOffsetY]);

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
  const tabBarContentWidth = TAB_GROUP_WIDTH + TAB_GROUP_SEARCH_GAP + TAB_BUTTON_SIZE;
  const horizontalPadding = Math.max(insets.left, insets.right, (width - tabBarContentWidth) / 2);
  const bottomPadding = Math.max(insets.bottom, spacing.xs);
  const floatingTabBarInset = TAB_BUTTON_SIZE + bottomPadding;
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
      tabBarStyle: [styles.tabBar, route.name === 'Home' ? {
        height: floatingTabBarInset, paddingBottom: bottomPadding, paddingHorizontal: horizontalPadding,
      } : {
        position: 'absolute', zIndex: 1, backgroundColor: 'transparent',
        height: TAB_BUTTON_SIZE, bottom: bottomPadding, start: horizontalPadding, end: horizontalPadding,
        paddingBottom: 0, paddingHorizontal: 0,
      }],
      tabBarBackground: () => {
        const tabIndex = tabGroupRoutes.indexOf(route.name);
        // 장보기 원은 카트 바퀴 사이에 맞춘다.
        const iconCenterOffset = route.name === 'Shopping' ? 2 : 0;
        const indicatorX = NAVIGATION_TAB_WIDTH * (tabIndex + 0.5)
          + iconCenterOffset - TAB_INDICATOR_SIZE / 2;
        return (
          <View style={[styles.tabGroup, {
            top: 0,
            start: route.name === 'Home' ? horizontalPadding : 0,
            bottom: route.name === 'Home' ? bottomPadding : 0,
          }]}>
            <View style={[StyleSheet.absoluteFill, styles.pill]} />
            {tabIndex >= 0 && (
              <SlidingTabIndicator tab={route.name} x={indicatorX}
                y={TAB_BUTTON_SIZE - 9 - TAB_INDICATOR_SIZE / 2} />
            )}
          </View>
        );
      },
      tabBarItemStyle: route.name === 'Search'
        ? [styles.tabItem, styles.pill, styles.searchItem] : styles.tabItem,
      tabBarButton: props => {
        const isSearch = route.name === 'Search';
        const focused = !isSearch && props['aria-selected'] === true;
        const selectedIcon = !isSearch && focused ? selectedTabIcons[route.name] : undefined;

        return (
          <MainTabButton {...props} focused={focused} disabled={isTabInteractionBlocked}
            role={isSearch ? 'button' : props.role}
            aria-selected={isSearch ? undefined : focused}
            accessibilityState={{ ...props.accessibilityState,
              selected: isSearch ? undefined : focused, disabled: isTabInteractionBlocked }}
            accessibilityElementsHidden={isTabInteractionBlocked}
            importantForAccessibility={isTabInteractionBlocked ? 'no-hide-descendants' : 'auto'}
            style={[props.style, styles.button]}>
            <View style={styles.iconSlot}>
              <Image source={selectedIcon ?? tabIcons[route.name]}
                style={[styles.icon, route.name === 'Shopping' && styles.shoppingIcon]}
                contentFit="contain" tintColor={focused ? colors.chilled : colors.textMuted}
                accessible={false} />
            </View>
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
        {props => <ShoppingScreen {...props} floatingTabBarInset={floatingTabBarInset}
          onSelectionModeChange={handleShoppingSelectionChange} onRequestIngredientImport={setImportRequest} />}
      </Tab.Screen>
      <Tab.Screen name="More">
        {() => <MoreStackNavigator floatingTabBarInset={floatingTabBarInset}
          onTabInteractionBlockedChange={setIsTabInteractionBlocked} onTagSelectionModeChange={handleTagSelectionChange}
          onRefrigeratorDeleted={navigate => {
            clearDeletedRefrigerator.current?.();
            navigateAfterDelete.current = navigate;
            setIsDeleteTransition(true);
          }} />}
      </Tab.Screen>
      {/* 검색은 별도 화면으로 열어 현재 탭의 선택 상태를 유지한다. */}
      <Tab.Screen name="Search" component={EmptySearchTab} listeners={{
        tabPress: event => {
          event.preventDefault();
          openSearch();
        },
      }} />
    </Tab.Navigator>
  );
}

function EmptySearchTab() { return null; }

const getStyles = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  scene: { backgroundColor: colors.background },
  tabBar: {
    backgroundColor: colors.background,
    borderTopWidth: 0, elevation: 0, shadowOpacity: 0,
  },
  pill: getHomeControlSurface(mode).pill,
  tabGroup: { position: 'absolute', width: TAB_GROUP_WIDTH },
  tabItem: { flex: 0, width: NAVIGATION_TAB_WIDTH },
  searchItem: {
    alignSelf: 'flex-end', marginStart: TAB_GROUP_SEARCH_GAP,
    width: TAB_BUTTON_SIZE, height: TAB_BUTTON_SIZE,
  },
  button: { flex: 1, padding: 0, paddingHorizontal: spacing.xs, flexDirection: 'column', justifyContent: 'center' },
  iconSlot: { width: 44, height: 30, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 28, height: 28 },
  shoppingIcon: { width: 32, height: 32, transform: [{ translateY: -1 }] },
}));
