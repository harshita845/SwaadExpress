import { Router } from 'express';
import { authMiddleware } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import * as delivery from '../services/delivery.service.js';
import { passOffer } from '../services/dispatch.service.js';
import { collectReturn, dropReturn } from '../services/return.service.js';
import { h, parse } from '../utils/http.js';
import * as s from './schemas.js';

/** Grocery jobs for the existing delivery partners. `:kind` is "delivery" or "return". */
export const deliveryRoutes = Router();
deliveryRoutes.use(authMiddleware, requireRoles('DELIVERY_PARTNER'));
const me = (req) => req.user.userId;

deliveryRoutes.get('/jobs/available', h((req) => delivery.availableJobs(me(req))));
deliveryRoutes.get('/jobs/active', h((req) => delivery.activeJobs(me(req))));
deliveryRoutes.get('/jobs/history', h((req) => delivery.jobHistory(me(req), req.query)));
deliveryRoutes.get('/earnings', h((req) => delivery.earnings(me(req), req.query)));
deliveryRoutes.get('/jobs/:kind/:id', h((req) => delivery.jobDetail(me(req), req.params.kind, req.params.id)));
deliveryRoutes.post('/jobs/:kind/:id/accept', h((req) => delivery.acceptJob(me(req), req.params.kind, req.params.id)));
deliveryRoutes.post('/jobs/:kind/:id/pass', h((req) => passOffer(me(req), req.params.kind, req.params.id)));
deliveryRoutes.post('/jobs/:kind/:id/reached-pickup', h((req) => delivery.reachedPickup(me(req), req.params.kind, req.params.id)));
deliveryRoutes.post('/jobs/:kind/:id/reached-drop', h((req) => delivery.reachedDrop(me(req), req.params.kind, req.params.id)));
deliveryRoutes.post('/jobs/delivery/:id/picked-up', h((req) => delivery.pickedUp(me(req), req.params.id)));
deliveryRoutes.post('/jobs/delivery/:id/complete', h((req) => delivery.deliver(me(req), req.params.id, parse(s.deliverDone, req.body))));
deliveryRoutes.post('/jobs/return/:id/picked-up', h((req) => collectReturn(me(req), req.params.id, parse(s.otpOnly, req.body))));
deliveryRoutes.post('/jobs/return/:id/complete', h((req) => dropReturn(me(req), req.params.id)));
