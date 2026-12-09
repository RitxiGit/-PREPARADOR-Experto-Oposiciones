export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedOutcome: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_SECURITY_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated access to user workspace',
    targetPath: '/users/userA',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { auth: null },
  },
  {
    id: 2,
    name: 'Cross-user PII read on /users/userA by userB',
    targetPath: '/users/userA',
    operation: 'get',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { authUid: 'userB' },
  },
  {
    id: 3,
    name: 'Collection list scraping on /users',
    targetPath: '/users',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { authUid: 'userA' },
  },
  {
    id: 4,
    name: 'Unverified email write rejected',
    targetPath: '/users/userA',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { authUid: 'userA', email_verified: false },
  },
  {
    id: 5,
    name: 'Identity spoofing with mismatched ownerId',
    targetPath: '/users/userA/topics/tema-01',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { authUid: 'userA', ownerId: 'userB' },
  },
  {
    id: 6,
    name: 'Shadow / ghost field injection (isAdmin)',
    targetPath: '/users/userA',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { uid: 'userA', isAdmin: true },
  },
  {
    id: 7,
    name: 'Client-forged createdAt timestamp instead of request.time',
    targetPath: '/users/userA',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { uid: 'userA', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 8,
    name: 'Immutable email/uid mutation on update',
    targetPath: '/users/userA',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { email: 'attacker@evil.test' },
  },
  {
    id: 9,
    name: 'Path ID poisoning (>128 chars or invalid chars)',
    targetPath: '/users/userA/topics/bad id with spaces!!!',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { id: 'bad id with spaces!!!' },
  },
  {
    id: 10,
    name: 'Oversized body string (>120000 chars)',
    targetPath: '/users/userA/topics/tema-01',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { bodySize: 150000 },
  },
  {
    id: 11,
    name: 'Cross-user topic list scraping',
    targetPath: '/users/userA/topics',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { authUid: 'userB' },
  },
  {
    id: 12,
    name: 'Orphan topic write without parent user doc',
    targetPath: '/users/userA/topics/tema-99',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: { authUid: 'userA', parentExists: false },
  },
];
