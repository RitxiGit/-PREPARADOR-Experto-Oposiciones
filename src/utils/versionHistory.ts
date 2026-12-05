import type { MnemonicItem, TopicItem, TopicVersion } from '../types';

export function formatExactTimestamp(date: Date = new Date()): string {
  return date.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function parseVersionMeta(
  version: TopicVersion,
  fallbackIndex: number
): { versionNumber: number; originLabel: string } {
  const safeLabel = typeof version?.label === 'string' ? version.label : '';
  const numFromField =
    typeof version?.versionNumber === 'number' && Number.isFinite(version.versionNumber)
      ? version.versionNumber
      : null;

  const numMatch = safeLabel.match(/^v(\d+)\b/i);
  const versionNumber =
    numFromField ?? (numMatch ? parseInt(numMatch[1], 10) : fallbackIndex + 1);

  if (typeof version?.originLabel === 'string' && version.originLabel.trim()) {
    return { versionNumber, originLabel: version.originLabel.trim() };
  }

  const parts = safeLabel.split('·');
  if (parts.length > 1) {
    const rawOrigin = parts.slice(1).join('·').trim();
    const cleaned = rawOrigin.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (cleaned === 'Versión personal') {
      return { versionNumber, originLabel: 'Guardado manual' };
    }
    if (cleaned === 'Folio en Blanco') {
      return { versionNumber, originLabel: 'Borrador Folio en Blanco' };
    }
    return { versionNumber, originLabel: cleaned || 'Guardado manual' };
  }

  return { versionNumber, originLabel: safeLabel.trim() || 'Guardado manual' };
}

export function getNextVersionNumber(versions: TopicVersion[]): number {
  if (!Array.isArray(versions) || versions.length === 0) return 1;
  let maxNum = 0;
  versions.forEach((v, idx) => {
    const { versionNumber } = parseVersionMeta(v, idx);
    if (versionNumber > maxNum) maxNum = versionNumber;
  });
  return maxNum + 1;
}

export function buildTopicVersion(params: {
  versions: TopicVersion[];
  originLabel: string;
  createdAt?: string;
  intro: string;
  body: string;
  conclusion: string;
  mnemonics?: MnemonicItem[];
  idPrefix?: string;
  displayDetail?: string;
}): TopicVersion {
  const nextNum = getNextVersionNumber(params.versions);
  const label = params.displayDetail
    ? `v${nextNum} · ${params.originLabel} (${params.displayDetail})`
    : `v${nextNum} · ${params.originLabel}`;

  return {
    id: `${params.idPrefix ?? 'ver'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    versionNumber: nextNum,
    originLabel: params.originLabel,
    label,
    createdAt: params.createdAt ?? formatExactTimestamp(),
    intro: params.intro ?? '',
    body: params.body ?? '',
    conclusion: params.conclusion ?? '',
    mnemonics: Array.isArray(params.mnemonics) ? params.mnemonics.map((m) => ({ ...m })) : undefined,
  };
}

export function ensureTopicVersions(topic: TopicItem): TopicVersion[] {
  const existing = Array.isArray(topic?.versions)
    ? topic.versions.filter((v): v is TopicVersion => Boolean(v && typeof v === 'object'))
    : [];
  if (existing.length > 0) {
    const mapped = existing.map((v, idx) => {
      const meta = parseVersionMeta(v, idx);
      const safeLabel =
        typeof v.label === 'string' && v.label.trim()
          ? v.label
          : `v${meta.versionNumber} · ${meta.originLabel}`;
      return {
        ...v,
        id: typeof v.id === 'string' && v.id ? v.id : `ver-${topic.id}-${idx + 1}`,
        label: safeLabel,
        createdAt: typeof v.createdAt === 'string' ? v.createdAt : formatExactTimestamp(),
        intro: typeof v.intro === 'string' ? v.intro : '',
        body: typeof v.body === 'string' ? v.body : '',
        conclusion: typeof v.conclusion === 'string' ? v.conclusion : '',
        versionNumber: meta.versionNumber,
        originLabel: meta.originLabel,
        mnemonics: Array.isArray(v.mnemonics)
          ? v.mnemonics.filter((m): m is MnemonicItem => Boolean(m && typeof m === 'object'))
          : undefined,
      };
    });
    return mapped.slice(-2);
  }

  const safeSources = Array.isArray(topic?.sources) ? topic.sources : [];
  const jsonSource = safeSources.find(
    (s) =>
      s &&
      ((typeof s.name === 'string' && s.name.toLowerCase().endsWith('.json')) || s.pages === 'JSON')
  );
  const jsonContentStr = typeof topic?.jsonContent === 'string' ? topic.jsonContent : '';
  const hasJsonOrigin = Boolean(jsonContentStr.trim()) || Boolean(jsonSource);
  const originLabel = hasJsonOrigin ? 'Base JSON' : 'Base inicial';
  const bodyStr = typeof topic?.body === 'string' ? topic.body : '';
  const baseBody = bodyStr.trim() ? bodyStr : jsonContentStr;

  return [
    {
      id: `ver-base-${topic?.id || 'topic'}`,
      versionNumber: 1,
      originLabel,
      label: jsonSource ? `v1 · Base JSON (${jsonSource.name})` : `v1 · ${originLabel}`,
      createdAt: formatExactTimestamp(),
      intro: typeof topic?.intro === 'string' ? topic.intro : '',
      body: baseBody,
      conclusion: typeof topic?.conclusion === 'string' ? topic.conclusion : '',
      mnemonics: Array.isArray(topic?.mnemonics)
        ? topic.mnemonics
            .filter((m): m is MnemonicItem => Boolean(m && typeof m === 'object'))
            .map((m) => ({ ...m }))
        : [],
    },
  ].slice(-2);
}
