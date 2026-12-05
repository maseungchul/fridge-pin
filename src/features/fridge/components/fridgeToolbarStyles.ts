/**
 * @file
 * 홈·등록·편집의 아이콘·문구 버튼과 등록·편집 툴바 배치를 정의한다.
 * 툴바의 표시 방식과 조건은 각 화면에서 관리한다.
 */
import { StyleSheet } from 'react-native';
import { createThemedStyles, spacing } from '@/theme/tokens';
import { FRIDGE_TOOLBAR_ACTION_HEIGHT } from '@/features/fridge/components/fridgeDiagramLayout';

export const HOME_TOOLBAR_EDGE_SPACE = 8;

// 홈 툴바 버튼과 하단 탭의 캡슐에 같은 표면을 적용한다.
export const getHomeControlSurface = createThemedStyles(({ colors }, mode) => StyleSheet.create({
  pill: {
    backgroundColor: mode === 'light' ? colors.surface : '#0D0D0D',
    borderColor: mode === 'light' ? '#E4E4E4' : '#2A2A2A',
    borderWidth: StyleSheet.hairlineWidth, borderRadius: 999,
  },
}));

export const getFridgeToolbarStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  toolbar: {
    flexShrink: 0, paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.toolbar,
  },
  actions: { flexDirection: 'row', gap: spacing.xs },
  action: {
    flex: 1, maxWidth: 110, minWidth: 0, minHeight: FRIDGE_TOOLBAR_ACTION_HEIGHT,
    alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4, paddingVertical: 4,
    borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  label: { flexShrink: 1, color: colors.text, fontSize: 12, fontWeight: '600', textAlign: 'center' },
}));
