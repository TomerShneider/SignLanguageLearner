// Downloads large files up front, so the learner sees progress instead of a frozen screen.
// Returns a map from each path to a local URL that the libraries can load from.
export async function download(paths, onProgress) {
  let done = 0;
  const entries = await Promise.all(paths.map(async path => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${path} (${response.status})`);
    const url = URL.createObjectURL(await response.blob());
    done++;
    onProgress(done, paths.length);
    return [path, url];
  }));
  return Object.fromEntries(entries);
}
