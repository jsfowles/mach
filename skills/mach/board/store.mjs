// A board's file on disk. The server and mock.mjs both read and change
// board.json through here, so a change is always whole and never half-written.
import { statSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withLock } from './registry.mjs';

const fileOf = (dir) => join(dir, 'board.json');
export const hasFile = (dir, rel) => statSync(join(dir, rel), { throwIfNoEntry: false })?.isFile() ?? false;

export const readBoard = async (dir) => JSON.parse(await readFile(fileOf(dir), 'utf8'));

let saves = 0;
export const writeBoard = async (dir, board) => {
  saves += 1;
  const tmp = `${fileOf(dir)}.tmp-${process.pid}-${saves}`;
  await writeFile(tmp, `${JSON.stringify(board, null, 2)}\n`);
  await rename(tmp, fileOf(dir));
};

// Changes in one process wait their turn, so two at once cannot lose a write.
let turn = Promise.resolve();
const inTurn = (work) => {
  const done = turn.then(work);
  turn = done.catch(() => {});
  return done;
};

// Reads the board, applies one edit and saves it. `apply` gets the board and a
// check for files in its folder, changes the board in place, and returns a
// reason when it refuses. Resolves to { board }, or to { why } with nothing saved,
// plus broken: true when the file itself does not parse.
export const changeBoard = (dir, apply) =>
  inTurn(() => withLock(fileOf(dir), async () => {
    let board;
    try {
      board = await readBoard(dir);
    } catch {
      return { why: 'board.json does not parse', broken: true };
    }
    const why = apply(board, (rel) => hasFile(dir, rel));
    if (why) return { why };
    await writeBoard(dir, board);
    return { board };
  }));
