export async function fetchJson(path) {
  return (await fetchOrThrow(path)).json();
}

// Downloads large files up front, so the learner sees progress instead of a frozen screen.
// Returns a map from each path to a local URL that the libraries can load from.
export async function download(paths, onProgress) {
  const others = new AbortController();
  let done = 0;
  try {
    const entries = await Promise.all(paths.map(async path => {
      const response = await fetchOrThrow(path, { signal: others.signal });
      const url = URL.createObjectURL(await response.blob());
      done++;
      onProgress(done, paths.length);
      return [path, url];
    }));
    return Object.fromEntries(entries);
  } catch (error) {
    others.abort(); // one file is missing, so there is no use in the rest
    throw error;
  }
}

// fetch() by itself accepts an error page as a good answer.
async function fetchOrThrow(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response;
}
