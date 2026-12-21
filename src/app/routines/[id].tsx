import { useLocalSearchParams } from 'expo-router';
import { RoutineEditorScreen } from '@/features/training/RoutineEditorScreen';

export default function RoutineRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RoutineEditorScreen routineId={id} />;
}
