import { useLocalSearchParams } from 'expo-router';
import { ExercisePickerScreen } from '@/features/training/ExercisePickerScreen';
import { parsePickTarget } from '@/features/training/routeParams';

export default function PickExerciseRoute() {
  const params = useLocalSearchParams<{ to?: string; id?: string }>();
  return <ExercisePickerScreen target={parsePickTarget(params)} />;
}
