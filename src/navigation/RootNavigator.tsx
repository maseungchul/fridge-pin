/**
 * @file
 * RootNavigator는 앱에서 사용할 화면과 화면 전환 방식을 구성한다.
 * 기본 하단 탭을 시작 화면으로 표시하고 검색·입력·위치 선택을 별도 화면으로 연다.
 */
import { useCallback, useRef } from 'react';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MainTabNavigator, type MainTabParamList } from '@/navigation/MainTabNavigator';
import { RefrigeratorRegistrationScreen } from '@/screens/RefrigeratorRegistrationScreen';
import { IngredientFormScreen } from '@/screens/IngredientFormScreen';
import { IngredientPositionScreen } from '@/screens/IngredientPositionScreen';
import { IngredientSearchScreen } from '@/screens/IngredientSearchScreen';
import { ShoppingFormScreen } from '@/screens/ShoppingFormScreen';
import type { PurchasedShoppingItem, ShoppingItem } from '@/db/shoppingRepository';
import type { Ingredient, IngredientDraft } from '@/features/ingredient/model/ingredient';
import { useAppTheme } from '@/theme/ThemeProvider';

// 냉장고 ID가 있으면 저장된 구성을 편집하고, 매개변수가 없으면 신규 등록한다.
export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  RefrigeratorRegistration: { refrigeratorId: string } | undefined;
  IngredientForm: {
    position: Pick<Ingredient, 'slotId' | 'drawerNumber'>;
    ingredient?: Ingredient;
    draft: IngredientDraft;
  };
  IngredientRestore: { id: string; consumedAt: string };
  IngredientSearch: undefined;
  IngredientAssign: { ids: string[] };
  ShoppingIngredientRegistration: { items: PurchasedShoppingItem[] };
  ShoppingForm: { item: ShoppingItem } | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

/** 화면을 Navigator에 등록하고 공통 전환 효과와 헤더 표시를 설정한다. */
export function RootNavigator() {
  const { colors } = useAppTheme();
  // 화면을 닫기 전에 전달한 저장 결과를 홈 복귀 시 한 번만 가져간다.
  const ingredientFormResult = useRef<Ingredient | null>(null);
  const updateIngredientFormResult = useCallback((result: Ingredient) => {
    ingredientFormResult.current = result;
  }, []);
  const takeIngredientFormResult = useCallback(() => {
    const result = ingredientFormResult.current;
    ingredientFormResult.current = null;
    return result;
  }, []);
  const ingredientSearchResult = useRef<string | null>(null);
  const takeIngredientSearchResult = useCallback(() => {
    const id = ingredientSearchResult.current;
    ingredientSearchResult.current = null;
    return id;
  }, []);

  return (
    <Stack.Navigator
      screenOptions={{
        animation: 'slide_from_right',
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="MainTabs">
        {props => <MainTabNavigator {...props} takeIngredientFormResult={takeIngredientFormResult}
          takeIngredientSearchResult={takeIngredientSearchResult}
          openSearch={() => props.navigation.navigate('IngredientSearch')} />}
      </Stack.Screen>
      <Stack.Screen
        component={RefrigeratorRegistrationScreen}
        name="RefrigeratorRegistration"
        options={{ gestureEnabled: false }}
      />
      <Stack.Screen name="IngredientForm" options={{
        presentation: 'transparentModal', animation: 'none', gestureEnabled: false,
        contentStyle: { backgroundColor: 'transparent' },
      }}>
        {props => <IngredientFormScreen {...props} onSaved={updateIngredientFormResult} />}
      </Stack.Screen>
      <Stack.Screen name="IngredientSearch" options={{ animation: 'none' }}>
        {props => <IngredientSearchScreen {...props} onSelectIngredient={id => {
          ingredientSearchResult.current = id;
          // 검색 화면을 닫으면서 기존 하단 탭에서 냉장고 탭을 선택한다.
          props.navigation.popTo('MainTabs', { screen: 'Home' });
        }} />}
      </Stack.Screen>
      <Stack.Screen name="IngredientRestore" component={IngredientPositionScreen} />
      <Stack.Screen name="IngredientAssign" component={IngredientPositionScreen} />
      <Stack.Screen name="ShoppingIngredientRegistration" component={IngredientPositionScreen} />
      <Stack.Screen name="ShoppingForm" component={ShoppingFormScreen} options={{
        presentation: 'transparentModal', animation: 'none', gestureEnabled: false,
        contentStyle: { backgroundColor: 'transparent' },
      }} />
    </Stack.Navigator>
  );
}
