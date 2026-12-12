import { rename, rm, writeFile } from 'node:fs/promises';

const user = 'FranciscoKnebel';
const endpoint = 'https://api.github.com/users/' + user;

async function get(url) {
  const response = await fetch(url, {
    headers: {
      ...(process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {}),
      Accept: 'application/vnd.github+json',
      'User-Agent': 'FranciscoKnebel-portfolio',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('GitHub returned ' + response.status);
  return response.json();
}

// Only count public repositories owned by this account. Never infer activity from a partial page.
export async function collect(request = get) {
  const profile = await request(endpoint);
  const count = profile.public_repos;
  if (
    profile.login !== user ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    !Number.isSafeInteger(profile.followers) ||
    profile.followers < 0
  ) {
    throw new Error('Invalid profile');
  }
  const ids = new Set();
  const languages = new Map();
  for (let page = 1; page <= Math.ceil(count / 100); page++) {
    const batch = await request(endpoint + '/repos?type=owner&per_page=100&page=' + page);
    for (const repo of batch) {
      if (
        !Number.isSafeInteger(repo.id) ||
        repo.private !== false ||
        typeof repo.fork !== 'boolean' ||
        (repo.language !== null && typeof repo.language !== 'string') ||
        ids.has(repo.id)
      ) {
        throw new Error('Invalid or duplicate public repository');
      }
      ids.add(repo.id);
      if (repo.fork || !repo.language) continue;
      languages.set(repo.language, (languages.get(repo.language) ?? 0) + 1);
    }
  }
  if (ids.size !== count) throw new Error('Incomplete public repository list');
  return {
    updatedAt: new Date().toISOString(),
    repositories: count,
    followers: profile.followers,
    languages: [...languages]
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .slice(0, 5)
      .map(([name, count]) => ({ name, count })),
  };
}

export async function update(file, request = get) {
  const snapshot = await collect(request);
  const temporary = file + '.tmp';
  try {
    await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n');
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

if (import.meta.main) await update('src/data/github.json');
