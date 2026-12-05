/**
 * @file
 * 더보기의 카테고리 메뉴와 하위 화면을 같은 탭 안에서 전환한다.
 * 하단 탭을 유지하고 뒤로가기·스와이프로 더보기 목록에 돌아갈 수 있게 한다.
 */
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MoreScreen } from '@/screens/MoreScreen';
import { IngredientTagManagementScreen, type TagSelectionActions } from '@/screens/IngredientTagManagementScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { useAppTheme } from '@/theme/ThemeProvider';

export type MoreStackParamList = {
  MoreHome: undefined;
  IngredientTags: undefined;
  Settings: { section: 'language' | 'theme' | 'expirationReminder' } | undefined;
};

const Stack = createNativeStackNavigator<MoreStackParamList>();

export function MoreStackNavigator({ floatingTabBarInset, onTabInteractionBlockedChange, onRefrigeratorDeleted, onTagSelectionModeChange }: {
  floatingTabBarInset: number;
  onTabInteractionBlockedChange: (blocked: boolean) => void;
  onRefrigeratorDeleted: (navigate: () => void) => void;
  onTagSelectionModeChange: (actions: TagSelectionActions | null) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Stack.Navigator initialRouteName="MoreHome" screenOptions={{
      headerShown: false,
      animation: 'slide_from_right',
      contentStyle: { backgroundColor: colors.background },
    }}>
      <Stack.Screen name="MoreHome">
        {props => <MoreScreen {...props} floatingTabBarInset={floatingTabBarInset} onTabInteractionBlockedChange={onTabInteractionBlockedChange}
          onRefrigeratorDeleted={onRefrigeratorDeleted} />}
      </Stack.Screen>
      <Stack.Screen name="Settings">
        {props => <SettingsScreen {...props} floatingTabBarInset={floatingTabBarInset} />}
      </Stack.Screen>
      <Stack.Screen name="IngredientTags">
        {props => <IngredientTagManagementScreen {...props} floatingTabBarInset={floatingTabBarInset}
          onSelectionModeChange={onTagSelectionModeChange} />}
      </Stack.Screen>
    </Stack.Navigator>
  );
}
