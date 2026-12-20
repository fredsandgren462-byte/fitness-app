import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, SectionList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRepos, type Exercise } from '@/db/react';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTROL_HEIGHT } from '@/theme/tokens';
import { AppText } from '@/ui/AppText';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { TextField } from '@/ui/TextField';
import { useExerciseName, useExercises, useRecentExerciseIds } from './hooks';

export type PickTarget = { to: 'workout' | 'routine'; id: string };

const RECENT_LIMIT = 8;

interface Named {
  exercise: Exercise;
  name: string;
}
interface PickSection {
  key: string;
  title: string | null;
  data: Named[];
}

/** Query string for the custom-exercise form, so a new exercise is added where it was asked for. */
export function targetQuery(target: PickTarget | null, name?: string): string {
  const params = new URLSearchParams();
  if (target) {
    params.set('to', target.to);
    params.set('id', target.id);
  }
  if (name) params.set('name', name);
  const q = params.toString();
  return q ? `?${q}` : '';
}

function ExerciseRow({
  exercise,
  name,
  onPress,
}: {
  exercise: Exercise;
  name: string;
  onPress: () => void;
}) {
  const { t } = useTranslation('training');
  const { colors, spacing } = useTheme();
  const primary = exercise.muscles.filter((m) => m.role === 'primary');
  const detail = [
    t(`equipment.${exercise.equipment}`),
    primary.map((m) => t(`muscle.${m.muscle}`)).join(', '),
    exercise.isCustom ? t('picker.custom') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      testID={`pick-${exercise.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${detail}`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: CONTROL_HEIGHT,
        justifyContent: 'center',
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        backgroundColor: pressed ? colors.surfaceRaised : colors.bg,
      })}
    >
      <AppText>{name}</AppText>
      <AppText variant="caption" color="textMuted">
        {detail}
      </AppText>
    </Pressable>
  );
}

/**
 * Search the library and your own exercises. With a target, picking one adds it to that workout
 * or routine; without, it opens the exercise (browse mode).
 */
export function ExercisePickerScreen({ target }: { target: PickTarget | null }) {
  const { t } = useTranslation('training');
  const { colors, spacing } = useTheme();
  const router = useRouter();
  const repos = useRepos();
  const exercises = useExercises();
  const recentIds = useRecentExerciseIds();
  const nameOf = useExerciseName();
  const [query, setQuery] = useState('');

  const named = useMemo(
    () =>
      exercises
        .map((e) => ({ exercise: e, name: nameOf(e) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [exercises, nameOf],
  );
  const q = query.trim().toLocaleLowerCase();
  const sections = useMemo((): PickSection[] => {
    if (q) {
      const words = q.split(/\s+/);
      const hits = named.filter((n) => {
        const hay = n.name.toLocaleLowerCase();
        return words.every((w) => hay.includes(w));
      });
      return [{ key: 'results', title: null, data: hits }];
    }
    const byId = new Map(named.map((n) => [n.exercise.id, n]));
    const recent = recentIds.flatMap((id) => {
      const n = byId.get(id);
      return n ? [n] : [];
    });
    return [
      ...(recent.length > 0
        ? [{ key: 'recent', title: t('picker.recent'), data: recent.slice(0, RECENT_LIMIT) }]
        : []),
      { key: 'all', title: t('picker.all'), data: named },
    ];
  }, [q, named, recentIds, t]);

  const pick = (exercise: Exercise) => {
    if (!target) {
      router.push(`/exercises/${exercise.id}`);
      return;
    }
    if (target.to === 'workout') repos.workouts.addExercise(target.id, exercise.id);
    else repos.routines.addExercise(target.id, exercise.id);
    router.back();
  };
  const create = () => router.push(`/exercises/new${targetQuery(target, query.trim())}`);
  const noResults = q !== '' && sections[0]?.data.length === 0;

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm }}>
        <TextField
          testID="picker-search"
          label={t('picker.search')}
          hideLabel
          placeholder={t('picker.search')}
          value={query}
          onChange={setQuery}
          autoCapitalize="none"
          returnKeyType="search"
        />
      </View>
      <SectionList
        testID="picker-list"
        sections={sections}
        keyExtractor={(n, i) => `${n.exercise.id}-${i}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={20}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) =>
          section.title ? (
            <AppText
              variant="label"
              color="textMuted"
              accessibilityRole="header"
              style={{
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
                paddingBottom: spacing.xs,
              }}
            >
              {section.title}
            </AppText>
          ) : null
        }
        renderItem={({ item }) => (
          <ExerciseRow
            exercise={item.exercise}
            name={item.name}
            onPress={() => pick(item.exercise)}
          />
        )}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
            {noResults ? (
              <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                <Icon name="search-outline" color="textMuted" />
                <AppText color="textMuted" style={{ flex: 1 }}>
                  {t('picker.noResults', { query: query.trim() })}
                </AppText>
              </View>
            ) : null}
            <Button
              testID="picker-create"
              variant={noResults ? 'primary' : 'ghost'}
              icon="add"
              label={q ? t('picker.createNamed', { name: query.trim() }) : t('picker.create')}
              onPress={create}
            />
          </View>
        }
        contentContainerStyle={{ paddingBottom: spacing.xxxl }}
      />
    </SafeAreaView>
  );
}
