import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { useReduceMotion } from './useReduceMotion';

/**
 * A small label with an icon (e.g. a trophy and "Record"). With `celebrate`, it pops in once when
 * it appears, unless Reduce Motion is on (then it just appears). Callers that know the setting
 * early (e.g. the set logger) should only pass `celebrate` when motion is allowed.
 */
export function Badge({
  label,
  icon,
  celebrate = false,
  accessibilityLabel,
  testID,
}: {
  label: string;
  icon: IconName;
  celebrate?: boolean;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const { colors, radii, spacing } = useTheme();
  const reduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(celebrate ? 0.4 : 1));

  useEffect(() => {
    if (!celebrate || reduceMotion) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, {
      toValue: 1,
      friction: 4,
      tension: 160,
      useNativeDriver: true,
    }).start();
  }, [celebrate, reduceMotion, scale]);

  return (
    <Animated.View
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
      style={{ transform: [{ scale }] }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xxs,
          paddingHorizontal: spacing.xs,
          borderRadius: radii.sm,
          borderWidth: 1,
          borderColor: colors.warning,
        }}
      >
        <Icon name={icon} size={14} color="warning" />
        <AppText variant="caption" color="warning">
          {label}
        </AppText>
      </View>
    </Animated.View>
  );
}
