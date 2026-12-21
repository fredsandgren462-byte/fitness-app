import { useLocalSearchParams } from 'expo-router';
import { ExerciseProgressScreen } from '@/features/progress/ExerciseProgressScreen';

export default function ExerciseProgressRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExerciseProgressScreen exerciseId={id} />;
}
