// Emails the team about things waiting in the Workspace, as one digest instead of one email per event.
// Staff only: nothing is emailed to ambassadors or brands. Events within a few minutes of each other
// are grouped, so a burst of uploads is one email. (If the server restarts inside that window the
// events are skipped; the badges in the Workspace still show everything.)
module.exports = function notifier(sendFn, siteUrl, windowMs) {
  const wait = windowMs || 3 * 60 * 1000;
  let lines = [], timer = null;
  const clean = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 200);
  return function notify(line) {
    if (typeof sendFn !== 'function') return;
    lines.push(clean(line));
    if (timer) return;
    timer = setTimeout(() => {
      const batch = lines; lines = []; timer = null;
      const n = batch.length;
      sendFn(n === 1 ? batch[0] : n + ' updates in the Campus Creators Workspace',
        batch.map((l) => '- ' + l).join('\n') + '\n\nOpen the Workspace: ' + String(siteUrl || '').replace(/\/+$/, '') + '/workspace\n');
    }, wait);
    if (timer.unref) timer.unref();
  };
};
