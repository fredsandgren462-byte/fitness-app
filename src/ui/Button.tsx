import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  /** Spoken label when it should say more than the visible one ("Log set 3: 80 kg × 8"). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: ButtonProps) {
  const { colors, radii, spacing } = useTheme();
  const isPrimary = variant === 'primary';
  const bg = isPrimary
    ? colors.primary
    : variant === 'secondary'
      ? colors.surfaceRaised
      : 'transparent';
  const fg = isPrimary
    ? 'onPrimary'
    : variant === 'danger'
      ? 'danger'
      : variant === 'ghost'
        ? 'primaryText'
        : 'text';
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: CONTROL_HEIGHT,
          backgroundColor: bg,
          borderRadius: radii.md,
          paddingHorizontal: spacing.lg,
          opacity: inactive ? 0.5 : pressed ? 0.8 : 1,
          borderWidth: variant === 'secondary' ? StyleSheet.hairlineWidth : 0,
          borderColor: colors.borderStrong,
        },
      ]}
    >
      <View style={[styles.row, { gap: spacing.sm }]}>
        {loading ? (
          <ActivityIndicator color={colors[fg]} />
        ) : icon ? (
          <Icon name={icon} color={fg} />
        ) : null}
        <AppText variant="bodyStrong" color={fg}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
