import type { ListItem } from "./api";

/** Limite de itens por meta (o mesmo do back). */
export const MAX_ITEMS = 200;
export const MAX_TITLE = 120;

/** Só http(s): nada de javascript:, file: etc. "" = endereço inválido. */
export function safeUrl(text: string): string {
  try {
    const u = new URL(/^www\./i.test(text) ? `https://${text}` : text);
    return /^https?:$/.test(u.protocol) && u.href.length <= 2000 ? u.href : "";
  } catch {
    return "";
  }
}

/** Campo de link: aceita "teste.com" sem o https://. "" = endereço inválido. */
export function toLink(text: string): string {
  const t = text.trim();
  const url = safeUrl(/^[a-z][a-z\d+.-]*:\/\//i.test(t) ? t : `https://${t}`);
  if (!url) return "";
  const { hostname, username } = new URL(url);
  return !/\s/.test(t) && !username && /[^.]\.[^.]/.test(hostname) ? url : "";
}

/** Campo de página: vazio ou zero = nenhuma. */
export const parsePage = (text: string): number | null => Number(text) || null;

export const pageError = (page: number | null, pages: number | null) =>
  page && pages && page > pages ? `Esse livro tem ${pages} páginas.` : null;

export const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Sem nome, usa o fim do endereço: ".../como-aprender-ingles" → "Como aprender ingles". */
export function nameFromUrl(url: string): string {
  let last = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
  try {
    last = decodeURIComponent(last);
  } catch {
    // Endereço mal codificado: fica como está.
  }
  const words = last
    .replace(/\.\w{2,5}$/, "")
    .replace(/[-_+]+/g, " ")
    .replace(/ [0-9a-f]{8,}$/i, "")
    .trim();
  return words.includes(" ") ? words[0].toUpperCase() + words.slice(1) : hostOf(url);
}

/** Texto colado → itens, um por linha. O que vem antes do link vira o nome; linha sem link é só nome. */
export function parseItems(text: string): ListItem[] {
  const noBullet = (s: string) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "");
  return text.split(/\n+/).flatMap((line) => {
    const found: ListItem[] = [];
    let from = 0;
    for (const m of line.matchAll(/(?:https?:\/\/|www\.)\S+/gi)) {
      const url = safeUrl(m[0].replace(/[.,;>\]]+$/, ""));
      const name = noBullet(line.slice(from, m.index))
        .replace(/[\s:|–—\-(<[]+$/, "")
        .trim();
      from = m.index + m[0].length;
      if (url) found.push({ url, title: (name || nameFromUrl(url)).slice(0, MAX_TITLE) });
    }
    const only = noBullet(line).trim();
    return found.length || !only ? found : [{ url: null, title: only.slice(0, MAX_TITLE) }];
  });
}

/** Separa o que é novo do que já está na lista (mesmo link, ou mesmo nome sem link). */
export function newItems(existing: ListItem[], found: ListItem[]): { fresh: ListItem[]; repeated: number } {
  const key = (i: ListItem) => i.url ?? i.title.toLowerCase();
  const have = new Set(existing.map(key));
  const fresh = found.filter((i) => !have.has(key(i)) && have.add(key(i)));
  return { fresh, repeated: found.length - fresh.length };
}

export const freshItems = (existing: ListItem[], text: string) => newItems(existing, parseItems(text));
