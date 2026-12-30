// Personal stickers are local to this browser. Only a chosen sticker is sent.
export function collection(user: string, files?: File[]): Promise<File[]> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("hike-stickers", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("packs");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("packs", files ? "readwrite" : "readonly");
      const store = tx.objectStore("packs");
      if (files) store.put(files, user);
      const result = store.get(user);
      tx.oncomplete = () => {
        db.close();
        resolve(result.result || []);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

export async function addStickers(user: string, selected: File[]) {
  const files = await collection(user);
  if (selected.length + files.length > 48)
    throw Error("Keep up to 48 personal stickers.");
  for (const file of selected) {
    if (
      !["image/webp", "image/png", "image/gif"].includes(file.type) ||
      file.size > 1048576
    )
      throw Error("Choose WebP, PNG or GIF stickers up to 1 MB each.");
    try {
      const bitmap = await createImageBitmap(file);
      const tooLarge = bitmap.width > 2048 || bitmap.height > 2048;
      bitmap.close();
      if (tooLarge) throw Error();
    } catch {
      throw Error("Choose a valid image up to 2048 × 2048.");
    }
  }

  const result = await collection(user, [...files, ...selected]);
  window.dispatchEvent(new Event("hike-pack-updated"));
  return result;
}
