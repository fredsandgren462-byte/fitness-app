import { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { linePath, linearScale, nearestIndex, niceTicks } from '@/domain/charts/scales';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';

export interface ChartPoint {
  /** Position along the x axis (e.g. epoch ms or a day number); ascending. */
  x: number;
  y: number;
  /** Spoken/visible x label ("12 Dec"). */
  xLabel: string;
  /** Formatted value ("102.5 kg"). */
  yLabel: string;
}

const PLOT_HEIGHT = 160;
const GUTTER = 48;
const PAD = 8;
const MAX_DOTS = 40;
/** Chart text stays legible but cannot outgrow its gutter; the data table scales freely. */
const LABEL_SCALE = 1.3;

/**
 * A single-series line chart. VoiceOver reads `summary` (one accessible element); the full values
 * are in a data table behind "Show data". Tap the plot to read the nearest point.
 */
export function LineChart({
  points,
  summary,
  formatTick,
  labels,
  testID,
}: {
  points: readonly ChartPoint[];
  summary: string;
  formatTick: (v: number) => string;
  labels: { showData: string; hideData: string; x: string; y: string };
  testID?: string;
}) {
  const { colors, spacing } = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  const ys = points.map((p) => p.y);
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys), 4);
  const lo = ticks[0] ?? 0;
  const hi = ticks[ticks.length - 1] ?? 1;
  const plotW = Math.max(0, width - GUTTER - PAD);
  const first = points[0];
  const last = points[points.length - 1];
  const sx = linearScale([first?.x ?? 0, last?.x ?? 1], [PAD, PAD + plotW]);
  const sy = linearScale([lo, hi], [PLOT_HEIGHT - PAD, PAD]);
  const xy = points.map((p) => ({ x: sx(p.x), y: sy(p.y) }));
  const shown = selected !== null ? points[selected] : last;
  const shownXY = selected !== null ? xy[selected] : xy[xy.length - 1];

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const inspect = (locationX: number) => {
    const i = nearestIndex(
      xy.map((p) => p.x),
      locationX,
    );
    setSelected(i >= 0 ? i : null);
  };

  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      <View accessible accessibilityRole="image" accessibilityLabel={summary}>
        {shown ? (
          <AppText variant="label" maxFontSizeMultiplier={LABEL_SCALE}>
            {`${shown.yLabel} · ${shown.xLabel}`}
          </AppText>
        ) : null}
        <View onLayout={onLayout} style={{ height: PLOT_HEIGHT, flexDirection: 'row' }}>
          <View style={{ width: plotW + PAD * 2, height: PLOT_HEIGHT }}>
            {width > 0 ? (
              <Pressable
                testID={testID ? `${testID}-plot` : undefined}
                onPress={(e) => inspect(e.nativeEvent.locationX)}
                style={{ flex: 1 }}
              >
                <Svg width={plotW + PAD * 2} height={PLOT_HEIGHT}>
                  {ticks.map((v) => (
                    <Line
                      key={v}
                      x1={PAD}
                      x2={PAD + plotW}
                      y1={sy(v)}
                      y2={sy(v)}
                      stroke={colors.chartGrid}
                      strokeWidth={1}
                    />
                  ))}
                  {selected !== null && shownXY ? (
                    <Line
                      x1={shownXY.x}
                      x2={shownXY.x}
                      y1={PAD}
                      y2={PLOT_HEIGHT - PAD}
                      stroke={colors.textMuted}
                      strokeWidth={1}
                    />
                  ) : null}
                  <Path
                    d={linePath(xy)}
                    stroke={colors.chart}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    fill="none"
                  />
                  {(xy.length <= MAX_DOTS ? xy : xy.slice(-1)).map((p, i) => (
                    <Circle
                      key={i}
                      cx={p.x}
                      cy={p.y}
                      r={4}
                      fill={colors.chart}
                      stroke={colors.surface}
                      strokeWidth={2}
                    />
                  ))}
                  {shownXY ? (
                    <Circle
                      cx={shownXY.x}
                      cy={shownXY.y}
                      r={6}
                      fill={colors.chart}
                      stroke={colors.surface}
                      strokeWidth={2}
                    />
                  ) : null}
                </Svg>
              </Pressable>
            ) : null}
          </View>
          <View style={{ width: GUTTER, height: PLOT_HEIGHT }}>
            {ticks.map((v) => (
              <AppText
                key={v}
                variant="caption"
                color="textMuted"
                maxFontSizeMultiplier={LABEL_SCALE}
                numberOfLines={1}
                style={{ position: 'absolute', top: sy(v) - 9, left: spacing.xs }}
              >
                {formatTick(v)}
              </AppText>
            ))}
          </View>
        </View>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            paddingHorizontal: PAD,
            marginRight: GUTTER,
          }}
        >
          <AppText variant="caption" color="textMuted" maxFontSizeMultiplier={LABEL_SCALE}>
            {first?.xLabel ?? ''}
          </AppText>
          {points.length > 1 ? (
            <AppText variant="caption" color="textMuted" maxFontSizeMultiplier={LABEL_SCALE}>
              {last?.xLabel ?? ''}
            </AppText>
          ) : null}
        </View>
      </View>

      <Button
        testID={testID ? `${testID}-table-toggle` : undefined}
        variant="ghost"
        icon={table ? 'chevron-up' : 'list-outline'}
        label={table ? labels.hideData : labels.showData}
        onPress={() => setTable((v) => !v)}
      />
      {table ? (
        <View testID={testID ? `${testID}-table` : undefined}>
          <View style={{ flexDirection: 'row', paddingVertical: spacing.xs }}>
            <AppText variant="label" color="textMuted" style={{ flex: 1 }}>
              {labels.x}
            </AppText>
            <AppText variant="label" color="textMuted">
              {labels.y}
            </AppText>
          </View>
          {[...points].reverse().map((p, i) => (
            <View
              key={`${p.x}-${i}`}
              accessible
              accessibilityLabel={`${p.xLabel}: ${p.yLabel}`}
              style={{
                flexDirection: 'row',
                paddingVertical: spacing.xs,
                borderTopWidth: 1,
                borderTopColor: colors.chartGrid,
              }}
            >
              <AppText style={{ flex: 1 }}>{p.xLabel}</AppText>
              <AppText>{p.yLabel}</AppText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
