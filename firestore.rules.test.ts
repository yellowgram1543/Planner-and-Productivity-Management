/**
 * Phase 0 Security TDD Specification Tests for Folio Firestore Rules
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules constraints.
 */
export interface AdversarialPayloadCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actorUid: string;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialPayloadCase[] = [
  {
    id: 1,
    name: 'Cross-User Read of Financial Transaction',
    operation: 'get',
    path: '/users/userA/transactions/tx1',
    actorUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User List of Tasks',
    operation: 'list',
    path: '/users/userA/tasks',
    actorUid: 'userB',
    emailVerified: true,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Write Attempt',
    operation: 'create',
    path: '/users/userA/tasks/t1',
    actorUid: 'userA',
    emailVerified: false,
    payload: { userId: 'userA', title: 'Test', dueDate: '2026-12-01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity Spoofing on Task Create',
    operation: 'create',
    path: '/users/userA/tasks/t1',
    actorUid: 'userA',
    emailVerified: true,
    payload: { userId: 'userB', title: 'Spoofed', dueDate: '2026-12-01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection on Create',
    operation: 'create',
    path: '/users/userA/tasks/t1',
    actorUid: 'userA',
    emailVerified: true,
    payload: { userId: 'userA', title: 'Task', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Update Field Injection',
    operation: 'update',
    path: '/users/userA/tasks/t1',
    actorUid: 'userA',
    emailVerified: true,
    payload: { role: 'superadmin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable Field Mutation (userId/createdAt)',
    operation: 'update',
    path: '/users/userA/tasks/t1',
    actorUid: 'userA',
    emailVerified: true,
    payload: { userId: 'userC' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Negative Financial Transaction Amount',
    operation: 'create',
    path: '/users/userA/transactions/tx1',
    actorUid: 'userA',
    emailVerified: true,
    payload: { userId: 'userA', date: '2026-12-01', amount: -500, type: 'expense', category: 'Food' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Zero Financial Transaction Amount',
    operation: 'create',
    path: '/users/userA/transactions/tx2',
    actorUid: 'userA',
    emailVerified: true,
    payload: { userId: 'userA', date: '2026-12-01', amount: 0, type: 'debt_repayment', category: 'Debt' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Invalid Quadrant Enum Value',
    operation: 'create',
    path: '/users/userA/tasks/t2',
    actorUid: 'userA',
    emailVerified: true,
    payload: { userId: 'userA', title: 'Task', quadrant: 'INVALID_QUAD' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized Daily Thoughts DoS Payload',
    operation: 'create',
    path: '/users/userA/dailyEntries/2026-12-01',
    actorUid: 'userA',
    emailVerified: true,
    payload: { userId: 'userA', date: '2026-12-01', thoughts: 'x'.repeat(50000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Client-Spoofed Past Timestamp',
    operation: 'create',
    path: '/users/userA/vocabulary/v1',
    actorUid: 'userA',
    emailVerified: true,
    payload: { userId: 'userA', word: 'Ephemeral', meaning: 'Short-lived', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];
