import { useId } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT } from '@/theme/tokens';
import { AppText } from './AppText';

export interface TextFieldProps extends Pick<
  TextInputProps,
  | 'placeholder'
  | 'autoFocus'
  | 'returnKeyType'
  | 'onSubmitEditing'
  | 'onBlur'
  | 'maxLength'
  | 'autoCapitalize'
> {
  label: string;
  value: string;
  onChange: (text: string) => void;
  /** Hide the visible label (it is still read by VoiceOver), e.g. for a search field. */
  hideLabel?: boolean;
  multiline?: boolean;
  error?: string | null;
  testID?: string;
}

export function TextField({
  label,
  value,
  onChange,
  hideLabel,
  multiline,
  error,
  testID,
  ...rest
}: TextFieldProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const id = useId();
  return (
    <View style={{ gap: spacing.xs }}>
      {hideLabel ? null : (
        <AppText variant="label" nativeID={id}>
          {label}
        </AppText>
      )}
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        accessibilityHint={error ?? undefined}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        placeholderTextColor={colors.textMuted}
        style={[
          typography.body,
          {
            minHeight: multiline ? CONTROL_HEIGHT * 2 : CONTROL_HEIGHT,
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: error ? colors.danger : colors.borderStrong,
            borderWidth: error ? 2 : 1,
            borderRadius: radii.md,
            paddingHorizontal: spacing.md,
            paddingVertical: multiline ? spacing.sm : 0,
            textAlignVertical: multiline ? 'top' : 'center',
          },
        ]}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {`⚠︎ ${error}`}
        </AppText>
      ) : null}
    </View>
  );
}
