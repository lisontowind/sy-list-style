import { Plugin, Setting, fetchSyncPost, showMessage } from "siyuan";
import { ATTR, FORMATS, ORDERED_LIST, readFormat } from "./formats.js";
import { ListDisplay } from "./display.js";
import { exportWord } from "./word.js";

const STORE = "settings.json";
const DEFAULTS = { pdf: false, word: false, keepCircle: false };
const BLOCK_ITEM = '[data-type="NodeListItem"]';

async function api(route, payload) {
    const result = await fetchSyncPost(route, payload);
    if (result.code !== 0) throw new Error(result.msg || route);
    return result.data;
}

function containingList(block) {
    if (block.getAttribute("data-type") === "NodeList") return block.matches(ORDERED_LIST) ? block : null;
    const list = block.closest(BLOCK_ITEM)?.parentElement;
    return list?.matches(ORDERED_LIST) ? list : null;
}

export function selectedList(blocks) {
    if (!blocks.length) return null;
    const list = containingList(blocks[0]);
    if (!list || !blocks.every((block) => containingList(block) === list)) return null;
    return list;
}

function errorText(error) {
    return String(error?.message || error).replace(/[&<>]/gu, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[character]);
}

export default class OrderedListNumbering extends Plugin {
    settings = { ...DEFAULTS };
    savingStyles = new Set();
    exporting = false;
    active = false;

    async onload() {
        this.active = true;
        this.display = new ListDisplay();
        this.eventBus.on("click-blockicon", this.onBlockMenu);
        this.eventBus.on("click-editortitleicon", this.onDocumentMenu);
        this.initSettings();
        try {
            const stored = await this.loadData(STORE);
            if (!this.active) return;
            this.settings = Object.fromEntries(Object.keys(DEFAULTS).map((key) => [key, stored?.[key] === true]));
        } catch (error) {
            if (this.active) this.report(this.i18n.storageError, error);
        }
        if (this.active) this.display.configure(this.settings);
    }

    onunload() {
        this.active = false;
        this.eventBus.off("click-blockicon", this.onBlockMenu);
        this.eventBus.off("click-editortitleicon", this.onDocumentMenu);
        this.display?.destroy();
    }

    report(label, error) {
        console.error(this.name, error);
        showMessage(`${label} ${errorText(error)}`, 6000, "error");
    }

    initSettings() {
        const keys = Object.keys(DEFAULTS);
        const inputs = new Map(keys.map((key) => [key, document.createElement("input")]));
        this.setting = new Setting({
            confirmCallback: async () => {
                const next = Object.fromEntries(keys.map((key) => [key, inputs.get(key).checked]));
                try {
                    await this.saveData(STORE, next);
                    if (!this.active) return;
                    this.settings = next;
                    this.display.configure(next);
                } catch (error) {
                    if (this.active) this.report(this.i18n.storageError, error);
                }
            },
        });
        for (const key of keys) {
            this.setting.addItem({
                title: this.i18n[key],
                description: this.i18n[`${key}Hint`],
                createActionElement: () => {
                    const input = inputs.get(key);
                    input.type = "checkbox";
                    input.className = "b3-switch";
                    input.checked = this.settings[key];
                    input.setAttribute("aria-label", this.i18n[key]);
                    return input;
                },
            });
        }
    }

    onBlockMenu = ({ detail }) => {
        if (detail.protyle?.wysiwyg?.element?.dataset.readonly === "true") return;
        const list = selectedList(detail.blockElements);
        const id = list?.getAttribute("data-node-id");
        if (!id) return;
        const selected = readFormat(list);
        const options = Object.entries(FORMATS).map(([style, { example }]) => this.styleOption(id, style, example, selected));
        options.push(this.styleOption(id, null, this.i18n.reset, selected));
        detail.menu.addItem({ label: this.i18n.numberStyle, icon: "iconOrderedList", type: "submenu", submenu: options });
    };

    styleOption(id, style, label, selected) {
        return {
            label,
            checked: selected === style,
            click: () => void this.setStyle(id, style),
        };
    }

    async setStyle(id, style) {
        if (this.savingStyles.has(id)) return;
        this.savingStyles.add(id);
        try {
            await api("/api/attr/setBlockAttrs", { id, attrs: { [ATTR]: style } });
            if (!this.active) return;
            for (const list of document.querySelectorAll(`${ORDERED_LIST}[data-node-id="${CSS.escape(id)}"]`)) {
                if (style) list.setAttribute(ATTR, style);
                else list.removeAttribute(ATTR);
            }
        } catch (error) {
            if (this.active) this.report(this.i18n.styleError, error);
        } finally {
            this.savingStyles.delete(id);
        }
    }

    onDocumentMenu = ({ detail }) => {
        const id = detail.protyle?.block?.rootID ?? detail.data?.id;
        if (!this.settings.word || !id) return;
        detail.menu.addItem({
            label: this.i18n.exportWord,
            icon: "iconDownload",
            disabled: this.exporting,
            click: () => void this.downloadWord(id),
        });
    };

    async downloadWord(id) {
        if (this.exporting) return;
        this.exporting = true;
        showMessage(this.i18n.exporting, 3000);
        try {
            await exportWord(id, api, window.siyuan.config);
        } catch (error) {
            if (this.active) this.report(this.i18n.exportError, error);
        } finally {
            this.exporting = false;
        }
    }
}
