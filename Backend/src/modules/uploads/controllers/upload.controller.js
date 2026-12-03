import { ValidationError } from '../../../core/auth/errors.js';
import { sendResponse } from '../../../utils/response.js';
import { uploadGenericImage, uploadFileBuffer } from '../../../services/upload.service.js';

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
