// Minimal Nakama Runtime type definitions
// Source: https://github.com/heroiclabs/nakama/tree/master/runtime
// Embedded locally because nakama-runtime is not on npm registry

declare namespace nkruntime {
  export interface Context {
    readonly env: { [key: string]: string };
    readonly executionMode: string;
    readonly headers: { [key: string]: string[] };
    readonly lang: string;
    readonly matchId: string;
    readonly matchLabel: string;
    readonly matchNode: string;
    readonly matchTick: number;
    readonly node: string;
    readonly queryParams: { [key: string]: string };
    readonly sessionExpiry: number;
    readonly userId: string;
    readonly userIpAddress: string;
    readonly username: string;
    readonly vars: { [key: string]: string };
    readonly version: string;
    readonly clientIp: string;
    readonly clientPort: string;
  }

  export interface Logger {
    debug(format: string, ...params: any[]): void;
    error(format: string, ...params: any[]): void;
    info(format: string, ...params: any[]): void;
    warn(format: string, ...params: any[]): void;
    withField(key: string, value: string): Logger;
    withFields(pair: { [key: string]: string }): Logger;
  }

  export interface Presence {
    readonly node: string;
    readonly sessionId: string;
    readonly userId: string;
    readonly username: string;
    readonly status: string;
    readonly reason: number;
  }

  export interface MatchMessage {
    readonly opCode: number;
    readonly data: Uint8Array;
    readonly sender: Presence;
    readonly persistent: boolean;
    readonly receiveTimeMs: number;
  }

  export interface MatchDispatcher {
    broadcastMessage(opCode: number, data: string | null, presences: Presence[] | null, sender: Presence | null, reliable?: boolean): void;
    matchKick(presences: Presence[]): void;
    matchLabelUpdate(label: string): void;
  }

  export interface MatchmakerResult {
    readonly properties: { [key: string]: string | number };
    readonly presence: Presence;
    readonly party_id?: string;
    readonly match_id?: string;
  }

  export type MatchInitFunction<T = any> = (ctx: Context, logger: Logger, nk: Nakama, params: { [key: string]: string }) => { state: T; tickRate: number; label: string };
  export type MatchJoinAttemptFunction<T = any> = (ctx: Context, logger: Logger, nk: Nakama, dispatcher: MatchDispatcher, tick: number, state: T, presence: Presence, metadata: { [key: string]: any }) => { state: T; accept: boolean; rejectMessage?: string } | null;
  export type MatchJoinFunction<T = any> = (ctx: Context, logger: Logger, nk: Nakama, dispatcher: MatchDispatcher, tick: number, state: T, presences: Presence[]) => { state: T } | null;
  export type MatchLeaveFunction<T = any> = (ctx: Context, logger: Logger, nk: Nakama, dispatcher: MatchDispatcher, tick: number, state: T, presences: Presence[]) => { state: T } | null;
  export type MatchLoopFunction<T = any> = (ctx: Context, logger: Logger, nk: Nakama, dispatcher: MatchDispatcher, tick: number, state: T, messages: MatchMessage[]) => { state: T } | null;
  export type MatchTerminateFunction<T = any> = (ctx: Context, logger: Logger, nk: Nakama, dispatcher: MatchDispatcher, tick: number, state: T, graceSeconds: number) => { state: T } | null;
  export type MatchSignalFunction<T = any> = (ctx: Context, logger: Logger, nk: Nakama, dispatcher: MatchDispatcher, tick: number, state: T, data: string) => { state: T; data?: string } | null;
  export type MatchmakerMatchedFunction = (ctx: Context, logger: Logger, nk: Nakama, matches: MatchmakerResult[]) => string | void;
  export type RpcFunction = (ctx: Context, logger: Logger, nk: Nakama, payload: string) => string;

  export interface StorageObject {
    collection: string;
    key: string;
    userId?: string;
    value: string;
    version?: string;
    permissionRead?: number;
    permissionWrite?: number;
  }

  export interface StorageReadRequest {
    collection: string;
    key: string;
    userId: string;
  }

  export interface LeaderboardRecord {
    leaderboardId: string;
    ownerId: string;
    username: string;
    score: number;
    subscore: number;
    numScore: number;
    maxNumScore: number;
    metadata: unknown;
    createTime?: number;
    updateTime?: number;
    expiryTime?: number;
    rank: number;
  }

  export interface LeaderboardRecordList {
    records?: LeaderboardRecord[];
    ownerRecords?: LeaderboardRecord[];
    nextCursor?: string;
    prevCursor?: string;
  }

  export interface Nakama {
    // Utility
    binaryToString(data: Uint8Array): string;
    stringToBinary(str: string): Uint8Array;
    uuidv4(): string;

    // Storage
    storageRead(reads: StorageReadRequest[]): StorageObject[];
    storageWrite(writes: StorageObject[]): void;
    storageDelete(deletes: StorageReadRequest[]): void;

    // Leaderboard
    leaderboardCreate(id: string, authoritative: boolean, sortOrder: string, operator: string, resetSchedule?: string, metadata?: boolean): void;
    leaderboardRecordWrite(id: string, ownerId: string, username: string, score: number, subscore: number, metadata: object): LeaderboardRecord;
    leaderboardRecordsList(id: string, ownerIds: string[], limit: number, cursor?: string, expiry?: number): LeaderboardRecordList;

    // Match
    matchCreate(module: string, params?: { [key: string]: string }): string;
    matchGet(id: string): Match | null;
    matchList(limit: number, authoritative?: boolean, label?: string, minSize?: number, maxSize?: number, query?: string): Match[];

    // Account
    accountGetId(userId: string): Account;
    accountsGetId(userIds: string[]): Account[];

    // Notifications
    notificationSend(userId: string, subject: string, content: { [key: string]: any }, code: number, senderId?: string, persistent?: boolean): void;

    // RPC
    localcacheGet(key: string): string;
    localcachePut(key: string, value: string, ttl: number): void;
    localcacheDelete(key: string): void;
  }

  export interface Match {
    matchId: string;
    authoritative: boolean;
    label: string;
    size: number;
    tickRate: number;
    handlerName: string;
  }

  export interface Account {
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    langTag: string;
    location: string;
    timezone: string;
    metadata: string;
    wallet: string;
    email: string;
    devices: { [key: string]: string }[];
    customId: string;
    verifyTime: number;
    disableTime: number;
    createTime: number;
    updateTime: number;
    online: boolean;
  }

  export interface MatchHandler<T = any> {
    matchInit: MatchInitFunction<T>;
    matchJoinAttempt: MatchJoinAttemptFunction<T>;
    matchJoin: MatchJoinFunction<T>;
    matchLeave: MatchLeaveFunction<T>;
    matchLoop: MatchLoopFunction<T>;
    matchTerminate: MatchTerminateFunction<T>;
    matchSignal: MatchSignalFunction<T>;
  }

  export interface Initializer {
    registerMatch<T = any>(name: string, handler: MatchHandler<T>): void;
    registerRpc(id: string, fn: RpcFunction): void;
    registerMatchmakerMatched(fn: MatchmakerMatchedFunction): void;
    registerBeforeRt(id: string, fn: any): void;
    registerAfterRt(id: string, fn: any): void;
  }
}
