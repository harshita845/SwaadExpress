import http from 'http';
import express from 'express';
import dns from "node:dns/promises";
dns.setServers(["8.8.8.8", "1.1.1.1"]);
import { config } from './src/config/env.js';
import { connectRedis, closeRedis } from './src/config/redis.js';
import { getIO, initSocket, handleBridgeEmit } from './src/config/socket.js';
import { logger } from './src/utils/logger.js';
import { loadEnvFromDb } from './src/config/envLoader.js';
import { connectDB, disconnectDB } from './src/config/db.js';
import { initializeFirebaseRealtime } from './src/config/firebase.js';

const app = express();

// Events forwarded by the API server when Redis is off (see the HTTP bridge in config/socket.js).
app.post('/internal/emit', express.json({ limit: '2mb' }), handleBridgeEmit);

// Healthcheck route
app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'socket', port: config.socketPort || 5001 });
});

const startSocketServer = async () => {
    try {
        logger.info(
            `[Bootstrap] Starting dedicated socket server redisEnabled=${config.redisEnabled} host=${config.host || '127.0.0.1'} socketPort=${config.socketPort || 5001}`
        );
        await connectDB();
        await loadEnvFromDb();
        initializeFirebaseRealtime();

        const httpServer = http.createServer(app);

        if (config.redisEnabled) {
            logger.info('[Bootstrap] Redis is enabled for dedicated socket server; connecting Redis client');
            await connectRedis();
        } else {
            logger.warn('[Bootstrap] Redis is disabled for dedicated socket server; sockets will run in local in-memory mode only');
        }

        logger.info('[Bootstrap] Initializing Socket.IO infrastructure on dedicated socket server');
        await initSocket(httpServer);

        const port = config.socketPort || 5001;
        httpServer.on('error', (err) => {
            if (err?.code === 'EADDRINUSE') {
                logger.error(`[Bootstrap] Port ${port} is already in use: another socket server is still running. Stop it (or run: kill $(lsof -tiTCP:${port} -sTCP:LISTEN)) and start again.`);
                process.exit(1);
            }
            throw err;
        });
        httpServer.listen(port, config.host || '127.0.0.1', () => {
            logger.info(`Dedicated Socket.IO Server running on ${config.host || '127.0.0.1'}:${port}`);
        });

        let stopping = false;
        const shutdown = () => {
            if (stopping) return;
            stopping = true;
            logger.info('Shutting down Socket.IO Server');
            setTimeout(() => process.exit(0), 5000).unref();
            // Close the live connections as well: an open one keeps this old process running, and the app on
            // it would get no more updates. Closed, every app connects to the new server within seconds.
            getIO().close(async () => {
                await disconnectDB();
                if (config.redisEnabled) {
                    await closeRedis();
                }
                process.exit(0);
            });
        };
        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);

    } catch (err) {
        logger.error(`Socket Server startup error: ${err.message}`);
        process.exit(1);
    }
};

startSocketServer();

