import { spawnSync } from 'node:child_process';

// Use the checked-out commit, including on shallow Pages builds. Archives can
// supply both values explicitly without requiring a Git checkout.
const commit = spawnSync('git', ['log', '-1', '--format=%H %ct'], { encoding: 'utf8' });
const [head, timestamp] = commit.status === 0 ? commit.stdout.trim().split(' ') : [];
export const revision = process.env.BUILD_REVISION || head;
const epoch = process.env.SOURCE_DATE_EPOCH || timestamp;
export const creationDate = epoch ? new Date(Number(epoch) * 1000) : null;
export const buildYear = (creationDate ?? new Date()).getUTCFullYear();
