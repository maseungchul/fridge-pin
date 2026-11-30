/**
 * @file
 * Gorhom 시트로 재료 패널을 표시하고 본문 스크롤과 제목 드래그를 구분한다.
 * 시작 높이·높이 변경을 호출자와 공유하고, 닫기 애니메이션이 끝난 뒤 호출자에게 알린다.
 */
import { BottomSheetBackdrop, BottomSheetModal, useBottomSheetInternal } from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps, BottomSheetModalProps } from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PropsWithChildren, ReactNode, Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';

export interface BottomSheetRef {
  close: () => void;
}

export interface BottomSheetProps {
  ref?: Ref<BottomSheetRef>;
  children: ReactNode;
  header?: ReactNode;
  disabled: boolean;
  initialIndex?: number;
  snapPoints?: BottomSheetModalProps['snapPoints'];
  keyboardBlurBehavior?: BottomSheetModalProps['keyboardBlurBehavior'];
  onIndexChange?: (index: number) => void;
  onClose: () => void;
}

const SNAP_POINTS = ['50%', '100%'];
// 시트 닫기 완료가 기본 스프링의 정착 시간에 늦춰지지 않도록 전환 시간을 고정한다.
const TRANSITION_ANIMATION = { duration: 240 };

// 포털에 표시되는 제목과 본문을 하나의 모달 접근성 경계로 묶는다.
function SheetContainer({ children }: PropsWithChildren) {
  return <View style={StyleSheet.absoluteFill} pointerEvents="box-none" accessibilityViewIsModal>{children}</View>;
}

function SheetContent({ children, onClose }: PropsWithChildren<{
  onClose: () => void;
}>) {
  const { mode } = useAppTheme();
  const styles = getStyles(mode);
  const { animatedLayoutState, animatedPosition } = useBottomSheetInternal();
  // Gorhom의 본문은 최대 높이를 기준으로 배치되므로 반높이에서도 마지막 항목까지 스크롤되게 제한한다.
  const contentStyle = useAnimatedStyle(() => {
    const { containerHeight, handleHeight } = animatedLayoutState.value;
    return { maxHeight: Math.max(0, containerHeight - animatedPosition.value - handleHeight) };
  });
  // 하단 안전 영역은 각 목록의 스크롤 콘텐츠에 포함해 고정된 빈 띠가 생기지 않게 한다.
  return (
    <Animated.View style={[styles.content, contentStyle]} onAccessibilityEscape={onClose}>
      {children}
    </Animated.View>
  );
}

export function BottomSheet({ ref, children, header, disabled, initialIndex = 0, snapPoints = SNAP_POINTS,
  keyboardBlurBehavior, onIndexChange, onClose }: BottomSheetProps) {
  const { mode } = useAppTheme();
  const styles = getStyles(mode);
  const sheetRef = useRef<BottomSheetModal>(null);
  const phase = useRef<'open' | 'closing' | 'closed'>('open');
  const insets = useSafeAreaInsets();
  useEffect(() => {
    sheetRef.current?.present();
  }, []);
  const close = useCallback(() => {
    if (disabled || phase.current !== 'open') return;
    phase.current = 'closing';
    sheetRef.current?.dismiss();
  }, [disabled]);
  useImperativeHandle(ref, () => ({ close }), [close]);
  // iOS는 opacity 0인 뷰를 터치 대상에서 제외하므로 배경색의 알파값으로 암전 강도를 조절한다.
  const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
    <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1}
      pressBehavior={disabled ? 'none' : 'close'} opacity={1} accessible={false}
      style={[props.style, styles.backdrop]} />
  ), [disabled, styles.backdrop]);
  // 포털의 손잡이 컴포넌트 타입을 유지하고 제목과 닫기 동작만 갱신한다.
  const [handle] = useState(() => {
    let snapshot = { header, close };
    const listeners = new Set<() => void>();
    const subscribe = (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    };
    const getSnapshot = () => snapshot;

    function SheetHandle() {
      const { mode } = useAppTheme();
      const styles = getStyles(mode);
      const { header, close } = useSyncExternalStore(subscribe, getSnapshot);
      return (
        <View onAccessibilityEscape={close}>
          <View style={styles.dragIndicator} pointerEvents="none" accessible={false} />
          {header}
        </View>
      );
    }

    return {
      Component: SheetHandle,
      update(next: typeof snapshot) {
        if (snapshot.header === next.header && snapshot.close === next.close) return;
        snapshot = next;
        listeners.forEach(listener => listener());
      },
    };
  });
  useLayoutEffect(() => { handle.update({ header, close }); }, [handle, header, close]);
  return (
    <BottomSheetModal ref={sheetRef} index={initialIndex} snapPoints={snapPoints} keyboardBlurBehavior={keyboardBlurBehavior}
      animationConfigs={TRANSITION_ANIMATION}
      topInset={insets.top} handleComponent={handle.Component} backdropComponent={renderBackdrop}
      containerComponent={SheetContainer}
      enableDynamicSizing={false} enableOverDrag={false} enableContentPanningGesture={false}
      enableHandlePanningGesture={!disabled} enablePanDownToClose={!disabled}
      backgroundStyle={styles.background}
      onChange={index => {
        if (phase.current === 'open' && index >= 0) onIndexChange?.(index);
      }}
      onDismiss={() => {
        if (phase.current === 'closed') return;
        phase.current = 'closed';
        onClose();
      }}>
      <SheetContent onClose={close}>
        {children}
      </SheetContent>
    </BottomSheetModal>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  content: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  background: { backgroundColor: colors.surface, borderRadius: 24 },
  dragIndicator: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3,
    marginTop: spacing.xs, marginBottom: 5, backgroundColor: colors.sheetHandle },
}));
