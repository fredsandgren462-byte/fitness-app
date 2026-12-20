import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TAP_TARGET } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon } from './Icon';

export interface Chip<T extends string | number> {
  value: T;
  label: string;
  /** Spoken label when the visible one is short (e.g. "W" → "Warm-up"). */
  a11yLabel?: string;
}

/**
 * Compact single choice (set type, effort). Selection is shown by fill AND a bold border, not
 * colour alone. Pressing the selected chip clears it when `allowNone` is set.
 */
export function Chips<T extends string | number>({
  label,
  options,
  value,
  onChange,
  allowNone,
  testID,
}: {
  label: string;
  options: readonly Chip<T>[];
  value: T | null;
  onChange: (v: T | null) => void;
  allowNone?: boolean;
  testID?: string;
}) {
  const { colors, radii, spacing } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            testID={testID ? `${testID}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={`${label}: ${o.a11yLabel ?? o.label}`}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(selected && allowNone ? null : o.value)}
            style={({ pressed }) => ({
              minHeight: MIN_TAP_TARGET,
              minWidth: MIN_TAP_TARGET,
              paddingHorizontal: spacing.md,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radii.pill,
              borderWidth: selected ? 2 : 1,
              borderColor: selected ? colors.primaryText : colors.border,
              backgroundColor: selected
                ? colors.surfaceRaised
                : pressed
                  ? colors.surfaceRaised
                  : colors.surface,
            })}
          >
            <AppText
              variant={selected ? 'bodyStrong' : 'body'}
              color={selected ? 'text' : 'textMuted'}
            >
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Several choices at once (muscles, plates). Same look as Chips, with checkbox semantics. */
export function MultiChips<T extends string | number>({
  label,
  options,
  values,
  onChange,
  testID,
}: {
  label: string;
  options: readonly Chip<T>[];
  values: readonly T[];
  onChange: (v: T[]) => void;
  testID?: string;
}) {
  const { colors, radii, spacing } = useTheme();
  return (
    <View
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}
    >
      {options.map((o) => {
        const selected = values.includes(o.value);
        return (
          <Pressable
            key={String(o.value)}
            testID={testID ? `${testID}-${o.value}` : undefined}
            accessibilityRole="checkbox"
            accessibilityLabel={`${label}: ${o.a11yLabel ?? o.label}`}
            accessibilityState={{ checked: selected }}
            onPress={() =>
              onChange(selected ? values.filter((v) => v !== o.value) : [...values, o.value])
            }
            style={({ pressed }) => ({
              minHeight: MIN_TAP_TARGET,
              minWidth: MIN_TAP_TARGET,
              paddingHorizontal: spacing.md,
              flexDirection: 'row',
              gap: spacing.xs,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radii.pill,
              borderWidth: selected ? 2 : 1,
              borderColor: selected ? colors.primaryText : colors.border,
              backgroundColor: selected || pressed ? colors.surfaceRaised : colors.surface,
            })}
          >
            {selected ? <Icon name="checkmark" size={16} color="primaryText" /> : null}
            <AppText
              variant={selected ? 'bodyStrong' : 'body'}
              color={selected ? 'text' : 'textMuted'}
            >
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
