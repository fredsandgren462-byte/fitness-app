import { Pressable, View } from 'react-native';
import { roundTo } from '@/domain/units/convert';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT, MIN_TAP_TARGET } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon } from './Icon';

export interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  help?: string;
  testID?: string;
}

/** − value + control. VoiceOver: swipe up/down to adjust ("adjustable" role). */
export function Stepper({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  help,
  testID,
}: StepperProps) {
  const { colors, radii, spacing } = useTheme();
  const set = (v: number) => onChange(roundTo(Math.min(max, Math.max(min, v)), step));
  const button = (dir: -1 | 1) => {
    const disabled = dir < 0 ? value <= min : value >= max;
    return (
      <Pressable
        testID={testID ? `${testID}-${dir < 0 ? 'dec' : 'inc'}` : undefined}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        disabled={disabled}
        onPress={() => set(value + dir * step)}
        style={({ pressed }) => ({
          width: MIN_TAP_TARGET + 8,
          height: MIN_TAP_TARGET + 8,
          borderRadius: radii.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? colors.border : colors.surfaceRaised,
          opacity: disabled ? 0.4 : 1,
        })}
      >
        <Icon name={dir < 0 ? 'remove' : 'add'} />
      </Pressable>
    );
  };
  return (
    <View style={{ gap: spacing.xs }}>
      <View
        testID={testID}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: format(value) }}
        accessibilityHint={help}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))
        }
        style={{
          minHeight: CONTROL_HEIGHT,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
        }}
      >
        <AppText variant="label" style={{ flex: 1 }}>
          {label}
        </AppText>
        {button(-1)}
        <AppText variant="bodyStrong" style={{ minWidth: 72, textAlign: 'center' }}>
          {format(value)}
        </AppText>
        {button(1)}
      </View>
      {help ? (
        <AppText variant="caption" color="textMuted">
          {help}
        </AppText>
      ) : null}
    </View>
  );
}
