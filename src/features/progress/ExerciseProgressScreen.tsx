import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { Exercise, ExerciseProgress, ExerciseSessionStat } from '@/db/react';
import { formatClock } from '@/domain/training/rest';
import { dayKeyToUtcMs } from '@/domain/time/dayKey';
import { useFormat } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Chips } from '@/ui/Chips';
import { EmptyState } from '@/ui/EmptyState';
import { Icon } from '@/ui/Icon';
import { LineChart, type ChartPoint } from '@/ui/LineChart';
import { Screen } from '@/ui/Screen';
import { useSetText } from '../training/format';
import { useExercise, useExerciseName } from '../training/hooks';
import { AdviceBlock } from './AdviceBlock';
import { useExerciseProgress } from './hooks';
import { useProgressText } from './text';

type Metric = 'e1rm' | 'load' | 'volume' | 'duration' | 'distance';
const RECENT = 8;

function metricsFor(ex: Exercise): Metric[] {
  if (ex.loadType === 'time') return ['duration'];
  if (ex.loadType === 'distance_time') return ['distance'];
  return ['e1rm', 'load', 'volume'];
}

function valueOf(s: ExerciseSessionStat, m: Metric): number | null {
  switch (m) {
    case 'e1rm':
      return s.bestE1rmKg;
    case 'load':
      return s.topLoadKg;
    case 'volume':
      return s.volumeKg;
    case 'duration':
      return s.bestDurationS;
    case 'distance':
      return s.totalDistanceM;
  }
}

/** One exercise over time: chart (with a data table), bests, records, stall check, sessions. */
export function ExerciseProgressScreen({ exerciseId }: { exerciseId: string }) {
  const { t } = useTranslation(['progress', 'training', 'common']);
  const router = useRouter();
  const exercise = useExercise(exerciseId);
  const progress = useExerciseProgress(exerciseId);
  const nameOf = useExerciseName();

  if (!exercise || !progress) {
    return (
      <Screen edges={['left', 'right']}>
        <EmptyState
          icon="barbell-outline"
          title={t('training:exercise.deletedCustom')}
          action={{ label: t('common:actions.back'), onPress: () => router.back() }}
        />
      </Screen>
    );
  }
  const name = nameOf(exercise);
  return (
    <Screen edges={['left', 'right']}>
      <Stack.Screen options={{ title: name }} />
      <View>
        <AppText variant="headline">{name}</AppText>
        {exercise.isCustom && !exercise.deleted ? (
          <Button
            testID="exercise-edit"
            variant="ghost"
            icon="create-outline"
            label={t('exercise.edit')}
            onPress={() => router.push(`/exercises/${exercise.id}/edit`)}
          />
        ) : null}
      </View>
      {progress.sessions.length === 0 ? (
        <EmptyState
          icon="stats-chart-outline"
          title={t('exercise.emptyTitle')}
          body={t('exercise.emptyBody')}
        />
      ) : (
        <ProgressBody exercise={exercise} progress={progress} />
      )}
      <About exercise={exercise} />
    </Screen>
  );
}

function ProgressBody({ exercise, progress }: { exercise: Exercise; progress: ExerciseProgress }) {
  const { t } = useTranslation(['progress', 'training']);
  const { spacing } = useTheme();
  const format = useFormat();
  const text = useProgressText();
  const setText = useSetText();
  // Only metrics with data: e.g. no e1RM for sets above 10 reps (lateral raises at 12–20).
  const available = metricsFor(exercise).filter((m) =>
    progress.sessions.some((s) => valueOf(s, m) !== null),
  );
  const metrics = available.length > 0 ? available : metricsFor(exercise);
  const [picked, setMetric] = useState<Metric>(metrics[0] as Metric);
  // A custom exercise can change how it is logged: fall back to a metric it has.
  const metric = metrics.includes(picked) ? picked : (metrics[0] as Metric);

  const metricName: Record<Metric, string> = {
    e1rm: t('exercise.metricE1rm'),
    load: t('exercise.metricLoad'),
    volume: t('exercise.metricVolume'),
    duration: t('exercise.metricDuration'),
    distance: t('exercise.metricDistance'),
  };
  const formatValue = (m: Metric, v: number) =>
    m === 'duration'
      ? formatClock(v)
      : m === 'distance'
        ? `${format.decimal(v / 1000, 2)} ${t('training:units.km')}`
        : m === 'load' && exercise.loadType !== 'external'
          ? setText.load(exercise.loadType, v)
          : t('exercise.kg', { value: m === 'volume' ? format.number(v) : text.kg(v) });
  const formatTick = (v: number) =>
    metric === 'duration'
      ? formatClock(v)
      : metric === 'distance'
        ? format.decimal(v / 1000, 1)
        : format.decimal(v, 1);

  const points: ChartPoint[] = progress.sessions.flatMap((s) => {
    const v = valueOf(s, metric);
    return v === null
      ? []
      : [
          {
            x: dayKeyToUtcMs(s.dayKey),
            y: v,
            xLabel: format.day(s.dayKey, 'short'),
            yLabel: formatValue(metric, v),
          },
        ];
  });
  const first = points[0];
  const last = points[points.length - 1];
  const best = points.reduce<ChartPoint | null>((b, p) => (!b || p.y > b.y ? p : b), null);
  const summary =
    points.length === 1 && first
      ? t('exercise.chartOne', {
          metric: metricName[metric],
          value: first.yLabel,
          date: first.xLabel,
        })
      : first && last && best
        ? t('exercise.chartSummary', {
            metric: metricName[metric],
            count: points.length,
            first: first.yLabel,
            firstDate: first.xLabel,
            last: last.yLabel,
            lastDate: last.xLabel,
            best: best.yLabel,
          })
        : '';

  const b = progress.bests;
  const recent = [...progress.sessions].reverse().slice(0, RECENT);

  return (
    <>
      <Card style={{ gap: spacing.md }}>
        <AppText variant="title">{t('exercise.progress')}</AppText>
        {metrics.length > 1 ? (
          <Chips
            testID="metric"
            label={t('exercise.metric')}
            options={metrics.map((m) => ({ value: m, label: metricName[m] }))}
            value={metric}
            onChange={(v) => v && setMetric(v)}
          />
        ) : null}
        {points.length > 0 ? (
          <LineChart
            testID="chart"
            points={points}
            summary={summary}
            formatTick={formatTick}
            labels={{
              showData: t('exercise.showData'),
              hideData: t('exercise.hideData'),
              x: t('exercise.date'),
              y: metricName[metric],
            }}
          />
        ) : null}
      </Card>

      {progress.stall ? (
        <AdviceBlock
          testID="exercise-advice"
          advice={{ progression: null, stall: progress.stall }}
          loadType={exercise.loadType}
        />
      ) : null}

      <Card testID="bests">
        <AppText variant="title">{t('exercise.bests')}</AppText>
        {b.e1rm ? (
          <>
            <AppText>
              {b.e1rm.brzyckiKg !== null
                ? t('exercise.bestE1rm', {
                    epley: text.kg(b.e1rm.kg),
                    brzycki: text.kg(b.e1rm.brzyckiKg),
                  })
                : t('exercise.bestE1rmEpley', { epley: text.kg(b.e1rm.kg) })}
            </AppText>
            <AppText variant="caption" color="textMuted">
              {t('exercise.e1rmNote')}
            </AppText>
          </>
        ) : null}
        {b.load ? (
          <AppText>
            {t('exercise.bestLoad', {
              set: setText.values(exercise.loadType, {
                loadKg: b.load.kg,
                reps: b.load.reps,
                durationS: null,
                distanceM: null,
              }),
            })}
          </AppText>
        ) : null}
        {b.volume ? (
          <AppText>{t('exercise.bestVolume', { kg: format.number(b.volume.kg) })}</AppText>
        ) : null}
        {b.durationS ? (
          <AppText>{t('exercise.bestDuration', { time: formatClock(b.durationS.s) })}</AppText>
        ) : null}
        {b.distanceM ? (
          <AppText>
            {t('exercise.bestDistance', { km: format.decimal(b.distanceM.m / 1000, 2) })}
          </AppText>
        ) : null}
      </Card>

      <Card testID="records">
        <AppText variant="title">{t('exercise.records')}</AppText>
        {progress.records.length === 0 ? (
          <AppText color="textMuted">{t('exercise.recordsEmpty')}</AppText>
        ) : (
          progress.records.map((r) => {
            const dayKey = progress.sessions.find((s) => s.workoutId === r.workoutId)?.dayKey;
            const day = dayKey ? format.day(dayKey, 'short') : '';
            const what = text.record(r, exercise.loadType);
            return (
              <View
                key={r.id}
                accessible
                accessibilityLabel={`${day}: ${what}`}
                style={{ flexDirection: 'row', gap: spacing.sm }}
              >
                <Icon name="trophy-outline" color="warning" size={16} />
                <AppText style={{ flex: 1 }}>
                  <AppText variant="label">{`${day}  `}</AppText>
                  {what}
                </AppText>
              </View>
            );
          })
        )}
        <AppText variant="caption" color="textMuted">
          {t('pr.rule')}
        </AppText>
      </Card>

      <Card testID="sessions">
        <AppText variant="title">{t('exercise.sessions')}</AppText>
        {recent.map((s) => {
          const parts = [
            s.topLoadKg !== null && s.topReps !== null
              ? setText.values(exercise.loadType, {
                  loadKg: s.topLoadKg,
                  reps: s.topReps,
                  durationS: null,
                  distanceM: null,
                })
              : null,
            s.bestDurationS !== null ? formatClock(s.bestDurationS) : null,
            s.totalDistanceM !== null
              ? `${format.decimal(s.totalDistanceM / 1000, 2)} ${t('training:units.km')}`
              : null,
            s.bestE1rmKg !== null ? t('exercise.e1rmShort', { kg: text.kg(s.bestE1rmKg) }) : null,
            t('exercise.hardSets', { count: s.hardSets }),
          ].filter(Boolean);
          const day = format.day(s.dayKey, 'short');
          return (
            <View
              key={s.workoutId}
              accessible
              accessibilityLabel={t('exercise.sessionA11y', {
                date: day,
                summary: parts.join(', '),
              })}
              style={{ flexDirection: 'row', gap: spacing.md }}
            >
              <AppText variant="label" style={{ minWidth: 64 }}>
                {day}
              </AppText>
              <AppText color="textMuted" style={{ flex: 1 }}>
                {parts.join(' · ')}
              </AppText>
            </View>
          );
        })}
      </Card>
    </>
  );
}

function About({ exercise }: { exercise: Exercise }) {
  const { t } = useTranslation(['progress', 'training']);
  const muscles = (role: 'primary' | 'secondary') =>
    exercise.muscles
      .filter((m) => m.role === role)
      .map((m) => t(`training:muscle.${m.muscle}`))
      .join(', ');
  return (
    <Card testID="about">
      <AppText variant="title">{t('exercise.about')}</AppText>
      <AppText>{`${t('training:custom.equipment')}: ${t(`training:equipment.${exercise.equipment}`)}`}</AppText>
      <AppText>{`${t('training:custom.pattern')}: ${t(`training:pattern.${exercise.pattern}`)}`}</AppText>
      <AppText>{`${t('training:custom.loadType')}: ${t(`training:loadType.${exercise.loadType}`)}`}</AppText>
      {muscles('primary') ? (
        <AppText>{`${t('training:custom.primary')}: ${muscles('primary')}`}</AppText>
      ) : null}
      {muscles('secondary') ? (
        <AppText>{`${t('training:custom.secondary')}: ${muscles('secondary')}`}</AppText>
      ) : null}
      {!exercise.isCustom ? (
        <AppText variant="caption" color="textMuted">
          {t('training:custom.builtIn')}
        </AppText>
      ) : null}
    </Card>
  );
}
