import { Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TAP_TARGET, type ColorTokens } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';

/** Icon-only button: always has a spoken label and a 44 pt target. */
export function IconButton({
  icon,
  label,
  onPress,
  color = 'text',
  disabled,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: keyof ColorTokens;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors, radii } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        minWidth: MIN_TAP_TARGET,
        minHeight: MIN_TAP_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radii.pill,
        backgroundColor: pressed ? colors.surfaceRaised : 'transparent',
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <Icon name={icon} color={color} />
    </Pressable>
  );
}
