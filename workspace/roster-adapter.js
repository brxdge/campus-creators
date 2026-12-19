// The Workspace's view of the ambassador roster (roster.json): looked up by id, never written to
// except when staff turn a brand-report creator into a roster profile.
module.exports = function rosterAdapter(getRoster, api) {
  const all = () => { try { return getRoster ? getRoster() : []; } catch (e) { return []; } };
  const shape = (a) => ({
    id: String(a.id), name: a.name, niche: a.focus || '', photo: '', email: '', location: a.school || '', socials: [],
  });
  return {
    all: () => all().map(shape),
    get: (id) => { const a = all().find((x) => String(x.id) === String(id)); return a ? shape(a) : null; },
    add: (data) => (api && api.add ? api.add(data) : null),
  };
};
