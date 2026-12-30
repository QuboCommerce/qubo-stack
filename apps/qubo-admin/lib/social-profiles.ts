export const MAX_SOCIAL_PROFILES = 20;

/** One address per line to full URLs, without duplicates. A missing scheme becomes https. `invalid` is the first line that is not a web address. */
export function parseSocialProfiles(text: string): { urls: string[]; invalid?: string } {
  const urls = new Set<string>();
  for (const line of text.split(/\r\n?|\n/)) {
    const value = line.trim();
    if (!value) continue;
    const url = URL.parse(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`);
    if (value.startsWith("@") || !url || !/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || value.length > 300) return { urls: [], invalid: value.slice(0, 80) };
    urls.add(url.toString());
  }
  return { urls: [...urls] };
}
