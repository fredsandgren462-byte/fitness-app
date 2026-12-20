import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToastStore } from '@/state/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TAP_TARGET } from '@/theme/tokens';
import { AppText } from './AppText';

const VISIBLE_MS = 6000;

/** Renders the current toast above the tab bar and announces it to VoiceOver. */
export function ToastHost() {
  const { current, dismiss } = useToastStore();
  const { colors, radii, spacing } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!current) return;
    AccessibilityInfo.announceForAccessibility(current.message);
    const t = setTimeout(dismiss, VISIBLE_MS);
    return () => clearTimeout(t);
  }, [current, dismiss]);

  if (!current) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: spacing.lg,
        right: spacing.lg,
        bottom: insets.bottom + 72,
      }}
    >
      <View
        accessibilityLiveRegion="polite"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radii.md,
          backgroundColor: colors.surfaceRaised,
          borderWidth: 1,
          borderColor: colors.borderStrong,
        }}
      >
        <AppText style={{ flex: 1 }}>{current.message}</AppText>
        {current.action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={current.action.label}
            onPress={() => {
              current.action?.onPress();
              dismiss();
            }}
            style={{
              minHeight: MIN_TAP_TARGET,
              minWidth: MIN_TAP_TARGET,
              justifyContent: 'center',
              paddingHorizontal: spacing.sm,
            }}
          >
            <AppText variant="bodyStrong" color="primaryText">
              {current.action.label}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
