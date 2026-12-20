import { useLocalSearchParams } from 'expo-router';
import { ExerciseFormScreen } from '@/features/training/ExerciseFormScreen';
import { parsePickTarget } from '@/features/training/routeParams';

export default function NewExerciseRoute() {
  const params = useLocalSearchParams<{ to?: string; id?: string; name?: string }>();
  return <ExerciseFormScreen target={parsePickTarget(params)} initialName={params.name ?? ''} />;
}
