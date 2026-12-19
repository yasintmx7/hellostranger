// A deployed frontend must use its public relay URL. Never connect visitors to
// localhost: that would point at their own computer, not our chat server.
export function resolveServerConfig(value, development = false) {
  const configured = value?.trim();
  if (!configured) {
    return development
      ? { available: true, url: undefined }
      : { available: false, url: null, reason: 'missing' };
  }
  try {
    const url = new URL(configured);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== '/' ||
      (!development && (url.protocol !== 'https:' || local))
    )
      throw new Error('Invalid relay origin');
    return { available: true, url: url.origin };
  } catch {
    return { available: false, url: null, reason: 'invalid' };
  }
}
