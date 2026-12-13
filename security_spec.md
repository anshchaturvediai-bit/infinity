# INFINITY Security Specification

## Data Invariants
1. User profiles (`/users/{userId}`) are strictly readable and writable only by the owning authenticated user (`request.auth.uid == userId`).
2. Workspaces (`/workspaces/{workspaceId}`) are strictly scoped to `ownerId == request.auth.uid` on both single reads and list queries.
3. Boards (`/boards/{boardId}`) allow read access to their owner, explicit collaborators, or authenticated users when `shareMode` is `'view'` or `'edit'`.
4. All board subcollections (`elements`, `moodItems`, `collections`, `comments`, `versions`, `collaborators`) enforce the Master Gate pattern via `get(/databases/$(database)/documents/boards/$(boardId))` to verify parent board permissions synchronously.
5. Immutable ownership and temporal fields (`ownerId`, `createdAt`, `updatedAt == request.time`, `id == pathVariable`) are enforced on every write alongside strict `keys().hasAll(...)` / `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)` checks.
