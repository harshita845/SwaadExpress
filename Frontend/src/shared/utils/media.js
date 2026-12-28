import { API_BASE_URL } from '../../services/api/config.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const FILE_LIKE_REGEX = /\.(png|jpe?g|webp|gif|bmp|svg|pdf|mp4|webm|mov|avi|mkv|bin)(\?.*)?$/i;
const UPLOADS_SEGMENT_REGEX = /(?:^|\/)(?:api\/v\d+\/)?uploads\//i;

const escapeSvgText = (value) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const PICTURE_WIDTHS = [200, 400, 600, 800, 1200, 1600];

/** The same picture in the size it is shown (`width` in CSS px). Only for Cloudinary; any other address stays as it is. */
export const sizedMediaUrl = (url, width) => {
  if (!url || !width || !/res\.cloudinary\.com\/.+\/image\/upload\//i.test(url)) return url;
  if (/\/image\/upload\/(?:f_|q_|w_|h_|c_|dpr_|g_)/i.test(url)) return url;
  const target = width * Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 3);
  const size = PICTURE_WIDTHS.find((w) => w >= target) || PICTURE_WIDTHS[PICTURE_WIDTHS.length - 1];
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${size},c_limit/`);
};

export const getPlaceholderImage = ({ width = 40, height = 40, text = 'Image' } = {}) => {
  const safeWidth = Number.isFinite(Number(width)) ? Number(width) : 40;
  const safeHeight = Number.isFinite(Number(height)) ? Number(height) : 40;
  const safeText = escapeSvgText(text).slice(0, 24) || 'Image';
  const fontSize = Math.max(10, Math.round(Math.min(safeWidth, safeHeight) * 0.24));

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${safeWidth}" height="${safeHeight}" viewBox="0 0 ${safeWidth} ${safeHeight}">
      <rect width="100%" height="100%" fill="#e2e8f0" />
      <text x="50%" y="50%" dy="0.35em" text-anchor="middle" font-family="Arial, sans-serif" font-size="${fontSize}" fill="#64748b">${safeText}</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
};

export const PLACEHOLDER_URL = getPlaceholderImage();

const getBackendOrigin = () => {
  try {
    if (API_BASE_URL && API_BASE_URL.startsWith('http')) {
      return new URL(API_BASE_URL).origin;
    }
  } catch {}

  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5000';
  }

  return '';
};

const isFileLikePath = (value) => {
  const normalized = String(value || '').trim().split('#')[0];
  if (!normalized) return false;
  const pathname = normalized.split('?')[0];
  const fileName = pathname.split('/').filter(Boolean).pop() || '';
  return FILE_LIKE_REGEX.test(fileName);
};

const toUploadsPath = (rawPath) => {
  const trimmed = String(rawPath || '').trim();
  if (!trimmed) return '';

  const [withoutHash] = trimmed.split('#');
  const [pathnamePart, query = ''] = withoutHash.split('?');
  const normalizedPath = pathnamePart.replace(/\\/g, '/');
  const uploadsMatch = normalizedPath.match(UPLOADS_SEGMENT_REGEX);

  if (uploadsMatch) {
    const uploadIndex = uploadsMatch.index + uploadsMatch[0].lastIndexOf('uploads/');
    const uploadPath = `/${normalizedPath.slice(uploadIndex).replace(/^\/+/, '')}`;
    return `${uploadPath}${query ? `?${query}` : ''}`;
  }

  // A root-relative path that is not under uploads/ is the app's own file (bundled
  // asset like /assets/x.png or /src/.../x.png in dev, or a public/ file): leave it.
  if (normalizedPath.startsWith('/')) {
    return '';
  }

  const fileName = normalizedPath.split('/').filter(Boolean).pop();
  if (!fileName || !FILE_LIKE_REGEX.test(fileName)) {
    return '';
  }

  return `/uploads/${fileName}${query ? `?${query}` : ''}`;
};

export const getMediaUrl = (path) => {
  if (!path || typeof path !== 'string') return PLACEHOLDER_URL;

  const trimmed = path.trim();
  if (!trimmed) return PLACEHOLDER_URL;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return trimmed;

  let normalizedUploadsPath = '';

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const url = new URL(trimmed);
      const isLocalHost = LOCAL_HOSTS.has(url.hostname);
      const looksLikeUpload = UPLOADS_SEGMENT_REGEX.test(url.pathname);
      if (!isLocalHost && !looksLikeUpload) {
        return trimmed;
      }
      normalizedUploadsPath = toUploadsPath(`${url.pathname}${url.search}`);
      if (!normalizedUploadsPath) {
        return trimmed;
      }
    } catch {
      return trimmed;
    }
  } else {
    normalizedUploadsPath = toUploadsPath(trimmed);
    if (!normalizedUploadsPath) {
      return trimmed;
    }
  }

  const backendOrigin = getBackendOrigin();
  return backendOrigin ? `${backendOrigin}${normalizedUploadsPath}` : normalizedUploadsPath;
};


/** Built-in hero photo (Frontend/public/images), shown when the admin has uploaded no image. */
export const DEFAULT_HERO_IMAGE = '/images/hero_bg.webp';

const VIDEO_URL_REGEX = /\.(mp4|webm|mov|ogg)(\?.*)?$/i;
export const isVideoUrl = (url) =>
  typeof url === 'string' && (VIDEO_URL_REGEX.test(url.trim()) || /\/video\/upload\//i.test(url));

/** Hero slider media: admin uploads, plus the default photo when none of them is an image. */
export const withDefaultHeroImage = (media) => {
  const list = Array.isArray(media) ? media.filter((m) => typeof m === 'string' && m.trim()) : [];
  return list.some((m) => !isVideoUrl(m)) ? list : [DEFAULT_HERO_IMAGE, ...list];
};
