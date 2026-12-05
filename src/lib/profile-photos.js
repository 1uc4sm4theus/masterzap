const DATABASE_NAME = 'masterwhats-profile-photos';
const DATABASE_VERSION = 1;
const STORE_NAME = 'photos';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_DIMENSION = 512;
const ACCEPTED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const objectUrls = new Map();
const pendingUrls = new Map();
const photoVersions = new Map();
let databasePromise;

function getPhotoVersion(conversationId) {
  return photoVersions.get(conversationId) || 0;
}

function invalidatePendingPhotoUrl(conversationId) {
  photoVersions.set(conversationId, getPhotoVersion(conversationId) + 1);
}

export class ProfilePhotoError extends Error {
  constructor(code, message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'ProfilePhotoError';
    this.code = code;
  }
}

function validateConversationId(conversationId) {
  if (typeof conversationId !== 'string' || conversationId.trim().length === 0) {
    throw new ProfilePhotoError('INVALID_TYPE', 'O identificador da conversa é inválido.');
  }
}

function validateFile(file) {
  if (typeof Blob === 'undefined' || !(file instanceof Blob)) {
    throw new ProfilePhotoError('INVALID_TYPE', 'O arquivo da foto precisa ser uma imagem.');
  }
  if (!ACCEPTED_TYPES.has(file.type.toLowerCase())) {
    throw new ProfilePhotoError('INVALID_FORMAT', 'Formato de imagem não aceito.');
  }
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    throw new ProfilePhotoError('INVALID_FORMAT', 'A imagem deve ter até 10 MB e não pode estar vazia.');
  }
}

function openDatabase() {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(new ProfilePhotoError('STORAGE_FAILED', 'IndexedDB não está disponível neste navegador.'));
        return;
      }

      let request;
      try {
        request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      } catch (error) {
        reject(new ProfilePhotoError('STORAGE_FAILED', 'Não foi possível abrir o armazenamento de fotos.', error));
        return;
      }

      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'conversationId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new ProfilePhotoError(
        'STORAGE_FAILED',
        'Não foi possível abrir o armazenamento de fotos.',
        request.error,
      ));
      request.onblocked = () => reject(new ProfilePhotoError(
        'STORAGE_FAILED',
        'O armazenamento de fotos está bloqueado por outra conexão.',
      ));
    }).catch(error => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

async function runTransaction(mode, operation) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    let transaction;
    let request;
    let result;
    let settled = false;
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error instanceof ProfilePhotoError ? error : new ProfilePhotoError(
        'STORAGE_FAILED',
        'Não foi possível acessar o armazenamento de fotos.',
        error,
      ));
    };

    try {
      transaction = database.transaction(STORE_NAME, mode);
      request = operation(transaction.objectStore(STORE_NAME));
    } catch (error) {
      fail(error);
      return;
    }

    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = () => fail(request.error);
    transaction.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    transaction.onerror = () => fail(transaction.error);
    transaction.onabort = () => fail(transaction.error || new Error('Transaction aborted'));
  });
}

function revokeCachedUrl(conversationId) {
  const url = objectUrls.get(conversationId);
  if (!url) return;
  objectUrls.delete(conversationId);
  URL.revokeObjectURL(url);
}

function createObjectUrl(blob) {
  if (typeof URL.createObjectURL !== 'function') {
    throw new ProfilePhotoError('STORAGE_FAILED', 'Este navegador não permite criar URLs para fotos.');
  }
  try {
    return URL.createObjectURL(blob);
  } catch (error) {
    throw new ProfilePhotoError('STORAGE_FAILED', 'Não foi possível preparar a foto para exibição.', error);
  }
}

function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file).catch(error => {
      throw new ProfilePhotoError('DECODE_FAILED', 'Não foi possível decodificar a imagem.', error);
    });
  }

  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') {
      reject(new ProfilePhotoError('DECODE_FAILED', 'Este navegador não consegue decodificar a imagem.'));
      return;
    }
    const sourceUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(sourceUrl);
      resolve({
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
        source: image,
      });
    };
    image.onerror = error => {
      URL.revokeObjectURL(sourceUrl);
      reject(new ProfilePhotoError('DECODE_FAILED', 'Não foi possível decodificar a imagem.', error));
    };
    image.src = sourceUrl;
  });
}

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(resolve, type, quality);
    } catch (error) {
      reject(error);
    }
  });
}

async function encodeImage(canvas) {
  let blob;
  try {
    blob = await canvasBlob(canvas, 'image/webp', 0.84);
  } catch {
    blob = null;
  }
  if (blob?.type === 'image/webp') return blob;

  try {
    blob = await canvasBlob(canvas, 'image/jpeg', 0.86);
  } catch (error) {
    throw new ProfilePhotoError('DECODE_FAILED', 'Não foi possível comprimir a imagem.', error);
  }
  if (!blob || blob.type !== 'image/jpeg') {
    throw new ProfilePhotoError('DECODE_FAILED', 'O navegador não conseguiu comprimir a imagem.');
  }
  return blob;
}

/**
 * Validates, decodes, resizes and compresses a profile image.
 * The returned Blob is WebP when supported, otherwise JPEG.
 */
export async function prepareProfilePhoto(file) {
  validateFile(file);

  let image;
  try {
    image = await decodeImage(file);
  } catch (error) {
    if (error instanceof ProfilePhotoError) throw error;
    throw new ProfilePhotoError('DECODE_FAILED', 'Não foi possível decodificar a imagem.', error);
  }

  try {
    const width = Number(image.width);
    const height = Number(image.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new ProfilePhotoError('DECODE_FAILED', 'A imagem não possui dimensões válidas.');
    }
    const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      throw new ProfilePhotoError('DECODE_FAILED', 'Não foi possível processar a imagem neste navegador.');
    }
    context.drawImage(image.source || image, 0, 0, canvas.width, canvas.height);
    return await encodeImage(canvas);
  } catch (error) {
    if (error instanceof ProfilePhotoError) throw error;
    throw new ProfilePhotoError('DECODE_FAILED', 'Não foi possível processar a imagem.', error);
  } finally {
    if (typeof image.close === 'function') image.close();
  }
}

/**
 * Stores a resized photo in IndexedDB and returns its object URL for the avatar.
 */
export async function saveProfilePhoto(conversationId, file) {
  validateConversationId(conversationId);
  const blob = await prepareProfilePhoto(file);

  // Allocate before replacing the stored value, so URL creation failure leaves the old photo intact.
  const url = createObjectUrl(blob);
  try {
    await runTransaction('readwrite', store => store.put({ conversationId, blob }));
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  invalidatePendingPhotoUrl(conversationId);
  revokeCachedUrl(conversationId);
  objectUrls.set(conversationId, url);
  return url;
}

/** Returns a cached object URL for the saved photo, or null when none exists. */
export function getProfilePhotoUrl(conversationId) {
  validateConversationId(conversationId);
  if (objectUrls.has(conversationId)) return Promise.resolve(objectUrls.get(conversationId));
  if (pendingUrls.has(conversationId)) return pendingUrls.get(conversationId);

  const version = getPhotoVersion(conversationId);
  const pending = runTransaction('readonly', store => store.get(conversationId))
    .then(record => {
      if (version !== getPhotoVersion(conversationId)) {
        return objectUrls.get(conversationId) || null;
      }
      if (!record) return null;
      if (!(record.blob instanceof Blob)) {
        throw new ProfilePhotoError('STORAGE_FAILED', 'O registro da foto armazenada está inválido.');
      }
      const url = createObjectUrl(record.blob);
      objectUrls.set(conversationId, url);
      return url;
    })
    .finally(() => {
      if (pendingUrls.get(conversationId) === pending) pendingUrls.delete(conversationId);
    });
  pendingUrls.set(conversationId, pending);
  return pending;
}

/** Removes a saved photo and revokes its cached object URL. */
export async function removeProfilePhoto(conversationId) {
  validateConversationId(conversationId);
  await runTransaction('readwrite', store => store.delete(conversationId));
  invalidatePendingPhotoUrl(conversationId);
  revokeCachedUrl(conversationId);
}
