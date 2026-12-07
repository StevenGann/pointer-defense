// Worker entry point (PHASE 2): runs a single task and posts the resulting record back to the
// parent. The parent sends { index, task } where task is a RunTask; this replies { index, rec } so
// the parent can slot the record into its place regardless of completion order.

import { parentPort } from 'node:worker_threads';
import { runOne } from '../src/sim/run.ts';

parentPort.on('message', ({ index, task }) => {
  parentPort.postMessage({ index, rec: runOne(task) });
});
