import { useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';
import { IconClose, IconImage, IconLink, IconSend } from './Icons';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1200;
const MAX_TEXT_LENGTH = 5000;

/** Formats a byte count as a human-readable size ("1.4 MB"). @param {number} bytes */
function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Estimates decoded byte size of a base64 data URL without decoding it. @param {string} dataUrl */
function approxDataUrlBytes(dataUrl) {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Math.floor((base64.length * 3) / 4);
}


/**
 * Resizes and compresses non-GIF images client-side using an offscreen canvas.
 * Shrinks multi-MB photos down to ~60-180 KB so uploads and feed reloads are fast.
 *
 * @param {string} dataUrl - Original image as a base64 data URL.
 * @param {string} fileType - MIME type (e.g. "image/jpeg").
 * @returns {Promise<string>} Compressed data URL, or the original if smaller/failed.
 */
function compressImageDataUrl(dataUrl, fileType) {
  if (fileType === 'image/gif') return Promise.resolve(dataUrl);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
          const ratio = Math.min(MAX_IMAGE_DIMENSION / width, MAX_IMAGE_DIMENSION / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUrl);
        ctx.drawImage(img, 0, 0, width, height);

        let compressed = canvas.toDataURL('image/webp', 0.8);
        // Fallback to JPEG if browser cannot encode WebP.
        if (!compressed.startsWith('data:image/webp')) {
          compressed = canvas.toDataURL('image/jpeg', 0.82);
        }

        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Post composer: write text, attach an image (file upload, drag-and-drop, or
 * external URL), and publish to the feed. Handles client-side validation,
 * compression, and the Ctrl/Cmd+Enter shortcut.
 * @param {{ onCreated?: Function, inputRef?: React.RefObject }} props - onCreated receives the new post; inputRef lets the parent focus the textarea.
 * @returns {JSX.Element}
 */
export default function CreatePost({ onCreated, inputRef }) {
  const { user } = useAuth();
  const toast = useToast();

  const [text, setText] = useState('');
  const [image, setImage] = useState('');
  const [imageLabel, setImageLabel] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef(null);

  
   * Validates and reads an image File into a compressed data URL.
   * Rejects non-images and files over 4 MB with a friendly error.
   * @param {File} [file]
   
  const readImageFile = (file) => {
    setError('');
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, GIF, WebP, AVIF, etc.).');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image is too large — please choose one under 4 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const original = String(reader.result);
      const optimized = await compressImageDataUrl(original, file.type);
      const finalBytes = approxDataUrlBytes(optimized);
      setImage(optimized);
      setImageLabel(`${file.name} · ${formatBytes(finalBytes)}`);
      setShowUrlInput(false);
      setUrlDraft('');
    };
    reader.onerror = () => setError('Could not read that image. Please try another file.');
    reader.readAsDataURL(file);
  };

  /** Removes the attached image and resets the hidden file input. */
  const clearImage = () => {
    setImage('');
    setImageLabel('');
    setUrlDraft('');
    if (fileRef.current) fileRef.current.value = '';
  };

  /** Validates the pasted image URL and attaches it as the post's image. */
  const applyImageUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      setShowUrlInput(false);
      return;
    }
    if (!/^https?:\/\/\S+/i.test(trimmed)) {
      setError('Enter a valid image URL starting with http:// or https://');
      return;
    }
    setError('');
    setImage(trimmed);
    setImageLabel('External image URL');
    setShowUrlInput(false);
  };

  /** Handles a dropped file from drag-and-drop onto the composer. */
  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readImageFile(file);
  };

  /**
   * Publishes the post to the API, clears the composer on success, and
   * notifies the parent so the feed can prepend it optimistically.
   * @param {Event} [e]
   */
  const handleSubmit = async (e) => {
    e?.preventDefault();
    const cleanText = text.trim();
    if (!cleanText && !image) {
      setError('Write something or attach an image to share a post.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const { post } = await api.createPost({ text: cleanText, image });
      setText('');
      clearImage();
      onCreated?.(post);
      toast.success('Post published to the feed!');
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  /** Ctrl/Cmd + Enter shortcut to submit the composer from the keyboard. */
  const handleKeyDown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !submitting) {
      handleSubmit(e);
    }
  };

  const initial = user?.username?.charAt(0).toUpperCase() || '?';
  const canSubmit = !submitting && (Boolean(text.trim()) || Boolean(image));
  const nearLimit = text.length > MAX_TEXT_LENGTH * 0.85;

  return (
    <form
      className={`card composer ${dragOver ? 'drag-over' : ''}`}
      onSubmit={handleSubmit}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <div className="composer-top">
        <span className="avatar avatar-md" style={{ background: user?.avatarColor }}>
          {initial}
        </span>
        <div className="composer-field">
          <textarea
            ref={inputRef}
            className="composer-input"
            placeholder={`Share something with the community, ${user?.username || 'friend'}…`}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError('');
            }}
            onKeyDown={handleKeyDown}
            rows={2}
            maxLength={MAX_TEXT_LENGTH}
          />

          {showUrlInput && (
            <div className="composer-url-row">
              <input
                type="url"
                className="composer-url-input"
                placeholder="Paste image URL (https://…)"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyImageUrl();
                  }
                }}
                autoFocus
              />
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={applyImageUrl}
              >
                Attach
              </button>
            </div>
          )}

          {image && (
            <div className="composer-preview">
              <img
                src={image}
                alt="Selected post preview"
                onError={() => {
                  setError('Could not load that image URL. Please check the link.');
                  clearImage();
                }}
              />
              {imageLabel && <span className="preview-meta">{imageLabel}</span>}
              <button
                type="button"
                className="preview-remove"
                onClick={clearImage}
                aria-label="Remove attached image"
              >
                <IconClose size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      {error && <p className="form-error inline-error">{error}</p>}

      <div className="composer-footer">
        <div className="composer-tools">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={(e) => readImageFile(e.target.files?.[0])}
            className="file-input"
            id="post-image-upload"
          />
          <label
            htmlFor="post-image-upload"
            className="tool-btn tool-btn-photo"
            title="Upload an image or drag and drop"
          >
            <IconImage size={18} />
            <span>Photo</span>
          </label>

          <button
            type="button"
            className={`tool-btn ${showUrlInput ? 'active' : ''}`}
            onClick={() => setShowUrlInput((v) => !v)}
            title="Attach an image from a URL"
          >
            <IconLink size={17} />
            <span>Image URL</span>
          </button>
        </div>

        <div className="composer-submit-group">
          {text.length > 0 && (
            <span className={`char-counter ${nearLimit ? 'near-limit' : ''}`}>
              {text.length}/{MAX_TEXT_LENGTH}
            </span>
          )}
          <button
            className="btn btn-primary btn-sm btn-pill"
            type="submit"
            disabled={!canSubmit}
          >
            <IconSend size={15} />
            <span>{submitting ? 'Posting…' : 'Post'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
