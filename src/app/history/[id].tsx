import { useLocalSearchParams } from 'expo-router';
import { SessionScreen } from '@/features/training/HistoryScreen';

export default function SessionRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SessionScreen workoutId={id} />;
}
