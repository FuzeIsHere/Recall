import { auth } from "../config/firebase";
import { getNote } from "./notes.service";

const API_URL = import.meta.env.PROD
  ? "/api"
  : import.meta.env.VITE_SEARCH_API_URL;
const DEFAULT_TIMEOUT_MS = 2500;

export function extractTiptapText(node) {
    if (!node) return "";

    if (typeof node === "string") {
        const trimmed = node.trim();
        if (!trimmed.startsWith("{")) return trimmed;
        try {
            return extractTiptapText(JSON.parse(trimmed));
        } catch {
            return trimmed;
        }
    }

    if (typeof node !== "object") return "";

    const pieces = [];
    if (node.type === "text" && typeof node.text === "string") {
        pieces.push(node.text);
    }

    if (Array.isArray(node.content)) {
        for (const child of node.content) {
            const extracted = extractTiptapText(child);
            if (extracted.trim()) pieces.push(extracted);
        }
    }

    return pieces.join(" ");
}

function extractText(note) {
    const title = String(note?.title ?? "");
    const body = extractTiptapText(note?.content) || note.preview;
    return { title, plain: `${body}`.trim() };
}

export function lexicalSearchNotes(notes = [], { query, categoryId, scope } = {}) {
    const terms = String(query || "")
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (!terms.length) return [];

    return notes
        .filter((note) => {
            if (!note) return false;
            if (scope === "category" && categoryId && note.categoryId !== categoryId) {
                return false;
            }
            return true;
        })
        .map((note) => {
            const { title, plain } = extractText(note);
            const tLower = title.toLowerCase();
            const pLower = plain.toLowerCase();

            let score = 0;
            for (const term of terms) {
                if (tLower.includes(term)) score += 3;
                if (pLower.includes(term)) score += 1;
            }
            return { note, score };
        })
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 20)
        .map((entry) => entry.note);
}

export const semanticSearch = async ({ query, categoryId, scope, timeoutMs } = {}) => {
    if (!query) return [];

    const user = auth.currentUser;
    if (!user) {
        throw new Error("User is not authenticated");
    }

    const token = await user.getIdToken();
    const controller = new AbortController();
    const timer = timeoutMs
        ? setTimeout(() => controller.abort(), timeoutMs)
        : null;

    try {
        const response = await fetch(`${API_URL}/search`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${token}`
            },
            body: JSON.stringify({
                query,
                categoryId,
                scope
            }),
            signal: controller.signal
        });

        if (!response.ok) {
            const err = new Error("Search request failed");
            err.status = response.status;
            throw err;
        }

        const { noteIds = [] } = await response.json();
        const notes = await Promise.all(noteIds.map((id) => getNote(id)));
        return notes.filter(Boolean);
    } finally {
        if (timer) clearTimeout(timer);
    }
};

export const searchNotesWithFallback = async ({
    query,
    categoryId,
    scope,
    cachedNotes = [],
    timeoutMs = DEFAULT_TIMEOUT_MS,
}) => {
    if (!query?.trim()) {
        return { notes: [], mode: "empty", warming: false };
    }

    if(!cachedNotes) cachedNotes = useNotesStore(state => state.notes)
    const fallbackNotes = lexicalSearchNotes(cachedNotes, { query, categoryId, scope });

    try {
        const notes = await semanticSearch({ query, categoryId, scope, timeoutMs });
        return { notes, mode: "semantic", warming: false };
    } catch (err) {
        const status = err?.status;
        const isColdOrTimeout =
            err?.name === "AbortError" ||
            status === 502 ||
            status === 503 ||
            status === 504 ||
            err instanceof TypeError;

        return {
            notes: fallbackNotes,
            mode: "lexical",
            warming: Boolean(isColdOrTimeout),
            error: err?.message || "Semantic search unavailable",
        };
    }
};