import { Pressable, Switch, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export function ListRow({
  label,
  value,
  icon,
  onPress,
  testID,
}: {
  label: string;
  value?: string;
  icon?: IconName;
  onPress: () => void;
  testID?: string;
}) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: CONTROL_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
      })}
    >
      {icon ? <Icon name={icon} color="textMuted" /> : null}
      <AppText style={{ flex: 1 }}>{label}</AppText>
      {value ? <AppText color="textMuted">{value}</AppText> : null}
      <Icon name="chevron-forward" color="textMuted" size={18} />
    </Pressable>
  );
}

/**
 * A setting that is on or off. The whole row is one switch for VoiceOver and for touch (like iOS
 * Settings), so the tap target is the full row, not just the small native switch.
 */
export function SwitchRow({
  label,
  description,
  value,
  onChange,
  testID,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
}) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={({ pressed }) => ({
        minHeight: CONTROL_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
      })}
    >
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText>{label}</AppText>
        {description ? (
          <AppText variant="caption" color="textMuted">
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.borderStrong }}
      />
    </Pressable>
  );
}

/** Rounded group of rows with an optional heading. */
export function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  const { colors, radii, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {title ? (
        <AppText variant="label" color="textMuted" accessibilityRole="header">
          {title}
        </AppText>
      ) : null}
      <View
        style={{
          borderRadius: radii.lg,
          overflow: 'hidden',
          gap: 1,
          backgroundColor: colors.border,
        }}
      >
        {children}
      </View>
    </View>
  );
}
