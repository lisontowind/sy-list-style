import { ATTR, FORMATS, ORDERED_LIST, formatMarker } from "./formats.js";

const PDF_SCRIPT_ID = "snippetJS-sy-list-style";

// This is used in both the editor and the independent native PDF preview.
export function paintList(list, format, style, keepCircle, measurement, inPdf = false) {
    const labels = [];
    const roman = style === "lower-roman" || style === "upper-roman";
    let width = 0;
    let measuredFont = false;
    for (const child of list.children) {
        if (child.getAttribute("data-type") !== "NodeListItem") continue;
        const action = child.querySelector(":scope > .protyle-action--order");
        if (!action) continue;
        const marker = child.getAttribute("data-marker")?.match(/^(-?\d+)\.$/);
        const number = marker ? Number(marker[1]) : NaN;
        const label = style && style !== "decimal" && Number.isSafeInteger(number)
            ? format(number, style, keepCircle) : null;
        if (label) {
            if (roman && measurement) {
                if (!measuredFont) {
                    const font = action.ownerDocument.defaultView.getComputedStyle(action);
                    measurement.font = `${font.fontStyle} ${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
                    measuredFont = true;
                }
                width = Math.max(width, measurement.measureText(label.text).width);
            } else {
                const units = Array.from(label.text, (character) => /[\u2e80-\u9fff]/u.test(character) ? 1 : 0.6);
                width = Math.max(width, units.reduce((sum, unit) => sum + unit, label.drawCircle ? 0.65 : 0));
            }
        }
        labels.push({ action, label });
    }
    let gutter;
    if (measuredFont) {
        // Leave 4px on each side and give siblings a shared width based on their longest label.
        const size = [24, 34, 44, 58].find((available) => available >= width + 8);
        gutter = size === 34 ? "" : String(size ?? "wide");
    } else {
        gutter = width > 4 ? "wide" : width > 2.1 ? "medium" : "";
    }
    for (const { action, label } of labels) {
        if (label) {
            action.setAttribute("data-sy-list-label", label.text);
            if (inPdf && action.textContent) action.textContent = "";
        }
        else action.removeAttribute("data-sy-list-label");
        action.toggleAttribute("data-sy-list-circle", Boolean(label?.drawCircle));
        action.toggleAttribute("data-sy-list-roman", Boolean(label && roman));
        if (label && gutter) action.setAttribute("data-sy-list-width", gutter);
        else action.removeAttribute("data-sy-list-width");
    }
}

function startPdfLabels(config, format, paint) {
    if (!document.body.matches('[data-export-pdf="true"]')) return;
    const preview = document.getElementById("preview");
    if (!preview) return;
    const measurement = document.createElement("canvas").getContext("2d");
    const update = () => {
        for (const list of preview.querySelectorAll(`${config.list}[${config.attr}]`)) {
            const style = list.getAttribute(config.attr);
            if (config.styles.includes(style)) paint(list, format, style, config.keepCircle, measurement, true);
        }
    };
    new MutationObserver(update).observe(preview, { childList: true, subtree: true });
    update();
}

export class ListDisplay {
    constructor() {
        this.settings = {};
        this.pending = new Set();
        this.frame = null;
        this.measurement = document.createElement("canvas").getContext("2d");
        this.observer = new MutationObserver((changes) => {
            for (const change of changes) {
                if (!(change.target instanceof Element)) continue;
                if (change.target.closest(".protyle-wysiwyg")) {
                    const list = change.target.closest(ORDERED_LIST);
                    if (list) this.schedule(list);
                }
                for (const added of change.addedNodes) {
                    if (added instanceof Element) this.collect(added);
                }
            }
        });
        this.observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: [ATTR, "data-marker", "data-subtype"],
        });
    }

    collect(root) {
        if (root.matches(ORDERED_LIST) && root.closest(".protyle-wysiwyg")) this.schedule(root);
        for (const list of root.querySelectorAll(ORDERED_LIST)) {
            if (list.closest(".protyle-wysiwyg")) this.schedule(list);
        }
    }

    schedule(list) {
        this.pending.add(list);
        if (this.frame !== null) return;
        this.frame = requestAnimationFrame(() => {
            this.frame = null;
            for (const element of this.pending) {
                if (!element.isConnected) continue;
                const style = element.getAttribute(ATTR);
                paintList(element, formatMarker, Object.hasOwn(FORMATS, style) ? style : null,
                    this.settings.keepCircle, this.measurement);
            }
            this.pending.clear();
        });
    }

    configure(settings) {
        this.settings = settings;
        this.collect(document.body);
        document.getElementById(PDF_SCRIPT_ID)?.remove();
        if (!settings.pdf) return;
        const script = document.createElement("script");
        script.id = PDF_SCRIPT_ID;
        const config = { list: ORDERED_LIST, attr: ATTR, styles: Object.keys(FORMATS), keepCircle: settings.keepCircle };
        script.textContent = `(${startPdfLabels.toString()})(${JSON.stringify(config)}, ${formatMarker.toString()}, ${paintList.toString()});`;
        document.head.append(script);
    }

    destroy() {
        this.observer.disconnect();
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        document.getElementById(PDF_SCRIPT_ID)?.remove();
        for (const action of document.querySelectorAll("[data-sy-list-label]")) {
            action.removeAttribute("data-sy-list-label");
            action.removeAttribute("data-sy-list-circle");
            action.removeAttribute("data-sy-list-roman");
            action.removeAttribute("data-sy-list-width");
        }
    }
}
