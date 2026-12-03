/**
 * @file
 * 검색 화면에서 공통으로 사용하는 입력창과 지우기 버튼을 표시한다.
 * 화면별 검색 조건은 입력창 앞이나 내부에 전달할 수 있다.
 */
import { useRef } from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { FeedbackPressable } from '@/components/FeedbackPressable';
import { useTranslation } from '@/i18n/LanguageProvider';
import { useAppTheme } from '@/theme/ThemeProvider';
import { createThemedStyles, spacing } from '@/theme/tokens';

interface SearchBarProps {
  value: string;
  onChangeText: (value: string) => void;
  label: string;
  style?: StyleProp<ViewStyle>;
  inputRef?: RefObject<ComponentRef<typeof TextInput> | null>;
  autoFocus?: boolean;
  disabled?: boolean;
  onClear?: () => void;
  clearLabel?: string;
  leadingFields?: ReactNode;
  inputPrefix?: ReactNode;
  inputOverlay?: ReactNode;
  inputContainerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

export function SearchBar({ value, onChangeText, label, style, inputRef, autoFocus, disabled = false,
  onClear, clearLabel, leadingFields, inputPrefix, inputOverlay, inputContainerStyle, inputStyle }: SearchBarProps) {
  const { colors, mode } = useAppTheme();
  const { t } = useTranslation();
  const styles = getStyles(mode);
  const localInput = useRef<ComponentRef<typeof TextInput>>(null);
  const input = inputRef ?? localInput;

  function clear() {
    if (onClear) onClear();
    else onChangeText('');
    input.current?.focus();
  }

  return (
    <View style={[styles.bar, style, disabled && styles.disabled]} pointerEvents={disabled ? 'none' : 'auto'}>
      <Image source={require('../../assets/search.svg')} style={styles.icon}
        contentFit="contain" tintColor={colors.textMuted} accessible={false} />
      <View style={styles.fields}>
        {leadingFields}
        <View style={styles.activeField}>
          {inputPrefix}
          <View style={[styles.inputContainer, inputContainerStyle]}>
            {inputOverlay}
            <TextInput ref={input} value={value} onChangeText={onChangeText} style={[styles.input, inputStyle]}
              autoFocus={autoFocus && !disabled} editable={!disabled} accessibilityState={{ disabled }}
              accessibilityLabel={label} placeholder={label}
              placeholderTextColor={mode === 'dark' ? '#89928E' : '#999999'}
              keyboardAppearance={mode} autoCorrect={false} returnKeyType="done" />
          </View>
        </View>
      </View>
      {value ? <FeedbackPressable accessibilityRole="button" accessibilityLabel={clearLabel ?? t('search.clear')}
        disabled={disabled} onPress={clear} style={styles.clearButton}>
        <Image source={require('../../assets/clear-circle.svg')} style={styles.icon}
          contentFit="contain" tintColor={colors.textMuted} accessible={false} />
      </FeedbackPressable> : null}
    </View>
  );
}

const getStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  bar: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.sm,
    backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  disabled: { opacity: 0.55 },
  icon: { width: 22, height: 22 },
  fields: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, rowGap: 4,
    paddingVertical: 12 },
  activeField: { flexGrow: 1, flexBasis: 100, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inputContainer: { flex: 1, minWidth: 0, justifyContent: 'center' },
  // 입력 글자의 기준선은 네이티브 한 줄 입력에 맡기고 검색 행 안에서 가운데에 둔다.
  input: { height: 22, color: colors.text, fontSize: 16,
    paddingRight: spacing.sm, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center' },
  clearButton: { width: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
}));
