/** Shared by master-data writes, assisted entry and links on existing records. */
export function webAddress(value: string): string | undefined {
  const raw = value.trim();
  if (!raw || /[\p{Cc}\s\\]/u.test(raw)) return undefined;
  const explicit = /^https?:\/\//i.test(raw);
  // A dotted hostname and a numeric port can look like a URI scheme.
  // Never reinterpret a scheme such as javascript:123 as a host and port.
  if (
    !explicit &&
    /^[a-z][a-z0-9+.-]*:/i.test(raw) &&
    !/^(?:localhost|[a-z0-9-]+(?:\.[a-z0-9-]+)+):\d+(?:[/?#]|$)/i.test(raw)
  )
    return undefined;
  const address = explicit ? raw : `https://${raw}`;
  if (!/^https?:\/\/[^/?#]/i.test(address)) return undefined;
  try {
    const url = new URL(address);
    if (url.username || url.password) return undefined;
    const host = url.hostname;
    if (!host.startsWith('[')) {
      if (!explicit && host !== 'localhost' && !host.includes('.'))
        return undefined;
      if (
        !host
          .split('.')
          .every((label) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))
      )
        return undefined;
    }
    return address;
  } catch {
    return undefined;
  }
}

/** Apply the storage limit after adding the scheme, never truncate a URL. */
export function websiteForSave(value: string): string | undefined {
  if (value.length > 512) return undefined;
  const address = webAddress(value);
  return address && address.length <= 512 ? address : undefined;
}
