// 所有业务主键均包含环境和 Goal；SQLite 约束与事务用于仲裁跨进程承接。
export const catalogSchema = `
    CREATE TABLE IF NOT EXISTS catalog_artifacts (
        environmentId TEXT NOT NULL, goalId TEXT NOT NULL, artifactId TEXT NOT NULL,
        description TEXT NOT NULL, publisherId TEXT NOT NULL, delegationId TEXT NOT NULL,
        PRIMARY KEY(environmentId, goalId, artifactId)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS catalog_versions (
        environmentId TEXT NOT NULL, goalId TEXT NOT NULL, artifactId TEXT NOT NULL,
        version INTEGER NOT NULL CHECK(version > 0), repoId TEXT NOT NULL, publisherId TEXT NOT NULL, delegationId TEXT NOT NULL,
        baseCommit TEXT NOT NULL, headCommit TEXT NOT NULL,
        PRIMARY KEY(environmentId, goalId, artifactId, version),
        FOREIGN KEY(environmentId,goalId,artifactId) REFERENCES catalog_artifacts
    ) STRICT;
    CREATE TABLE IF NOT EXISTS catalog_dependencies (
        environmentId TEXT NOT NULL, goalId TEXT NOT NULL, artifactId TEXT NOT NULL,
        version INTEGER NOT NULL, dependencyId TEXT NOT NULL, dependencyVersion INTEGER NOT NULL,
        PRIMARY KEY(environmentId,goalId,artifactId,version,dependencyId),
        FOREIGN KEY(environmentId,goalId,artifactId,version) REFERENCES catalog_versions,
        FOREIGN KEY(environmentId,goalId,dependencyId,dependencyVersion) REFERENCES catalog_versions
    ) STRICT;
    CREATE TABLE IF NOT EXISTS catalog_requests (
        environmentId TEXT NOT NULL, goalId TEXT NOT NULL, requestId TEXT NOT NULL,
        description TEXT NOT NULL, createdBy TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0),
        state TEXT NOT NULL CHECK(state IN ('open','invited','claimed')),
        invitedWorkerId TEXT, ownerId TEXT,
        CHECK ((state='open' AND invitedWorkerId IS NULL AND ownerId IS NULL)
            OR (state='invited' AND invitedWorkerId IS NOT NULL AND ownerId IS NULL)
            OR (state='claimed' AND invitedWorkerId IS NULL AND ownerId IS NOT NULL)),
        PRIMARY KEY(environmentId,goalId,requestId)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS catalog_receipts (
        environmentId TEXT NOT NULL, goalId TEXT NOT NULL, delegationId TEXT NOT NULL,
        operationId TEXT NOT NULL, name TEXT NOT NULL, input TEXT NOT NULL, output TEXT NOT NULL,
        PRIMARY KEY(environmentId,goalId,delegationId,operationId)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS catalog_outbox (
        seq INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, environmentId TEXT NOT NULL,
        goalId TEXT NOT NULL, kind TEXT NOT NULL, subjectId TEXT NOT NULL, version TEXT, targetId TEXT
    ) STRICT;
`;
