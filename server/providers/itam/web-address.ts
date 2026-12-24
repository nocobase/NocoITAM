/** Shared by master-data writes, assisted entry and links on existing records. */
export function webAddress(value: string): string | undefined {
  const raw = value.trim();
  if (!raw || /[\p{Cc}\s\\]/u.test(raw)) return undefined;
  const explicit = /^https?:\/\//i.test(raw);
  // A single-label host with a port is ambiguous (vcenter:9443 vs
  // javascript:123). Reserve common schemes even with a numeric payload.
  // All other bare inputs are parsed only after adding a fixed HTTPS prefix.
  const scheme = !explicit && /^([a-z][a-z0-9+.-]*):(.*)$/i.exec(raw);
  if (scheme) {
    const [, name, rest] = scheme;
    if (!/^\d+(?:[/?#]|$)/.test(rest)) return undefined;
    if (
      /^(?:https?|javascript|vbscript|data|file|blob|ftp|sftp|mailto|tel|sms|ssh|wss?)$/i.test(
        name,
      )
    )
      return undefined;
  }
  const address = explicit ? raw : `https://${raw}`;
  if (!/^https?:\/\/[^/?#]/i.test(address)) return undefined;
  try {
    const url = new URL(address);
    if (url.username || url.password) return undefined;
    const host = url.hostname;
    if (!host.startsWith('[')) {
      if (
        !host
          .split('.')
          .every((label) => /^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/i.test(label))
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
