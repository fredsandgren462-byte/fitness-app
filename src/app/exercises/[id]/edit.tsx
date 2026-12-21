import { useLocalSearchParams } from 'expo-router';
import { ExerciseFormScreen } from '@/features/training/ExerciseFormScreen';

export default function ExerciseEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ExerciseFormScreen exerciseId={id} />;
}
