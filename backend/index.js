// Serverless entry point (exports Express app without binding a persistent port).
import express from 'express';
import { createApp } from './src/app.js';
import { createStore } from './src/store.js';

const app = express();
app.disable('x-powered-by');
app.use(createApp({ store: createStore() }));

export default app;
