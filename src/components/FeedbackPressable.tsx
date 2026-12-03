/**
 * @file
 * FeedbackPressable은 버튼·선택 영역의 호버·누름·비활성화 효과를 공통으로 처리한다.
 * 배치와 선택 상태는 호출자가 정하고, 버튼 종류에 따라 배경 또는 아이콘 색상을 적용한다.
 */
import { Children, cloneElement, isValidElement, useEffect, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import { MaterialDesignIcons } from '@react-native-vector-icons/material-design-icons';
import { Image } from 'expo-image';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { createThemedStyles } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';

interface FeedbackPressableProps extends PressableProps {
  feedback?: 'primary' | 'default' | 'danger' | 'chilled' | 'chip' | 'none';
  // 아이콘 전용 버튼은 배경 대신 아이콘 색상으로 누름 상태를 표시한다.
  iconFeedback?: boolean;
  // 터치 영역과 구분선을 유지하고 안쪽 콘텐츠만 축소한다.
  scaleContentStyle?: StyleProp<ViewStyle>;
  pressedScale?: number;
  contentStyle?: StyleProp<ViewStyle>;
  leadingContent?: ReactNode;
  trailingContent?: ReactNode;
  // 일시적인 입력 차단은 비활성화 색상 없이 처리한다.
  interactionBlocked?: boolean;
}

/** 마우스 호버와 터치 누름에 같은 색상을 적용하며, 비활성화 중에는 효과를 막는다. */
export function FeedbackPressable({ feedback = 'default', iconFeedback = false, children, disabled, interactionBlocked = false, style,
  onHoverIn, onHoverOut, onPressIn, onPressOut, scaleContentStyle, pressedScale = 0.97, contentStyle, leadingContent, trailingContent,
  ...props }: FeedbackPressableProps) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  const [hovered, setHovered] = useState(false);
  const isDisabled = disabled || interactionBlocked;
  const scaleContent = scaleContentStyle !== undefined;
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: isDisabled ? 1 : scale.get() }] }));

  useEffect(() => {
    if (isDisabled || !scaleContent) scale.set(1);
  }, [isDisabled, scale, scaleContent]);

  return (
    <>
      <Pressable {...props} disabled={isDisabled}
        onPressIn={scaleContent ? event => {
          scale.set(withTiming(pressedScale, { duration: 100, reduceMotion: ReduceMotion.System }));
          onPressIn?.(event);
        } : onPressIn}
        onPressOut={scaleContent ? event => {
          scale.set(withTiming(1, { duration: 160, reduceMotion: ReduceMotion.System }));
          onPressOut?.(event);
        } : onPressOut}
        onHoverIn={event => { setHovered(true); onHoverIn?.(event); }}
        onHoverOut={event => { setHovered(false); onHoverOut?.(event); }}
        style={state => [
          typeof style === 'function' ? style(state) : style,
          disabled && styles.disabled,
          !iconFeedback && !isDisabled && (state.pressed || hovered) && styles[feedback],
        ]}>
        {iconFeedback || scaleContent ? state => {
          const content = typeof children === 'function' ? children(state) : children;
          if (scaleContent) {
            return <View style={[contentStyle, !isDisabled && state.pressed && styles.pressedContent]}>
              {leadingContent}
              <Animated.View style={[scaleContentStyle, animatedStyle]}>
                {content}
              </Animated.View>
              {trailingContent}
            </View>;
          }
          const pressedColor = !isDisabled && (state.pressed || hovered)
            ? feedback === 'danger' ? colors.errorPressed : colors.iconPressed
            : undefined;
          return Children.map(content, child => {
            if (isValidElement<ComponentProps<typeof MaterialDesignIcons>>(child) && child.type === MaterialDesignIcons) {
              return cloneElement(child, {
                pointerEvents: 'none',
                color: pressedColor ?? child.props.color,
              });
            }
            if (isValidElement<ComponentProps<typeof Image>>(child) && child.type === Image) {
              return cloneElement(child, { tintColor: pressedColor ?? child.props.tintColor });
            }
            return child;
          });
        } : children}
      </Pressable>
    </>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  primary: { backgroundColor: colors.buttonPressed },
  chilled: { backgroundColor: colors.chilledPressed },
  chip: { borderColor: colors.chipSelected },
  default: { backgroundColor: colors.sageLight },
  danger: { backgroundColor: colors.rose },
  none: {},
  pressedContent: { opacity: 0.6 },
  disabled: { opacity: 0.42 },
}));
