import AsyncStorage from '@react-native-async-storage/async-storage';

// Stable IDs let new stories be added without replaying older stories.
const storyKey = (id: string) => `directory.whats-new.story.${id}`;
const legacyReleases: Record<string, readonly string[]> = {
  'directory.whats-new.laboratories-and-service-photos-v1': [
    'laboratories',
    'service-photos',
  ],
  'directory.whats-new.laboratories-and-admin-notes-v1': [
    'laboratories',
    'admin-notes',
  ],
  'directory.whats-new.laboratories-admin-notes-and-service-status-v2': [
    'laboratories',
    'admin-notes',
    'service-status',
  ],
};

export async function unseenStoryIds(
  ids: readonly string[],
): Promise<string[]> {
  const stored = await AsyncStorage.multiGet([
    ...Object.keys(legacyReleases),
    ...ids.map(storyKey),
  ]);
  const seen = new Set<string>();
  for (const [key, value] of stored) {
    if (value === 'seen') {
      for (const id of legacyReleases[key] ?? []) seen.add(id);
    }
  }
  const values = new Map(stored);
  return ids.filter(
    (id) => !seen.has(id) && values.get(storyKey(id)) !== 'seen',
  );
}

export function markStorySeen(id: string): Promise<void> {
  return AsyncStorage.setItem(storyKey(id), 'seen');
}
