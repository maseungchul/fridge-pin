/**
 * @file
 * PrimaryButton은 주요·보조 동작의 색상을 구분하는 공통 버튼이다.
 * 비활성화·로딩·누름 상태에 따라 표시를 바꾸고, 로딩 중에는 추가 입력을 막는다.
 * 클릭 시 처리와 로딩 상태 관리는 호출하는 화면이 담당한다.
 */
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { MaterialDesignIcons } from '@react-native-vector-icons/material-design-icons';
import { Image } from 'expo-image';
import type { ComponentProps } from 'react';
import type { PressableProps, StyleProp, TextStyle, ViewStyle } from 'react-native';
import { createThemedStyles, pressedOpacity } from '@/theme/tokens';
import { useAppTheme } from '@/theme/ThemeProvider';
import { FeedbackPressable } from '@/components/FeedbackPressable';

// 버튼 문구와 클릭 처리, 표시 상태, 추가 스타일을 호출하는 쪽에서 전달한다.
interface PrimaryButtonProps {
  label: string;
  icon?: ComponentProps<typeof MaterialDesignIcons>['name'];
  iconColor?: ComponentProps<typeof MaterialDesignIcons>['color'];
  onPress: PressableProps['onPress'];
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  interactionBlocked?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
}

/** 전달받은 상태에 맞춰 버튼 문구 또는 로딩 표시를 렌더링한다. */
export function PrimaryButton({
  label,
  icon,
  iconColor,
  onPress,
  variant = 'primary',
  disabled = false,
  interactionBlocked = false,
  loading = false,
  style,
  labelStyle,
}: PrimaryButtonProps) {
  const { mode, colors } = useAppTheme();
  const styles = getStyles(mode);
  // 명시적인 비활성화뿐 아니라 처리 중인 상태에서도 중복 클릭을 막는다.
  const isDisabled = disabled || loading;

  return (
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled || interactionBlocked }}
      feedback="none"
      disabled={isDisabled}
      interactionBlocked={interactionBlocked}
      onPress={onPress}
      style={[
        styles.button,
        variant === 'secondary' && styles.secondary,
        style,
      ]}
    >
      {/* 로딩 중에는 문구 대신 진행 표시를 보여준다. */}
      {({ pressed }) => loading ? (
        <ActivityIndicator color={variant === 'secondary' ? colors.text : colors.buttonText} />
      ) : (
        <>
          {(icon === 'plus' || icon === 'restore') && (iconColor === undefined || typeof iconColor === 'string') ? <Image source={icon === 'plus' ? require('../../assets/ingredient-add.svg') : require('../../assets/icon-restore.svg')}
            style={[{ width: 20, height: 20 }, pressed && styles.pressedContent]} contentFit="contain"
            tintColor={iconColor ?? (variant === 'secondary' ? colors.text : colors.buttonText)} accessible={false} />
            : icon ? <MaterialDesignIcons name={icon} size={20} color={iconColor ?? (variant === 'secondary' ? colors.text : colors.buttonText)}
              accessible={false} style={[styles.icon, pressed && styles.pressedContent]} /> : null}
          <Text style={[styles.text, variant === 'secondary' && styles.secondaryText, labelStyle, pressed && styles.pressedContent]}>{label}</Text>
        </>
      )}
    </FeedbackPressable>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  // 버튼 안의 문구와 로딩 표시를 중앙에 배치한다.
  button: {
    height: 54,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.button,
    borderRadius: 10,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: {
    lineHeight: 22,
    includeFontPadding: false,
  },
  pressedContent: { opacity: pressedOpacity },
  text: {
    color: colors.buttonText,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryText: {
    color: colors.text,
  },
}));
