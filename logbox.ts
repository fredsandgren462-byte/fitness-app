import { LogBox } from 'react-native';

// expo-notifications warns on import in Expo Go because REMOTE push is unavailable there. This app
// only schedules LOCAL notifications (the rest timer), which Expo Go supports, so the warning is
// noise. Imported before the app so the filter is in place when the module loads.
LogBox.ignoreLogs(['`expo-notifications` functionality is not fully supported in Expo Go']);
