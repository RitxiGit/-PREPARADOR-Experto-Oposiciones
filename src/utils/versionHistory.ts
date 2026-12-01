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
  const numFromField =
    typeof version.versionNumber === 'number' && Number.isFinite(version.versionNumber)
      ? version.versionNumber
      : null;

  const numMatch = version.label.match(/^v(\d+)\b/i);
  const versionNumber =
    numFromField ?? (numMatch ? parseInt(numMatch[1], 10) : fallbackIndex + 1);

  if (version.originLabel && version.originLabel.trim()) {
    return { versionNumber, originLabel: version.originLabel.trim() };
  }

  const parts = version.label.split('·');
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

  return { versionNumber, originLabel: version.label.trim() || 'Guardado manual' };
}

export function getNextVersionNumber(versions: TopicVersion[]): number {
  if (versions.length === 0) return 1;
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
    intro: params.intro,
    body: params.body,
    conclusion: params.conclusion,
    mnemonics: params.mnemonics ? params.mnemonics.map((m) => ({ ...m })) : undefined,
  };
}

export function ensureTopicVersions(topic: TopicItem): TopicVersion[] {
  const existing = Array.isArray(topic.versions) ? topic.versions : [];
  if (existing.length > 0) {
    return existing.map((v, idx) => {
      const meta = parseVersionMeta(v, idx);
      return {
        ...v,
        versionNumber: meta.versionNumber,
        originLabel: meta.originLabel,
      };
    });
  }

  const jsonSource = topic.sources.find(
    (s) => s.name.toLowerCase().endsWith('.json') || s.pages === 'JSON'
  );
  const hasJsonOrigin = Boolean(topic.jsonContent?.trim()) || Boolean(jsonSource);
  const originLabel = hasJsonOrigin ? 'Base JSON' : 'Base inicial';
  const baseBody = topic.body?.trim() ? topic.body : topic.jsonContent ?? '';

  return [
    {
      id: `ver-base-${topic.id}`,
      versionNumber: 1,
      originLabel,
      label: jsonSource ? `v1 · Base JSON (${jsonSource.name})` : `v1 · ${originLabel}`,
      createdAt: formatExactTimestamp(),
      intro: topic.intro ?? '',
      body: baseBody,
      conclusion: topic.conclusion ?? '',
      mnemonics: topic.mnemonics?.map((m) => ({ ...m })) ?? [],
    },
  ];
}
