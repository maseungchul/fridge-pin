/**
 * @file
 * FeedbackPressable은 버튼·선택 영역의 누름·비활성화 효과를 공통으로 처리한다.
 * 배치와 선택 상태는 호출자가 정하고, 누르는 동안 버튼이나 안쪽 콘텐츠를 옅게 표시한다.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import { pressedOpacity } from '@/theme/tokens';

interface FeedbackPressableProps extends PressableProps {
  feedback?: 'opacity' | 'none';
  // 터치 영역과 구분선을 유지하고 안쪽 콘텐츠에만 누름 효과를 적용한다.
  scaleContentStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  leadingContent?: ReactNode;
  trailingContent?: ReactNode;
  // 일시적인 입력 차단은 비활성화 색상 없이 처리한다.
  interactionBlocked?: boolean;
}

/** 활성 버튼의 터치 누름에 불투명도를 적용한다. */
export function FeedbackPressable({ feedback = 'opacity', children, disabled, interactionBlocked = false, style,
  scaleContentStyle, contentStyle, leadingContent, trailingContent,
  ...props }: FeedbackPressableProps) {
  const isDisabled = disabled || interactionBlocked;
  const scaleContent = scaleContentStyle !== undefined;

  return (
    <>
      <Pressable {...props} disabled={isDisabled}
        style={state => [
          typeof style === 'function' ? style(state) : style,
          disabled && styles.disabled,
          !scaleContent && feedback === 'opacity' && !isDisabled && state.pressed && styles.pressedContent,
        ]}>
        {scaleContent ? state => (
          <View style={[contentStyle, !isDisabled && state.pressed && styles.pressedContent]}>
            {leadingContent}
            <View style={scaleContentStyle}>
              {typeof children === 'function' ? children(state) : children}
            </View>
            {trailingContent}
          </View>
        ) : children}
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  pressedContent: { opacity: pressedOpacity },
  disabled: { opacity: 0.42 },
});
