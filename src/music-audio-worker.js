/** Sem Client Discord, MySQL ou cofre: recebe somente voz, ferramentas e controles. */
import { parentPort, workerData } from 'node:worker_threads';
import { AudioRuntime } from './music-audio-runtime.js';

const runtime = new AudioRuntime({ port: parentPort, ...workerData });
parentPort.on('message', message => {
  try {
    runtime.message(message);
    if (message?.type === 'destroy') parentPort.close();
  } catch { runtime.fatal(); parentPort.close(); }
});
parentPort.on('close', () => runtime.destroy());
process.on('exit', () => runtime.destroy());
process.on('uncaughtException', () => { runtime.fatal(); parentPort.close(); });
process.on('unhandledRejection', () => { runtime.fatal(); parentPort.close(); });
