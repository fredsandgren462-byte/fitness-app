import { Text, type TextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorTokens, TypographyVariant } from '@/theme/tokens';

type TextColor =
  'text' | 'textMuted' | 'primaryText' | 'danger' | 'warning' | 'success' | 'onPrimary';

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: TextColor;
  align?: 'auto' | 'left' | 'center' | 'right';
}

/** All text goes through here so Dynamic Type, colours and headings stay consistent. */
export function AppText({
  variant = 'body',
  color = 'text',
  align,
  style,
  accessibilityRole,
  ...rest
}: AppTextProps) {
  const { colors, typography } = useTheme();
  const isHeading = variant === 'title' || variant === 'headline';
  return (
    <Text
      accessibilityRole={accessibilityRole ?? (isHeading ? 'header' : undefined)}
      style={[
        typography[variant],
        { color: colors[color as keyof ColorTokens] },
        align ? { textAlign: align } : null,
        style,
      ]}
      {...rest}
    />
  );
}
