import { useId, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { parseLocaleNumber } from '@/domain/units/parseNumber';
import { useFormat } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT } from '@/theme/tokens';
import { AppText } from './AppText';

export interface NumberFieldProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  unit?: string;
  /** false → whole numbers only (number pad without a decimal key). */
  decimals?: boolean;
  error?: string | null;
  help?: string;
  placeholder?: string;
  testID?: string;
}

/**
 * Locale-aware number input: "82,5" in Swedish, "82.5" in English (both accepted everywhere).
 * Keeps the raw text while typing so partial input like "82," is not lost.
 */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  decimals = true,
  error,
  help,
  placeholder,
  testID,
}: NumberFieldProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const format = useFormat();
  const [text, setText] = useState(value === null ? '' : format.decimal(value, 2));
  const id = useId();

  // Follow external changes (e.g. a goal change resetting the rate) unless they match what is
  // being typed. Adjusting state during render is React's recommended pattern for this.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    const parsed = parseLocaleNumber(text, format.decimalSeparator);
    if (value === null ? text !== '' && parsed !== null : parsed !== value) {
      setText(value === null ? '' : format.decimal(value, 2));
    }
  }

  const a11yLabel = unit ? `${label}, ${unit}` : label;
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="label" nativeID={id}>
        {label}
      </AppText>
      <View
        style={[
          styles.box,
          {
            minHeight: CONTROL_HEIGHT,
            borderRadius: radii.md,
            borderColor: error ? colors.danger : colors.borderStrong,
            borderWidth: error ? 2 : 1,
            backgroundColor: colors.surface,
            paddingHorizontal: spacing.md,
          },
        ]}
      >
        <TextInput
          testID={testID}
          accessibilityLabel={a11yLabel}
          accessibilityLabelledBy={id}
          accessibilityHint={error ?? help}
          value={text}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
          inputMode={decimals ? 'decimal' : 'numeric'}
          returnKeyType="done"
          onChangeText={(t) => {
            setText(t);
            onChange(t.trim() === '' ? null : parseLocaleNumber(t, format.decimalSeparator));
          }}
          style={[styles.input, typography.body, { color: colors.text }]}
        />
        {unit ? (
          <AppText color="textMuted" accessibilityElementsHidden importantForAccessibility="no">
            {unit}
          </AppText>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {`⚠︎ ${error}`}
        </AppText>
      ) : help ? (
        <AppText variant="caption" color="textMuted">
          {help}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, paddingVertical: 12 },
});
