import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes JSON to a temporary file and opens the iOS share sheet (Files, AirDrop, Mail…). */
export async function shareJsonFile(
  fileName: string,
  json: string,
  dialogTitle: string,
): Promise<void> {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(json);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle,
  });
}
