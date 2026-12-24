const GIVE_UP_MS = 10000;

/**
 * A smaller JPG of a photo, or the photo itself when that cannot be made.
 *
 * It always answers. A phone that could not draw the picture, or never
 * finished it, used to leave the page on "uploading" for ever.
 */
export const compressImage = (file, maxWidth = 1024, maxHeight = 1024, quality = 0.7) => {
  // Some Android galleries give no type; such a file is tried as an image.
  if (!file || (file.type && !file.type.startsWith("image/"))) return Promise.resolve(file);

  const url = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const original = (why) => {
      console.error("Photo sent as it is:", why);
      resolve(file);
    };
    const timer = setTimeout(() => original("took too long"), GIVE_UP_MS);

    const img = new Image();
    img.onerror = () => { clearTimeout(timer); original("could not be opened"); };
    img.onload = () => {
      try {
        const scale = img.width > img.height ? Math.min(1, maxWidth / img.width) : Math.min(1, maxHeight / img.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          clearTimeout(timer);
          if (!blob) return original("could not be made smaller");
          resolve(new File([blob], (file.name || "photo").replace(/\.[^/.]+$/, "") + ".jpg", { type: "image/jpeg", lastModified: Date.now() }));
        }, "image/jpeg", quality);
      } catch (err) {
        clearTimeout(timer);
        original(err);
      }
    };
    img.src = url;
  }).finally(() => URL.revokeObjectURL(url));
};
