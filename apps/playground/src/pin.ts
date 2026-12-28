import { pinClock } from './clock.js';

/*
 * `?at=`: the page's clock starts at that moment and runs on (what says "today" does not change with the day). The
 * page's first import: a sheet that counts from now as its module lands (a timer's end) counts from there too.
 */
const at = new URLSearchParams(location.search).get('at');
if (at) pinClock(at);
