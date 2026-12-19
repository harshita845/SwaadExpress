import { logger } from '../../../utils/logger.js';
import { sweepPayments } from '../services/checkout.service.js';
import { sweepDispatch } from '../services/dispatch.service.js';
import { sweepSellerDeadlines } from '../services/order.service.js';
import { sweepReturns } from '../services/return.service.js';

/** Timers for grocery orders. They live in the scheduler process that food already runs. */
export function startGroceryJobs() {
    const every = (seconds, name, run) => {
        let busy = false;
        return setInterval(async () => {
            if (busy) return; // the last run is still going
            busy = true;
            try {
                await run();
            } catch (err) {
                logger.error(`Grocery ${name} job error: ${err.message}`);
            } finally {
                busy = false;
            }
        }, seconds * 1000);
    };
    const timers = [
        every(5, 'rider search', sweepDispatch),
        every(5, 'shop deadline', sweepSellerDeadlines),
        every(20, 'payment', sweepPayments),
        every(300, 'return', sweepReturns),
    ];
    logger.info('Grocery jobs started');
    return () => timers.forEach(clearInterval);
}
