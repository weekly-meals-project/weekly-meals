const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

export const uploadImage = async (image) => {
  if (!image) {
    throw new Error("No image selected.");
  }

  if (!CLOUD_NAME || !UPLOAD_PRESET) {
    throw new Error("Image upload is not configured (VITE_CLOUDINARY_* in frontend/.env).");
  }

  const formData = new FormData();

  formData.append("file", image);
  formData.append("upload_preset", UPLOAD_PRESET);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  if (!response.ok) {
    const errorData = await response.json();

    throw new Error(
      errorData.error?.message || "Image upload failed"
    );
  }

  const data = await response.json();

  return data.secure_url;
};