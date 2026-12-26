const STORAGE_KEY = 'researchhub.frontend-data';
const STORAGE_VERSION = 1;
const DATA_ARRAYS = [
  'users',
  'titles',
  'projects',
  'proposals',
  'documents',
  'progressReports',
  'feedback',
  'evaluations',
  'publishedResults',
  'notifications',
  'messages',
  'meetings',
  'auditLogs',
  'historicalProjects',
  'departmentReports',
  'pinnedChats',
  'hiddenChats',
];

function isStoredData(data) {
  return data
    && DATA_ARRAYS.filter((key) => !['historicalProjects', 'departmentReports', 'pinnedChats', 'hiddenChats'].includes(key)).every((key) => Array.isArray(data[key]))
    && data.settings
    && typeof data.settings === 'object'
    && Array.isArray(data.settings.departments);
}

export function createBrowserStorageAdapter(getStorage = () => window.localStorage) {
  return {
    async load() {
      const storage = getStorage();
      const serialized = storage.getItem(STORAGE_KEY);
      if (!serialized) return null;

      const saved = JSON.parse(serialized);
      if (saved.version !== STORAGE_VERSION) {
        throw new Error(`Saved progress uses unsupported storage version ${saved.version}.`);
      }
      if (!isStoredData(saved.data)) {
        throw new Error('Saved progress is incomplete or invalid.');
      }
      return {
        ...saved.data,
        historicalProjects: saved.data.historicalProjects ?? [],
        departmentReports: saved.data.departmentReports ?? [],
        pinnedChats: saved.data.pinnedChats ?? [],
        // Group chats can no longer be hidden; previously hidden chats reappear.
        hiddenChats: [],
      };
    },

    async save(data) {
      getStorage().setItem(STORAGE_KEY, JSON.stringify({
        version: STORAGE_VERSION,
        data,
      }));
    },
  };
}

export const browserStorageAdapter = createBrowserStorageAdapter();
