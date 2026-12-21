import { View } from 'react-native';
import { linearScale } from '@/domain/charts/scales';
import { useTheme } from '@/theme/ThemeProvider';
import type { ColorTokens } from '@/theme/tokens';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export interface TargetBarRow {
  key: string;
  label: string;
  value: number;
  valueText: string;
  /** Status in words ("Below 10"), always shown next to its icon: colour is never the only cue. */
  statusText: string;
  statusIcon: IconName;
  statusColor: keyof ColorTokens;
  accessibilityLabel: string;
}

const BAR = 12;

/**
 * Horizontal bars, one per row, on one baseline, over a shaded target band (e.g. 10–20 sets).
 * Each row is one accessible element that says its value and status.
 */
export function TargetBars({
  rows,
  band,
  bandLabel,
  testID,
}: {
  rows: readonly TargetBarRow[];
  band: { min: number; max: number };
  bandLabel: string;
  testID?: string;
}) {
  const { colors, radii, spacing } = useTheme();
  const top = Math.max(band.max * 1.25, ...rows.map((r) => r.value));
  const pct = linearScale([0, top], [0, 100]);
  const bandStyle = {
    position: 'absolute' as const,
    top: 0,
    bottom: 0,
    left: `${pct(band.min)}%` as const,
    width: `${pct(band.max) - pct(band.min)}%` as const,
    backgroundColor: colors.chartBand,
  };

  return (
    <View testID={testID} style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{ width: 16, height: BAR, borderRadius: 2, backgroundColor: colors.chartBand }}
        />
        <AppText variant="caption" color="textMuted">
          {bandLabel}
        </AppText>
      </View>
      {rows.map((r) => (
        <View
          key={r.key}
          testID={testID ? `${testID}-${r.key}` : undefined}
          accessible
          accessibilityLabel={r.accessibilityLabel}
          style={{ gap: spacing.xs }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText style={{ flex: 1 }}>{r.label}</AppText>
            <AppText variant="bodyStrong">{r.valueText}</AppText>
          </View>
          <View style={{ height: BAR + 8, justifyContent: 'center' }}>
            <View style={bandStyle} />
            <View
              style={{
                height: BAR,
                width: `${Math.max(1, pct(r.value))}%`,
                backgroundColor: colors.chart,
                borderTopRightRadius: radii.sm / 2,
                borderBottomRightRadius: radii.sm / 2,
              }}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Icon name={r.statusIcon} size={16} color={r.statusColor} />
            <AppText variant="caption" color="textMuted">
              {r.statusText}
            </AppText>
          </View>
        </View>
      ))}
    </View>
  );
}
