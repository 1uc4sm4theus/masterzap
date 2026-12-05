import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function createIndexedDbMock() {
  const records = new Map();
  const database = {
    objectStoreNames: { contains: name => name === 'photos' },
    createObjectStore: vi.fn(),
    transaction: vi.fn(() => {
      const transaction = {};
      transaction.objectStore = () => ({
        get: key => requestFor(() => records.get(key)),
        put: record => requestFor(() => {
          records.set(record.conversationId, record);
          return record.conversationId;
        }),
        delete: key => requestFor(() => records.delete(key)),
      });
      return transaction;
    }),
  };
  const requestFor = operation => {
    const request = {};
    setTimeout(() => {
      try {
        request.result = operation();
        request.onsuccess?.({ target: request });
        transactionForRequest?.oncomplete?.();
      } catch (error) {
        request.error = error;
        request.onerror?.({ target: request });
      }
    }, 0);
    return request;
  };
  let transactionForRequest;
  database.transaction.mockImplementation(() => {
    const transaction = {};
    transaction.objectStore = () => ({
      get: key => {
        transactionForRequest = transaction;
        return requestFor(() => records.get(key));
      },
      put: record => {
        transactionForRequest = transaction;
        return requestFor(() => {
          records.set(record.conversationId, record);
          return record.conversationId;
        });
      },
      delete: key => {
        transactionForRequest = transaction;
        return requestFor(() => records.delete(key));
      },
    });
    return transaction;
  });

  return {
    records,
    indexedDB: {
      open: vi.fn(() => {
        const request = {};
        setTimeout(() => {
          request.result = database;
          request.onsuccess?.({ target: request });
        }, 0);
        return request;
      }),
    },
  };
}

function createCanvasMock() {
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ({ drawImage: vi.fn() })),
    toBlob: vi.fn((callback, type) => {
      callback(new Blob(['compressed'], { type }));
    }),
  };
  return canvas;
}

describe('profile photos', () => {
  let photos;
  let records;
  let canvas;
  let createObjectURL;
  let revokeObjectURL;

  beforeEach(async () => {
    vi.resetModules();
    const indexedDbMock = createIndexedDbMock();
    records = indexedDbMock.records;
    vi.stubGlobal('indexedDB', indexedDbMock.indexedDB);
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({
      width: 1024,
      height: 256,
      close: vi.fn(),
    })));
    canvas = createCanvasMock();
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(tagName => (
      tagName === 'canvas' ? canvas : createElement(tagName)
    ));
    createObjectURL = vi.fn(() => `blob:photo-${Math.random()}`);
    revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', {
      createObjectURL,
      revokeObjectURL,
    });
    photos = await import('../../src/lib/profile-photos.js');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function imageFile(name = 'photo.png', type = 'image/png', data = 'image') {
    return new File([data], name, { type });
  }

  it('resizes to at most 512 pixels and compresses to WebP', async () => {
    const result = await photos.prepareProfilePhoto(imageFile());

    expect(canvas.width).toBe(512);
    expect(canvas.height).toBe(128);
    expect(canvas.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.84);
    expect(result).toBeInstanceOf(Blob);
    expect(result.type).toBe('image/webp');
  });

  it('falls back to JPEG when WebP encoding is unavailable', async () => {
    canvas.toBlob.mockImplementation((callback, type) => {
      callback(type === 'image/webp' ? new Blob(['unsupported'], { type: 'image/png' }) :
        new Blob(['compressed'], { type }));
    });

    const result = await photos.prepareProfilePhoto(imageFile());

    expect(result.type).toBe('image/jpeg');
    expect(canvas.toBlob).toHaveBeenCalledTimes(2);
  });

  it('falls back to JPEG when WebP encoding throws', async () => {
    canvas.toBlob.mockImplementation((callback, type) => {
      if (type === 'image/webp') throw new Error('Unsupported format');
      callback(new Blob(['compressed'], { type }));
    });

    expect((await photos.prepareProfilePhoto(imageFile())).type).toBe('image/jpeg');
    expect(canvas.toBlob).toHaveBeenCalledTimes(2);
  });

  it('persists a Blob, reads it with a cached object URL, then removes it', async () => {
    const savedUrl = await photos.saveProfilePhoto('martha-graeff', imageFile());

    expect(savedUrl).toMatch(/^blob:photo-/);
    expect(records.get('martha-graeff').blob).toBeInstanceOf(Blob);

    vi.resetModules();
    photos = await import('../../src/lib/profile-photos.js');
    const url = await photos.getProfilePhotoUrl('martha-graeff');
    expect(url).toMatch(/^blob:photo-/);
    expect(await photos.getProfilePhotoUrl('martha-graeff')).toBe(url);
    expect(createObjectURL).toHaveBeenCalledTimes(2);

    await photos.removeProfilePhoto('martha-graeff');
    expect(records.has('martha-graeff')).toBe(false);
    expect(revokeObjectURL).toHaveBeenCalledWith(url);
    expect(await photos.getProfilePhotoUrl('martha-graeff')).toBeNull();
  });

  it('shares an in-flight photo lookup between concurrent callers', async () => {
    await photos.saveProfilePhoto('martha-graeff', imageFile());
    vi.resetModules();
    photos = await import('../../src/lib/profile-photos.js');

    const [first, second] = await Promise.all([
      photos.getProfilePhotoUrl('martha-graeff'),
      photos.getProfilePhotoUrl('martha-graeff'),
    ]);

    expect(second).toBe(first);
    expect(createObjectURL).toHaveBeenCalledTimes(2);
  });

  it('revokes the previous URL when replacing a photo', async () => {
    const previousUrl = await photos.saveProfilePhoto('martha-graeff', imageFile());
    const nextUrl = await photos.saveProfilePhoto('martha-graeff', imageFile('next.png'));

    expect(nextUrl).not.toBe(previousUrl);
    expect(revokeObjectURL).toHaveBeenCalledWith(previousUrl);
    expect(await photos.getProfilePhotoUrl('martha-graeff')).toBe(nextUrl);
  });

  it('rejects invalid conversation IDs, unsupported types, and oversized files', async () => {
    await expect(photos.saveProfilePhoto('', imageFile())).rejects.toMatchObject({
      code: 'INVALID_TYPE',
    });
    await expect(photos.prepareProfilePhoto(imageFile('text.txt', 'text/plain')))
      .rejects.toMatchObject({ code: 'INVALID_FORMAT' });
    await expect(photos.prepareProfilePhoto(new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.png', {
      type: 'image/png',
    }))).rejects.toMatchObject({ code: 'INVALID_FORMAT' });
  });
});
