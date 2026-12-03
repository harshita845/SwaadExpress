// Vercel serverless entry: boots DB + DB-stored settings once per instance, then hands
// every request to the Express app. Sockets, queues and schedulers are not run here.
import app from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { loadEnvFromDb } from '../src/config/envLoader.js';
import { initializeFirebaseRealtime } from '../src/config/firebase.js';

let ready;
const boot = async () => {
    await connectDB();
    await loadEnvFromDb();
    try { initializeFirebaseRealtime(); } catch { /* optional */ }
};

export default async function handler(req, res) {
    try {
        ready = ready || boot();
        await ready;
    } catch (err) {
        ready = undefined;
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, message: 'Server is starting, please retry', error: err.message }));
        return;
    }
    return app(req, res);
}
