# Folio Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Owner Isolation**: Every personal record resides under `/users/{userId}/...`. No authenticated user can read, list, create, update, or delete another user's profile, tasks, habits, transactions, debts, journals, mood, vocabulary, or reviews.
2. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`.
3. **Immutable Ownership & Timestamps**: `userId`/`uid` and `createdAt` cannot be modified after creation. All `createdAt` / `updatedAt` timestamps must match `request.time`.
4. **Financial Integrity**: `Transaction.amount` must be a positive number (`> 0` and `<= 1000000000`). `DebtAccount.openingBalance` must be `>= 0`.
5. **Path ID Hardening**: Single-document operations validate document IDs against `^[a-zA-Z0-9_\-]+$` and `<= 128` characters.
6. **Strict Schema Enforcement**: Every collection enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `isValid[Entity](incoming())` + `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get(/users/userA/transactions/tx1)`.
2. **Cross-User List**: User B attempts `list(/users/userA/tasks)`.
3. **Unverified Email Write**: User A with `email_verified: false` attempts to create a task under `/users/userA/tasks/t1`.
4. **Identity Spoofing on Create**: User A writes `/users/userA/tasks/t1` with `{ userId: "userB", ... }`.
5. **Shadow Field Injection on Create**: User A writes `/users/userA/tasks/t1` with an extra `{ isAdmin: true }` field.
6. **Shadow Update / Field Escalation**: User A updates `/users/userA/tasks/t1` adding `{ role: "admin" }`.
7. **Immutable Field Mutation**: User A updates `/users/userA/tasks/t1` modifying `createdAt` or `userId`.
8. **Negative Financial Amount**: User A creates `/users/userA/transactions/tx1` with `{ amount: -500, type: "expense" }`.
9. **Zero Financial Amount**: User A creates `/users/userA/transactions/tx2` with `{ amount: 0, type: "debt_repayment" }`.
10. **Invalid Enum Injection**: User A creates `/users/userA/tasks/t2` with `{ quadrant: "INVALID_QUAD" }`.
11. **Oversized String DoS**: User A writes `/users/userA/dailyEntries/2026-12-01` with `thoughts` length 50,000 characters.
12. **Client-Spoofed Timestamp**: User A creates `/users/userA/vocabulary/v1` with `createdAt` set to a past client timestamp instead of `request.time`.
