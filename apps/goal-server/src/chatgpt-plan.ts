import { createHash, createPublicKey, randomBytes, randomUUID, verify } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isRecord } from "../../../packages/contracts/src/index";
import { isSettingsReasoningEffort, resolveLazyGoalHomePaths, type SettingsModel } from "../../../packages/config/src/index";
import { DEFAULT_OPENAI_BASE_URL, readStaticCatalogModels } from "../../../packages/llm-adapters/src/index";

const ISSUER = "https://auth.openai.com";
const SCOPE = "chatgpt.tokens.use.direct";
const DISCOVERY = `${ISSUER}/.well-known/openid-configuration`;
const TOKEN_URL = `${ISSUER}/api/accounts/oauth/token`;
const CALLBACK_PATH = "/auth/callback";
const ATTEMPT_MS = 300_000;
const HTTP_MS = 12_000;

/** 按 sidecar 启动生成，仅供可信的服务与工作进程访问凭据。 */
export const CHATGPT_PLAN_BROKER_ENV = "LAZYGOAL_CHATGPT_PLAN_BROKER";
export const CHATGPT_PLAN_BROKER_SECRET_ENV = "LAZYGOAL_CHATGPT_PLAN_BROKER_SECRET";
export const CHATGPT_PLAN_BROKER_PATH = "/internal/chatgpt-plan/token";

type Registration = {
    clientId: string;
    subject?: string;
    email?: string;
    credentials?: Credentials;
};

type Credentials = {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
};

type PlanModel = Pick<SettingsModel, "id" | "displayName" | "reasoning" | "reasoningEfforts"> & {
    contextWindow: number;
    maxOutputTokens: number;
};
type Phase = "idle" | "pending" | "connected" | "disconnected" | "failed" | "reconnect_required";
type ConnectionView = { status: Phase; email?: string; error?: string };
type Attempt = { timer: NodeJS.Timeout; close: () => void; received: boolean };

class PlanError extends Error {
    constructor(readonly code: string) { super(code); }
}

function opaque(): string { return randomBytes(32).toString("base64url"); }
function requiredString(value: unknown): string {
    if (typeof value !== "string" || value.length === 0) throw new PlanError("chatgpt_invalid_response");
    return value;
}

async function protectedWrite(path: string, value: unknown): Promise<void> {
    const temporary = `${path}.${randomUUID()}.tmp`;
    try {
        await writeFile(temporary, JSON.stringify(value), { mode: 0o600, flag: "wx" });
        await rename(temporary, path);
    } finally {
        await rm(temporary, { force: true });
    }
}

async function readOptional(path: string): Promise<unknown> {
    try { return JSON.parse(await readFile(path, "utf8")) as unknown; }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
        throw error;
    }
}

async function requestJson(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
    const response = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(HTTP_MS) });
    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
        const error = isRecord(body) ? body.error : undefined;
        const code = isRecord(error) ? error.code : error;
        if (code === "unsupported_country_region_territory") {
            throw new PlanError("chatgpt_unsupported_region");
        }
        if (code === "invalid_grant" || code === "chatgpt_reconnect_required") {
            throw new PlanError("chatgpt_reconnect_required");
        }
        throw new PlanError("chatgpt_service_unavailable");
    }
    if (!isRecord(body)) throw new PlanError("chatgpt_invalid_response");
    return body;
}

function tokenRequest(fields: Record<string, string>): Promise<Record<string, unknown>> {
    return requestJson(TOKEN_URL, {
        method: "POST", body: new URLSearchParams({ ...fields, resource: DEFAULT_OPENAI_BASE_URL }),
    });
}

function credentialsFrom(value: Record<string, unknown>, previous?: Credentials): Credentials {
    const scope = value.scope;
    if ((scope === undefined && previous === undefined)
        || (scope !== undefined && (typeof scope !== "string" || !scope.split(/\s+/).includes(SCOPE)))) {
        throw new PlanError("chatgpt_plan_authorization_required");
    }
    if (typeof value.expires_in !== "number" || !Number.isFinite(value.expires_in) || value.expires_in <= 0) {
        throw new PlanError("chatgpt_invalid_response");
    }
    return {
        accessToken: requiredString(value.access_token),
        refreshToken: requiredString(value.refresh_token ?? previous?.refreshToken),
        expiresAt: Date.now() + value.expires_in * 1000,
    };
}

function issuerURL(value: unknown): string {
    const url = new URL(requiredString(value));
    if (url.origin !== ISSUER || url.username || url.password || url.hash) throw new PlanError("chatgpt_invalid_response");
    return url.href;
}

async function identityFrom(token: unknown, clientId: string, nonce: string) {
    const parts = requiredString(token).split(".");
    if (parts.length !== 3) throw new PlanError("chatgpt_invalid_identity");
    const [headerText, payloadText, signature] = parts as [string, string, string];
    const header: unknown = JSON.parse(Buffer.from(headerText, "base64url").toString());
    const claims: unknown = JSON.parse(Buffer.from(payloadText, "base64url").toString());
    if (!isRecord(header) || header.alg !== "RS256" || typeof header.kid !== "string"
        || !isRecord(claims) || claims.iss !== ISSUER || claims.nonce !== nonce
        || typeof claims.exp !== "number" || claims.exp * 1000 <= Date.now()) {
        throw new PlanError("chatgpt_invalid_identity");
    }
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audience.includes(clientId) || ((audience.length > 1 || claims.azp !== undefined) && claims.azp !== clientId)) {
        throw new PlanError("chatgpt_invalid_identity");
    }
    const discovery = await requestJson(DISCOVERY);
    if (discovery.issuer !== ISSUER) throw new PlanError("chatgpt_invalid_identity");
    const keys = (await requestJson(issuerURL(discovery.jwks_uri))).keys;
    const key = Array.isArray(keys) ? keys.find(candidate => isRecord(candidate)
        && candidate.kid === header.kid && candidate.kty === "RSA"
        && (candidate.use === undefined || candidate.use === "sig")
        && (candidate.alg === undefined || candidate.alg === header.alg)) : undefined;
    if (!isRecord(key) || !verify("RSA-SHA256", Buffer.from(`${headerText}.${payloadText}`),
        createPublicKey({ format: "jwk", key }), Buffer.from(signature, "base64url"))) {
        throw new PlanError("chatgpt_invalid_identity");
    }
    return { subject: requiredString(claims.sub), ...(typeof claims.email === "string" ? { email: claims.email } : {}) };
}

function tokenCapacity(value: unknown, minimum: number): number | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum ? value : undefined;
}

async function modelsFrom(accessToken: string): Promise<PlanModel[]> {
    const { models } = await requestJson(`${DEFAULT_OPENAI_BASE_URL}/models`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!Array.isArray(models)) throw new PlanError("chatgpt_invalid_response");
    const catalog = new Map(readStaticCatalogModels("openai").map(model => [model.id, model]));
    const visible = new Map<string, PlanModel>();
    for (const model of models) {
        if (!isRecord(model) || model.visibility !== "list" || typeof model.slug !== "string" || !model.slug.trim()) continue;
        const metadata = catalog.get(model.slug);
        const contextWindow = tokenCapacity(model.context_window, 2) ?? metadata?.contextWindowTokens ?? 128_000;
        const maxOutput = tokenCapacity(model.max_output_tokens, 1) ?? metadata?.maxOutputTokens ?? 4_096;
        const efforts = Array.isArray(model.supported_reasoning_levels)
            ? [...new Set(model.supported_reasoning_levels
                .map(level => isRecord(level) ? level.effort : undefined)
                .filter(isSettingsReasoningEffort))]
            : undefined;
        const reasoning = efforts !== undefined && efforts.length > 0 ? true : metadata?.reasoning;
        visible.set(model.slug, {
            id: model.slug,
            displayName: typeof model.display_name === "string" && model.display_name.trim() ? model.display_name : model.slug,
            contextWindow,
            maxOutputTokens: Math.min(maxOutput, contextWindow - 1),
            ...(reasoning === undefined ? {} : { reasoning }),
            ...(efforts === undefined ? {} : { reasoningEfforts: efforts }),
        });
    }
    if (visible.size === 0) throw new PlanError("chatgpt_no_models");
    return [...visible.values()];
}

async function revoke(registration: Registration): Promise<boolean> {
    if (registration.credentials === undefined) return true;
    try {
        const endpoint = issuerURL((await requestJson(DISCOVERY)).revocation_endpoint);
        const response = await fetch(endpoint, {
            method: "POST", redirect: "error", signal: AbortSignal.timeout(HTTP_MS),
            body: new URLSearchParams({ token: registration.credentials.refreshToken,
                token_type_hint: "refresh_token", client_id: registration.clientId }),
        });
        return response.ok;
    } catch { return false; }
}

function readRegistration(value: unknown): Registration | undefined {
    if (value === undefined) return undefined;
    if (!isRecord(value)) throw new PlanError("chatgpt_invalid_registration");
    const clientId = requiredString(value.clientId);
    const saved = value.credentials;
    let credentials: Credentials | undefined;
    if (saved !== undefined) {
        if (!isRecord(saved) || typeof saved.expiresAt !== "number" || !Number.isFinite(saved.expiresAt)) {
            throw new PlanError("chatgpt_invalid_registration");
        }
        credentials = { accessToken: requiredString(saved.accessToken),
            refreshToken: requiredString(saved.refreshToken), expiresAt: saved.expiresAt };
    }
    return {
        clientId,
        ...(typeof value.subject === "string" ? { subject: value.subject } : {}),
        ...(typeof value.email === "string" ? { email: value.email } : {}),
        ...(credentials === undefined ? {} : { credentials }),
    };
}

/**
 * 拥有 Desktop 的 ChatGPT OAuth 尝试、保护凭据及进程内串行刷新。
 * @example
 * ```ts
 * const plan = new ChatGPTPlan(env, publishModels);
 * const url = await plan.start();
 * ```
 */
export class ChatGPTPlan {
    private readonly directory: string;
    private readonly profileFile: string;
    private attempt: Attempt | undefined;
    private failure: string | undefined;
    private refreshBlocked = false;
    private closed = false;
    private queue: Promise<unknown> = Promise.resolve();

    /** 发布或撤下已授权连接使用的模型目录。 */
    constructor(env: NodeJS.ProcessEnv, private readonly publishModels: (models?: readonly PlanModel[]) => Promise<void>) {
        this.directory = join(resolveLazyGoalHomePaths(env).homeDirectory, "chatgpt-plan");
        this.profileFile = join(this.directory, "credential.json");
    }

    private run<T>(operation: () => Promise<T>): Promise<T> {
        const next = this.queue.then(operation);
        this.queue = next.catch(() => undefined);
        return next;
    }

    private async registration(): Promise<Registration | undefined> {
        return readRegistration(await readOptional(this.profileFile));
    }

    private async hostId(): Promise<string> {
        await mkdir(this.directory, { recursive: true, mode: 0o700 });
        const file = join(this.directory, "host.json");
        const saved = await readOptional(file);
        if (typeof saved === "string" && saved.startsWith("urn:uuid:")) return saved;
        const id = `urn:uuid:${randomUUID()}`;
        await protectedWrite(file, id);
        return id;
    }

    /** 返回无凭据的连接状态。 */
    async status(): Promise<ConnectionView> {
        const saved = await this.registration();
        const email = saved?.email;
        const status: Phase = this.attempt !== undefined ? "pending"
            : this.refreshBlocked ? "reconnect_required"
            : saved?.credentials !== undefined ? "connected"
            : this.failure !== undefined && this.failure !== "chatgpt_revocation_unconfirmed" ? "failed"
            : saved === undefined ? "idle" : "disconnected";
        return { status, ...(email === undefined ? {} : { email }), ...(this.failure === undefined ? {} : { error: this.failure }) };
    }

    /** 启动回环回调并返回本次浏览器授权 URL；已有尝试继续等待。 */
    async start(): Promise<URL> {
        return this.run(async () => {
            if (this.closed || this.attempt !== undefined) throw new PlanError("chatgpt_sign_in_pending");
            this.failure = undefined;
            const existing = await this.registration();
            const hostId = await this.hostId();
            const state = opaque(), nonce = opaque(), verifier = opaque();
            let redirectURI = "";
            const server = createServer((request, response) => {
                response.setHeader("Cache-Control", "no-store");
                response.setHeader("Content-Security-Policy", "default-src 'none'");
                const callback = new URL(request.url ?? "/", "http://127.0.0.1");
                if (request.method !== "GET" || callback.pathname !== CALLBACK_PATH
                    || callback.searchParams.get("state") !== state || this.attempt === undefined || this.attempt.received) {
                    response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" }).end("Invalid ChatGPT authorization callback.");
                    return;
                }
                const attempt = this.attempt;
                attempt.received = true;
                clearTimeout(attempt.timer);
                server.close();
                void this.run(async () => {
                    try {
                        if (this.attempt !== attempt || this.closed) return;
                        await this.completeAuthorization(callback, existing, verifier, redirectURI, nonce, attempt);
                        response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" }).end("Connected. Return to LazyGoal.");
                    } catch (error) {
                        if (this.attempt === attempt) this.failure = planErrorCode(error);
                        response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" }).end("Could not connect. Return to LazyGoal for details.");
                    } finally {
                        if (this.attempt === attempt) this.attempt = undefined;
                        if (!response.writableEnded) response.end();
                    }
                });
            });
            server.requestTimeout = HTTP_MS;
            await new Promise<void>((resolve, reject) => {
                server.once("error", reject);
                server.listen(0, "127.0.0.1", resolve);
            });
            const address = server.address();
            if (address === null || typeof address === "string") { server.close(); throw new PlanError("chatgpt_callback_unavailable"); }
            redirectURI = `http://127.0.0.1:${address.port}${CALLBACK_PATH}`;
            const timer = setTimeout(() => {
                this.cancel();
                this.failure = "chatgpt_sign_in_expired";
            }, ATTEMPT_MS);
            timer.unref();
            this.attempt = { timer, received: false, close: () => { server.close(); server.closeAllConnections(); } };
            const authorization = new URL(`${ISSUER}/api/accounts/authorize`);
            const params = {
                client_id: existing?.clientId ?? "dynamic_agent_client",
                ...(existing === undefined ? { agent_name_hint: "LazyGoal" }
                    : existing.email === undefined ? {} : { login_hint: existing.email }),
                ext_agent_host_id: hostId, response_type: "code", redirect_uri: redirectURI, resource: DEFAULT_OPENAI_BASE_URL,
                scope: `openid profile email offline_access resource.invoke ${SCOPE}`,
                state, nonce, code_challenge_method: "S256",
                code_challenge: createHash("sha256").update(verifier).digest("base64url"),
            };
            authorization.search = new URLSearchParams(params).toString();
            return authorization;
        });
    }

    private async completeAuthorization(callback: URL, existing: Registration | undefined,
        verifier: string, redirectURI: string, nonce: string, attempt: Attempt): Promise<void> {
        if (callback.searchParams.has("error")) throw new PlanError("chatgpt_authorization_denied");
        const returnedId = callback.searchParams.get("client_id") ?? undefined;
        const clientId = existing?.clientId ?? requiredString(returnedId);
        if (clientId === "dynamic_agent_client" || (returnedId !== undefined && returnedId !== clientId)) {
            throw new PlanError("chatgpt_invalid_identity");
        }
        const code = requiredString(callback.searchParams.get("code"));
        if (existing === undefined) await protectedWrite(this.profileFile, { clientId });
        const result = await tokenRequest({ grant_type: "authorization_code", client_id: clientId,
            code, redirect_uri: redirectURI, code_verifier: verifier });
        const identity = await identityFrom(result.id_token, clientId, nonce);
        if (existing?.subject !== undefined && existing.subject !== identity.subject) {
            throw new PlanError("chatgpt_account_mismatch");
        }
        const credentials = credentialsFrom(result);
        const models = await modelsFrom(credentials.accessToken);
        if (this.closed || this.attempt !== attempt) throw new PlanError("chatgpt_sign_in_canceled");
        await protectedWrite(this.profileFile, { clientId, ...identity, credentials });
        try {
            await this.publishModels(models);
        } catch (error) {
            await protectedWrite(this.profileFile, existing ?? { clientId, ...identity });
            await revoke({ clientId, credentials });
            throw error;
        }
        this.refreshBlocked = false;
    }

    /** 结束未收到回调的尝试。 */
    cancel(): void {
        if (this.attempt === undefined) return;
        const attempt = this.attempt;
        this.attempt = undefined;
        clearTimeout(attempt.timer);
        attempt.close();
    }

    /** 清理本地令牌、撤下模型和尝试远端吊销。 */
    async disconnect(): Promise<ConnectionView> {
        this.cancel();
        return this.run(async () => {
            const saved = await this.registration();
            await this.publishModels();
            if (saved !== undefined) {
                const { credentials, ...registration } = saved;
                await protectedWrite(this.profileFile, registration);
            }
            this.refreshBlocked = false;
            this.failure = undefined;
            if (saved !== undefined && !await revoke(saved)) this.failure = "chatgpt_revocation_unconfirmed";
            return this.status();
        });
    }

    /** 刷新已授权账户的目录。读取失败时保留上次成功发布的目录。 */
    async refreshModels(): Promise<ConnectionView> {
        return this.run(async () => {
            if (this.attempt !== undefined) throw new PlanError("chatgpt_sign_in_pending");
            await this.publishModels(await modelsFrom(await this.readAccessToken()));
            return this.status();
        });
    }

    /** 返回有效访问令牌；刷新先持久化，再让等待中的模型调用继续。 */
    accessToken(): Promise<string> {
        return this.run(() => this.readAccessToken());
    }

    private async readAccessToken(): Promise<string> {
        const saved = await this.registration();
        if (this.closed || saved?.credentials === undefined || this.refreshBlocked) {
            throw new PlanError("chatgpt_reconnect_required");
        }
        if (saved.credentials.expiresAt > Date.now() + 60_000) return saved.credentials.accessToken;
        try {
            const tokens = await tokenRequest({ grant_type: "refresh_token",
                refresh_token: saved.credentials.refreshToken, client_id: saved.clientId });
            const credentials = credentialsFrom(tokens, saved.credentials);
            await protectedWrite(this.profileFile, { ...saved, credentials });
            return credentials.accessToken;
        } catch (error) {
            if (planErrorCode(error) === "chatgpt_reconnect_required" || planErrorCode(error) === "chatgpt_plan_authorization_required") {
                this.refreshBlocked = true;
            }
            throw error;
        }
    }

    /** 清理监听器并等待正在结算的操作。 */
    async close(): Promise<void> {
        this.closed = true;
        this.cancel();
        await this.queue;
    }
}

/** 传给桌面界面的无凭据错误码。 */
export function planErrorCode(error: unknown): string {
    return error instanceof PlanError ? error.code : "chatgpt_connection_failed";
}

/** 工作进程经独立凭据向宿主索取一次访问令牌。 */
export async function requestChatGPTPlanToken(env: NodeJS.ProcessEnv): Promise<string> {
    const origin = new URL(env[CHATGPT_PLAN_BROKER_ENV] ?? "http://127.0.0.1");
    const secret = env[CHATGPT_PLAN_BROKER_SECRET_ENV];
    if (origin.protocol !== "http:" || origin.hostname !== "127.0.0.1" || !origin.port || !secret) {
        throw new PlanError("chatgpt_reconnect_required");
    }
    const result = await requestJson(new URL(CHATGPT_PLAN_BROKER_PATH, origin).href, {
        method: "POST", headers: { Authorization: `Bearer ${secret}` },
    });
    return requiredString(result.accessToken);
}
