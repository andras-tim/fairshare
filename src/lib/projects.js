// The projects kept on this device: a list in the storage of the browser, the last changed one first.
// { id, title, at, s } is a project of one's own; a shared one has its secret and expiry too: { ..., r, exp }, and `s` is
// the last version seen here, which outlives the copy on the server.

const KEY = 'fairshare.projects';
export const PROJECTS_KEY = KEY;

export function readProjects(storage) {
  try {
    const list = JSON.parse(storage.getItem(KEY));
    return Array.isArray(list) ? list.filter((p) => p && typeof p.id === 'string' && typeof p.s === 'string').sort((a, b) => b.at - a.at) : [];
  } catch {
    return [];
  }
}

// Both read the list again first: another tab or the installed app may have changed it. They tell if it could be stored.
function write(storage, change) {
  try {
    storage.setItem(KEY, JSON.stringify(change(readProjects(storage))));
    return true;
  } catch {
    return false;
  }
}

export const putProject = (storage, project) => write(storage, (list) => [project, ...list.filter((p) => p.id !== project.id)]);
export const dropProject = (storage, id) => write(storage, (list) => list.filter((p) => p.id !== id));

// Which kept project a link belongs to. `id` is what the browser history remembers of it.
export function findProject(list, { s, r, id }) {
  if (r) return list.find((p) => p.r === r);
  return list.find((p) => p.id === id && !p.r) ?? (s ? list.find((p) => p.s === s && !p.r) : undefined);
}
