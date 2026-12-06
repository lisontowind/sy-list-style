import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { FORMATS, readFormat } from "./formats.js";

const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const PART = "word/numbering.xml";
const INPUT = "document.html";
const OUTPUT = "document.docx";
const INLINE_TAGS = new Map([["strong", "strong"], ["em", "em"], ["s", "s"], ["u", "u"], ["code", "code"],
    ["mark", "mark"], ["sub", "sub"], ["sup", "sup"], ["kbd", "kbd"]]);

export function prepareWordHtml(html, owner = document) {
    const template = owner.createElement("template");
    template.innerHTML = html;
    for (const span of template.content.querySelectorAll("span[data-type]")) {
        const tags = span.dataset.type.split(/\s+/u).map((type) => INLINE_TAGS.get(type)).filter(Boolean);
        if (!tags.length) continue;
        let content = span;
        for (const tag of tags) {
            const nested = owner.createElement(tag);
            nested.append(...content.childNodes);
            content.append(nested);
            content = nested;
        }
        span.removeAttribute("data-type");
    }
    const lists = Array.from(template.content.querySelectorAll("ol"), (list) => {
        const start = Number(list.getAttribute("start") ?? 1);
        return { list, start: Number.isSafeInteger(start) ? start : 1, style: readFormat(list) };
    });
    const occupied = new Set(lists.map(({ start }) => start));
    const assignments = new Map();
    let next = 100000;
    for (const { list, start, style } of lists) {
        if (!style || style === "decimal") continue;
        while (occupied.has(next)) next++;
        // Pandoc writes each distinct start to its Word numbering instance.
        // This preserves list identity through conversion without inserting text.
        list.setAttribute("start", String(next));
        assignments.set(next, { start, style });
        next++;
    }
    return { template, assignments };
}

function children(element, name) {
    return Array.from(element.children).filter((child) => child.namespaceURI === WORD_NS && child.localName === name);
}

function value(element, name = "val") {
    return element?.getAttributeNS(WORD_NS, name);
}

function setValue(element, newValue, name = "val") {
    element.setAttributeNS(WORD_NS, `w:${name}`, String(newValue));
}

export function applyWordNumbering(bytes, assignments, { DOMParser: Parser, XMLSerializer: Serializer } = window) {
    if (assignments.size === 0) return bytes;
    const files = unzipSync(bytes);
    if (!files[PART]) throw new Error("Word numbering.xml is missing.");
    const xml = new Parser().parseFromString(strFromU8(files[PART]), "application/xml");
    const root = xml.documentElement;
    if (root.namespaceURI !== WORD_NS || root.localName !== "numbering") {
        throw new Error("Invalid Word numbering.xml.");
    }

    const abstractNumbers = new Map(children(root, "abstractNum").map((node) => [value(node, "abstractNumId"), node]));
    const instances = children(root, "num");
    const references = new Map();
    let nextId = 0;
    for (const id of abstractNumbers.keys()) nextId = Math.max(nextId, Number(id) + 1);
    for (const instance of instances) {
        const id = value(children(instance, "abstractNumId")[0]);
        references.set(id, (references.get(id) ?? 0) + 1);
    }

    const applied = new Set();
    for (const instance of instances) {
        const overrides = children(instance, "lvlOverride").flatMap((level) => children(level, "startOverride"));
        const marker = overrides.map((node) => Number(value(node))).find((start) => assignments.has(start));
        if (marker === undefined) continue;
        if (applied.has(marker) || overrides.some((node) => Number(value(node)) !== marker)) {
            throw new Error(`Unexpected Word numbering instance for ${marker}.`);
        }
        const assignment = assignments.get(marker);
        const style = FORMATS[assignment.style];
        const reference = children(instance, "abstractNumId")[0];
        const id = value(reference);
        let definition = abstractNumbers.get(id);
        if (!definition || !style) throw new Error(`Word numbering definition ${id} is missing.`);
        if (references.get(id) > 1) {
            definition = definition.cloneNode(true);
            setValue(definition, nextId, "abstractNumId");
            setValue(reference, nextId++);
            root.insertBefore(definition, instances[0]);
        }
        for (const level of children(definition, "lvl")) {
            const offset = Number(value(level, "ilvl")) + 1;
            const start = children(level, "start")[0];
            const format = children(level, "numFmt")[0];
            const label = children(level, "lvlText")[0];
            if (!start || !format || !label) throw new Error(`Incomplete Word numbering definition ${id}.`);
            setValue(start, assignment.start);
            setValue(format, style.word);
            setValue(label, style.pattern.replace("%n", `%${offset}`));
        }
        for (const override of overrides) setValue(override, assignment.start);
        applied.add(marker);
    }
    if (applied.size !== assignments.size) throw new Error("Word export could not identify every styled list.");
    files[PART] = strToU8(new Serializer().serializeToString(xml));
    return zipSync(files, { level: 6 });
}

function referenceDoc(config, pandoc) {
    const params = config.export?.pandocParams ?? "";
    const custom = params.match(/(?:^|\s)--reference-doc(?:\s+|=)(?:"([^"]+)"|'([^']+)'|([^\s]+))/u);
    if (custom) return custom[1] ?? custom[2] ?? custom[3];
    const installDir = pandoc.match(/^(.*[\\/]resources)[\\/]pandoc[\\/]bin[\\/]pandoc\.exe$/iu);
    return installDir ? `${installDir[1]}/pandoc-resources/pandoc-template.docx` : undefined;
}

async function putTempFile(path, file, filename) {
    const data = new FormData();
    data.append("path", path);
    data.append("file", file, filename);
    const response = await fetch("/api/file/putFile", { method: "POST", body: data });
    const result = await response.json();
    if (!response.ok || result.code !== 0) throw new Error(result.msg || "Could not save Word export input.");
}

async function collectImages(fragment, path) {
    const collected = new Map();
    for (const image of fragment.querySelectorAll("img[src]")) {
        const source = image.getAttribute("src");
        if (!URL.canParse(source, window.location.origin)) continue;
        const url = new URL(source, window.location.origin);
        if (url.origin !== window.location.origin || !/^\/(?:assets|emojis)\//u.test(url.pathname)) continue;
        if (!collected.has(source)) {
            const response = await fetch(url);
            if (!response.ok) continue;
            const file = await response.blob();
            const extension = url.pathname.match(/\.[a-z\d]{1,8}$/iu)?.[0] ?? "";
            const filename = `image-${collected.size}${extension}`;
            await putTempFile(`${path}/${filename}`, file, filename);
            collected.set(source, filename);
        }
        image.setAttribute("src", collected.get(source));
    }
}

async function getOutput(path) {
    const response = await fetch("/api/file/getFile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
    });
    if (!response.ok || response.headers.get("Content-Type")?.includes("application/json")) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.msg || "Could not read the exported Word file.");
    }
    return new Uint8Array(await response.arrayBuffer());
}

export async function exportWord(id, api, config) {
    const [pandoc, info, result] = await Promise.all([
        api("/api/setting/getPandocBin", {}),
        api("/api/block/getBlockInfo", { id }),
        api("/api/export/preview", { id }),
    ]);
    const name = info?.rootTitle || id;
    if (typeof result?.html !== "string") throw new Error("SiYuan did not return an export document.");
    const dir = `sy-list-style-${crypto.randomUUID()}`;
    const temp = `/temp/convert/pandoc/${dir}`;
    let bytes;
    try {
        const prepared = prepareWordHtml(result.html);
        await collectImages(prepared.template.content, temp);
        const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${prepared.template.innerHTML}</body></html>`;
        await putTempFile(`${temp}/${INPUT}`, new Blob([html], { type: "text/html; charset=utf-8" }), INPUT);
        const args = ["-f", "html+tex_math_dollars", "-t", "docx", "--resource-path", "."];
        const template = referenceDoc(config, pandoc);
        if (template) args.push("--reference-doc", template);
        args.push("-o", OUTPUT, INPUT);
        await api("/api/convert/pandoc", { dir, args });
        bytes = applyWordNumbering(await getOutput(`${temp}/${OUTPUT}`), prepared.assignments);
    } finally {
        await api("/api/file/removeFile", { path: temp }).catch((error) => {
            console.warn("sy-list-style could not remove temporary Word export files", error);
        });
    }
    const filename = `${name.replace(/[<>:"/\\|?*\u0000-\u001f]/gu, "_")}.docx`;
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}
