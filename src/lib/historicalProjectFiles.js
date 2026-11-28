const DATABASE_NAME = 'researchhub-archive-files';
const STORE_NAME = 'project-documentation';

function openDatabase() {
  if (!globalThis.indexedDB) throw new Error('This browser does not support local project-document storage.');
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open project-document storage.'));
  });
}

export async function saveHistoricalProjectFile(key, file) {
  const database = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(file, key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error('Could not save project documentation.'));
    });
  } finally {
    database.close();
  }
}

export async function getHistoricalProjectFile(key) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error ?? new Error('Could not retrieve project documentation.'));
    });
  } finally {
    database.close();
  }
}

export async function deleteHistoricalProjectFile(key) {
  const database = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error ?? new Error('Could not remove project documentation.'));
    });
  } finally {
    database.close();
  }
}
