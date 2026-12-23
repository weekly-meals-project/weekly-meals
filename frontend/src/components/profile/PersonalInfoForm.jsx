import { useEffect, useState } from "react";
import Alert from "../ui/Alert";
import Button from "../ui/Button";
import TextField from "../ui/TextField";
import useAsync from "../../hooks/useAsync";
import { uploadImage } from "../../services/cloudinaryService";
import { updateUserPhoto, updateUserProfile } from "../../services/userService";
import { isValidName } from "../../utils/profile";
import { useToast } from "../../context/ToastContext";

const allowedPhotoTypes = ["image/jpeg", "image/png", "image/webp"];

export default function PersonalInfoForm({ user, savedName, savedPhotoURL }) {
  const { showToast } = useToast();
  const { busy, error, run } = useAsync();
  const [name, setName] = useState(savedName);
  const [photoURL, setPhotoURL] = useState(savedPhotoURL);
  const [photoPreview, setPhotoPreview] = useState(savedPhotoURL);
  const [photoFile, setPhotoFile] = useState(null);
  const [clearPhoto, setClearPhoto] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => setName(savedName), [savedName]); // follow the stored value (e.g. after the first load)
  useEffect(() => () => {
    if (photoPreview.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const submit = (e) => {
    e.preventDefault();
    setSaved(false);
    if (!isValidName(name)) return setFieldError("Please enter your full name (2 to 80 characters).");
    setFieldError("");
    run(async () => {
      if (name.trim() !== savedName) await updateUserProfile(user, { name });
      if (photoFile) {
        const uploadedPhotoURL = await uploadImage(photoFile);
        await updateUserPhoto(user, uploadedPhotoURL);
        setPhotoURL(uploadedPhotoURL);
        setPhotoPreview(uploadedPhotoURL);
        setPhotoFile(null);
        setClearPhoto(false);
      } else if (clearPhoto) {
        await updateUserPhoto(user, null);
        setPhotoURL("");
        setPhotoPreview("");
        setClearPhoto(false);
      }
      setSaved(true);
      showToast("Your changes have been saved.", "success");
    });
  };
  const dirty = name.trim() !== savedName || Boolean(photoFile) || clearPhoto;

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setSaved(false);
    if (!allowedPhotoTypes.includes(file.type)) {
      setPhotoError("Please choose a JPG, PNG, or WEBP photo.");
    } else if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Profile photos must be smaller than 5 MB.");
    } else {
      setPhotoError("");
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
      setClearPhoto(false);
    }
    event.target.value = "";
  };

  return (
    <form onSubmit={submit} noValidate>
      <h2 className="panel__title">Personal information</h2>
      <p className="panel__sub">This is how your name appears in the app.</p>
      <Alert type="error">{error}</Alert>
      {saved && !dirty && <Alert type="success">Your changes have been saved.</Alert>}
      <div className="profile-photo-field">
        <div className="profile-photo-field__preview">
          {photoPreview ? (
            <img src={photoPreview} alt="Profile preview" />
          ) : (
            <span aria-hidden="true">{(name || "?").trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("")}</span>
          )}
        </div>
        <div className="profile-photo-field__controls">
          <strong>Profile photo</strong>
          <p>Use a JPG, PNG, or WEBP image up to 5 MB.</p>
          {photoError && <p className="field__msg field__msg--error" role="alert">{photoError}</p>}
          <div className="profile-photo-field__actions">
            <label className="btn btn--secondary profile-photo-field__choose">
              Choose photo
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoChange} disabled={busy} />
            </label>
            {(photoURL || photoFile) && (
              <button
                type="button"
                className="link-button"
                onClick={() => {
                  setPhotoFile(null);
                  setPhotoPreview("");
                  setClearPhoto(Boolean(photoURL));
                  setPhotoError("");
                  setSaved(false);
                }}
                disabled={busy}
              >
                Remove photo
              </button>
            )}
          </div>
        </div>
      </div>
      <TextField label="Full name" icon="user" autoComplete="name" maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} error={fieldError} />
      <div className="panel__actions">
        <Button type="submit" loading={busy} disabled={!dirty}>Save changes</Button>
        {dirty && <Button variant="ghost" disabled={busy} onClick={() => { setName(savedName); setPhotoFile(null); setPhotoURL(savedPhotoURL); setPhotoPreview(savedPhotoURL); setClearPhoto(false); setFieldError(""); setPhotoError(""); }}>Cancel</Button>}
      </div>
    </form>
  );
}
