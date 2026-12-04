import { ValidationError } from '../../../core/auth/errors.js';
import { sendResponse } from '../../../utils/response.js';
import { uploadGenericImage, uploadFileBuffer, uploadVideoBuffer } from '../../../services/upload.service.js';

const folderFromReq = (req) => (typeof req.body?.folder === 'string' ? req.body.folder.trim() : '') || 'misc';

// POST /uploads/image -> data: { url, publicId }
export const uploadImageController = async (req, res, next) => {
    try {
        if (!req.file) throw new ValidationError('No image provided or invalid file format.');
        const url = await uploadGenericImage(req.file.buffer, folderFromReq(req));
        return sendResponse(res, 201, 'Image uploaded successfully', { url, publicId: null });
    } catch (error) {
        next(error);
    }
};

// POST /uploads/file (PDF only) -> data: { url, publicId }
export const uploadFileController = async (req, res, next) => {
    try {
        if (!req.file) throw new ValidationError('No file provided or invalid file format.');
        const url = await uploadFileBuffer(req.file.buffer, folderFromReq(req), {
            format: 'pdf',
            fileName: req.file.originalname
        });
        return sendResponse(res, 201, 'File uploaded successfully', { url, publicId: null });
    } catch (error) {
        next(error);
    }
};

const VIDEO_EXTENSIONS = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

// POST /uploads/video -> data: { url, publicId }
export const uploadVideoController = async (req, res, next) => {
    try {
        if (!req.file) throw new ValidationError('No video provided or invalid file format.');
        const url = await uploadVideoBuffer(req.file.buffer, folderFromReq(req), {
            format: VIDEO_EXTENSIONS[req.file.mimetype] || 'mp4'
        });
        return sendResponse(res, 201, 'Video uploaded successfully', { url, publicId: null });
    } catch (error) {
        next(error);
    }
};
