import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { parseLocaleNumber } from '@/domain/units/parseNumber';
import { roundTo } from '@/domain/units/convert';
import { useFormat } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT, MIN_TAP_TARGET } from '@/theme/tokens';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

export interface ValueStepperProps {
  label: string;
  /** Short unit shown next to the value ("kg"); spoken as part of the field label. */
  unit?: string;
  value: number | null;
  onChange: (v: number | null) => void;
  step: number;
  min: number;
  max: number;
  /** Allow decimals when typing (weights); whole numbers otherwise (reps). */
  decimals?: boolean;
  /** Value used by +/− when empty (e.g. 20 kg for an empty bar). */
  emptyBase?: number;
  /** Shown greyed while empty (e.g. the default that applies). */
  placeholder?: string;
  testID?: string;
}

/**
 * − [value] +   Small changes are one tap on −/+; big jumps are typed. Three separate VoiceOver
 * elements: "Decrease weight", "Weight, kg" (editable), "Increase weight".
 */
export function ValueStepper({
  label,
  unit,
  value,
  onChange,
  step,
  min,
  max,
  decimals = false,
  emptyBase,
  placeholder,
  testID,
}: ValueStepperProps) {
  const { t } = useTranslation();
  const { colors, radii, spacing, typography } = useTheme();
  const format = useFormat();
  const show = (v: number | null) =>
    v === null ? '' : decimals ? format.decimal(v, 2) : String(v);
  const [text, setText] = useState(show(value));
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    // Follow outside changes (−/+, a new pre-fill) unless they match what is being typed.
    setPrev(value);
    if (parseLocaleNumber(text, format.decimalSeparator) !== value) setText(show(value));
  }
  const bump = (dir: -1 | 1) => {
    // From empty, the first press sets a starting value; afterwards ± one step.
    if (value === null) return onChange(emptyBase ?? min);
    onChange(Math.min(max, Math.max(min, roundTo(value + dir * step, decimals ? 0.01 : 1))));
  };
  const a11yLabel = unit ? `${label}, ${unit}` : label;
  return (
    <View style={{ gap: spacing.xxs, flex: 1 }}>
      <AppText
        variant="caption"
        color="textMuted"
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {unit ? `${label} (${unit})` : label}
      </AppText>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: CONTROL_HEIGHT,
          gap: spacing.xxs,
        }}
      >
        <IconButton
          testID={testID ? `${testID}-dec` : undefined}
          icon="remove"
          label={t('a11y.decrease', { name: label })}
          onPress={() => bump(-1)}
          disabled={value !== null && value <= min}
        />
        <TextInput
          testID={testID}
          accessibilityLabel={a11yLabel}
          value={text}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
          inputMode={decimals ? 'decimal' : 'numeric'}
          returnKeyType="done"
          selectTextOnFocus
          onChangeText={(s) => {
            setText(s);
            const n = s.trim() === '' ? null : parseLocaleNumber(s, format.decimalSeparator);
            if (n === null) {
              if (s.trim() === '') onChange(null);
              return;
            }
            onChange(Math.min(max, Math.max(min, decimals ? n : Math.round(n))));
          }}
          style={[
            typography.number,
            {
              flex: 1,
              minWidth: MIN_TAP_TARGET,
              minHeight: MIN_TAP_TARGET,
              fontSize: 22,
              lineHeight: 28,
              textAlign: 'center',
              color: colors.text,
              backgroundColor: colors.surface,
              borderRadius: radii.sm,
              borderWidth: 1,
              borderColor: colors.border,
            },
          ]}
        />
        <IconButton
          testID={testID ? `${testID}-inc` : undefined}
          icon="add"
          label={t('a11y.increase', { name: label })}
          onPress={() => bump(1)}
          disabled={value !== null && value >= max}
        />
      </View>
    </View>
  );
}
