import { randomUUID } from 'node:crypto';
import { getOrderQueue } from '../index.js';
import { logger } from '../../utils/logger.js';

/** @type {Map<string, NodeJS.Timeout>} */
const pendingFallbackTimers = new Map();

/** Every dispatch timeout job of one order starts with this key. */
const dispatchTimeoutKey = (orderMongoId) => `dispatch-timeout-${String(orderMongoId)}`;

/**
 * Each step needs its own job id. The next step is queued while the current job is still running,
 * and BullMQ ignores an add() whose id already exists, so one id per order stops the rider search.
 */
const newDispatchTimeoutJobId = (orderMongoId) => `${dispatchTimeoutKey(orderMongoId)}-${randomUUID()}`;

/**
 * Cancel the pending dispatch timeout job of an order (BullMQ or setTimeout fallback).
 * A job that is already running is left alone.
 * @param {string} orderMongoId
 */
export async function cancelDispatchTimeoutJob(orderMongoId, queue = getOrderQueue()) {
    const key = dispatchTimeoutKey(orderMongoId);

    const fallbackTimer = pendingFallbackTimers.get(key);
    if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        pendingFallbackTimers.delete(key);
    }

    if (!queue) return;

    try {
        const pending = await queue.getJobs(['delayed', 'waiting', 'paused']);
        for (const job of pending) {
            if (!job?.id?.startsWith(key)) continue;
            await job.remove();
            logger.info(`Removed pending dispatch timeout job ${job.id}`);
        }
    } catch (err) {
        logger.warn(`Could not cancel dispatch timeout job ${key}: ${err.message}`);
    }
}

/**
 * Schedule (or replace) a dispatch timeout check for an order.
 * @param {string} orderMongoId
 * @param {object} data - Job payload (must include attempt)
 * @param {number} [delay=20000]
 */
export async function scheduleDispatchTimeoutJob(orderMongoId, data, delay = 20000, queue = getOrderQueue()) {
    const jobId = newDispatchTimeoutJobId(orderMongoId);
    const key = dispatchTimeoutKey(orderMongoId);

    if (!queue) {
        logger.warn('BullMQ order queue not available. Using setTimeout fallback for dispatch timeout.');

        const existing = pendingFallbackTimers.get(key);
        if (existing) clearTimeout(existing);

        const timerId = setTimeout(async () => {
            pendingFallbackTimers.delete(key);
            try {
                const { processOrderJob } = await import('../processors/order.processor.js');
                await processOrderJob({ id: jobId, data });
            } catch (err) {
                logger.error(`Fallback dispatch timeout job failed: ${err.message}`);
            }
        }, delay);

        pendingFallbackTimers.set(key, timerId);
        return { id: jobId };
    }

    await cancelDispatchTimeoutJob(orderMongoId, queue);

    try {
        const job = await queue.add('process-order', data, { jobId, delay });
        logger.info(`Dispatch timeout job scheduled: ${job.id} attempt=${data.attempt} delay=${delay}ms`);
        return job;
    } catch (err) {
        logger.error(`Failed to schedule dispatch timeout job: ${err.message}`);
        throw err;
    }
}

/**
 * Add an order processing job to the queue. No-op if BullMQ is disabled.
 * @param {object} data - Job data (e.g. { orderId, action })
 * @param {object} [options] - BullMQ job options override
 * @returns {Promise<import('bullmq').Job | null>}
 */
export const addOrderJob = async (data, options = {}) => {
    const action = data?.action || '';

    // Route dispatch timeout jobs through the deduplicating scheduler.
    if (action === 'DISPATCH_TIMEOUT_CHECK' && data.orderMongoId) {
        return scheduleDispatchTimeoutJob(
            data.orderMongoId,
            data,
            options.delay ?? 20000,
        );
    }

    const queue = getOrderQueue();
    if (!queue) {
        logger.warn('BullMQ order queue not available. Using setTimeout fallback for job.');

        setTimeout(async () => {
            try {
                const { processOrderJob } = await import('../processors/order.processor.js');
                await processOrderJob({ id: `fallback-${Date.now()}`, data });
            } catch (err) {
                logger.error(`Fallback order job failed: ${err.message}`);
            }
        }, options.delay || 0);

        return { id: `fallback-${Date.now()}` };
    }
    try {
        const job = await queue.add('process-order', data, options);
        logger.info(`Order job added: ${job.id}`);
        return job;
    } catch (err) {
        logger.error(`Failed to add order job: ${err.message}`);
        throw err;
    }
};
