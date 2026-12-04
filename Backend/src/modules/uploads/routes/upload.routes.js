import { Router } from 'express';
import multer from 'multer';
import { upload as imageUpload, genericUpload } from '../../../services/upload.service.js';
import { uploadImageController, uploadFileController, uploadVideoController } from '../controllers/upload.controller.js';
import { uploadSingle, uploadMultiple } from '../../../controllers/upload.controller.js';
import authMiddleware from '../../../middleware/auth.js';
import { requireAdmin } from '../../../core/auth/auth.middleware.js';

const router = Router();

const pdfUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf') cb(null, true);
        else cb(new Error('Invalid file type. Only PDF files are allowed.'), false);
    }
});

const videoUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
    fileFilter: (req, file, cb) => {
        if (['video/mp4', 'video/webm', 'video/quicktime'].includes(file.mimetype)) cb(null, true);
        else cb(new Error('Invalid file type. Only MP4, WebM and MOV videos are allowed.'), false);
    }
});

// Used by web + mobile apps (including pre-login onboarding), so no auth.
router.post('/image', imageUpload.single('file'), uploadImageController);
router.post('/file', pdfUpload.single('file'), uploadFileController);
// Admin banner videos (landing page hero / fest banner)
router.post('/video', authMiddleware, requireAdmin, videoUpload.single('file'), uploadVideoController);

// Legacy generic endpoints (web fallback)
router.post('/single', authMiddleware, genericUpload.single('file'), uploadSingle);
router.post('/multiple', authMiddleware, genericUpload.array('files', 20), uploadMultiple);

export default router;
