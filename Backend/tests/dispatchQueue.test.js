/** The rider search is a chain of queue jobs: each step adds the next one while it is still running. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cancelDispatchTimeoutJob, scheduleDispatchTimeoutJob } from '../src/queues/producers/order.producer.js';

/** Like BullMQ: an add() with a known id is ignored, and finished jobs keep their id. */
function fakeQueue() {
    const jobs = new Map();
    return {
        async add(_name, data, { jobId }) {
            if (!jobs.has(jobId)) jobs.set(jobId, { id: jobId, data, state: 'delayed', remove: async () => jobs.delete(jobId) });
            return jobs.get(jobId);
        },
        async getJobs(states) {
            return [...jobs.values()].filter((job) => states.includes(job.state));
        },
        pending: () => [...jobs.values()].filter((job) => job.state === 'delayed'),
    };
}

test('rider search goes through every distance, and starts again after the last', async () => {
    const queue = fakeQueue();
    const seen = [];
    await scheduleDispatchTimeoutJob('order1', { attempt: 2 }, 60000, queue);
    for (let step = 0; step < 8; step += 1) {
        const [job, ...others] = queue.pending();
        assert.ok(job, `the search stopped after step ${step}`);
        assert.equal(others.length, 0, 'only one step may be pending');
        job.state = 'active';
        seen.push(job.data.attempt);
        await scheduleDispatchTimeoutJob('order1', { attempt: (job.data.attempt % 6) + 1 }, 60000, queue);
        job.state = 'completed';
    }
    assert.deepEqual(seen, [2, 3, 4, 5, 6, 1, 2, 3]);
});

test('a new step replaces the pending one, and cancelling touches only that order', async () => {
    const queue = fakeQueue();
    await scheduleDispatchTimeoutJob('order1', { attempt: 2 }, 60000, queue);
    await scheduleDispatchTimeoutJob('order1', { attempt: 3 }, 60000, queue);
    await scheduleDispatchTimeoutJob('order2', { attempt: 2 }, 60000, queue);
    assert.deepEqual(queue.pending().map((job) => job.data.attempt), [3, 2]);
    await cancelDispatchTimeoutJob('order1', queue);
    assert.equal(queue.pending().length, 1);
    assert.match(queue.pending()[0].id, /order2/);
});
