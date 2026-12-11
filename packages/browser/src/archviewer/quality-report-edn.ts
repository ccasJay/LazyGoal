type EdnValue = string | number | boolean | null | EdnMap | EdnValue[];
export interface EdnMap { readonly [key: string]: EdnValue }

export function ednMap(value: EdnValue | undefined): EdnMap | undefined {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : undefined;
}

// Crapper / Mutator 只写字面量。拒绝标记、带副作用的读取器、复杂键及非报告类型。
export function parseQualityEdn(text: string): EdnMap {
    const tokens = /(?:[\s,]+|;[^\r\n]*|"(?:[^"\\]|\\[\s\S])*"|[\[\]{}]|[^\s,\[\]{}";]+)/gy;
    let next = "";
    let cursor = 0;
    function advance(): void {
        while (cursor < text.length) {
            tokens.lastIndex = cursor;
            const token = tokens.exec(text)?.[0];
            if (token === undefined) throw new Error("Invalid EDN token.");
            cursor += token.length;
            if (!/^[\s,;]/u.test(token)) {
                next = token;
                return;
            }
        }
        next = "";
    }

    function value(depth: number): EdnValue {
        if (depth > 24 || next === "") throw new Error("Invalid EDN nesting.");
        const token = next;
        advance();
        if (token === "[") {
            const items: EdnValue[] = [];
            while (next !== "]") items.push(value(depth + 1));
            advance();
            return items;
        }
        if (token === "{") {
            const entries: Record<string, EdnValue> = Object.create(null);
            while (next !== "}") {
                const key = value(depth + 1);
                if (typeof key !== "string" || Object.hasOwn(entries, key)) {
                    throw new Error("Invalid or duplicate EDN key.");
                }
                entries[key] = value(depth + 1);
            }
            advance();
            return entries;
        }
        if (token.startsWith('"')) return JSON.parse(token) as string;
        if (/^:[\w-][\w./-]*$/u.test(token)) return token.slice(1);
        if (token === "nil") return null;
        if (token === "true" || token === "false") return token === "true";
        if (/^[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?$/u.test(token) && Number.isFinite(Number(token))) {
            return Number(token);
        }
        throw new Error("Unsupported EDN value.");
    }

    advance();
    const report = ednMap(value(0));
    if (report === undefined || next !== "") throw new Error("Expected one EDN report map.");
    return report;
}
