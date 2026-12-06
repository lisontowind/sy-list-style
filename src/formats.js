export const ATTR = "custom-sy-list-style";
export const ORDERED_LIST = '[data-type="NodeList"][data-subtype="o"]';

export const FORMATS = {
    decimal: { example: "1. 2.", word: "decimal", pattern: "%n." },
    "lower-letter": { example: "a. b.", word: "lowerLetter", pattern: "%n." },
    "upper-letter": { example: "A. B.", word: "upperLetter", pattern: "%n." },
    "lower-roman": { example: "i. ii.", word: "lowerRoman", pattern: "%n." },
    "upper-roman": { example: "I. II.", word: "upperRoman", pattern: "%n." },
    parentheses: { example: "(1) (2)", word: "decimal", pattern: "(%n)" },
    brackets: { example: "[1] [2]", word: "decimal", pattern: "[%n]" },
    chinese: { example: "一. 二.", word: "chineseCountingThousand", pattern: "%n." },
    circle: { example: "① ②", word: "decimalEnclosedCircle", pattern: "%n" },
};

export function readFormat(list) {
    const key = list.getAttribute(ATTR);
    return Object.hasOwn(FORMATS, key) ? key : null;
}

// Also serialized into the native PDF preview, so this function has no imports.
export function formatMarker(number, style, keepCircle) {
    const value = String(number);
    let text = `${value}.`;
    let drawCircle = false;
    if (style === "parentheses") text = `(${value})`;
    if (style === "brackets") text = `[${value}]`;
    if (style === "circle") {
        text = number >= 1 && number <= 20 ? String.fromCodePoint(0x245f + number) : value;
        drawCircle = number > 20 && keepCircle;
    }
    if (number > 0 && (style === "lower-letter" || style === "upper-letter")) {
        const repetitions = Math.floor((number - 1) / 26) + 1;
        const base = style === "lower-letter" ? 97 : 65;
        const letter = String.fromCharCode(base + ((number - 1) % 26));
        text = repetitions <= 64 ? `${letter.repeat(repetitions)}.` : `${letter.repeat(64)}…`;
    }
    if (number > 0 && number < 4000 && (style === "lower-roman" || style === "upper-roman")) {
        const thousands = ["", "M", "MM", "MMM"];
        const hundreds = ["", "C", "CC", "CCC", "CD", "D", "DC", "DCC", "DCCC", "CM"];
        const tens = ["", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"];
        const ones = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
        const roman = thousands[Math.floor(number / 1000)] + hundreds[Math.floor(number / 100) % 10]
            + tens[Math.floor(number / 10) % 10] + ones[number % 10];
        text = `${style === "lower-roman" ? roman.toLowerCase() : roman}.`;
    }
    if (number > 0 && number <= 999999 && style === "chinese") {
        const digits = "〇一二三四五六七八九";
        const units = ["", "十", "百", "千", "万", "十"];
        let chinese = "";
        let zero = false;
        for (const [index, digit] of Array.from(value, Number).entries()) {
            const place = value.length - index - 1;
            if (digit === 0) {
                zero = chinese.length > 0;
            } else {
                if (zero) chinese += digits[0];
                if (digit !== 1 || place !== 1 || chinese) chinese += digits[digit];
                chinese += units[place];
                zero = false;
            }
            if (place === 4 && value.length === 6 && digit === 0) chinese += "万";
        }
        text = `${chinese}.`;
    }
    return { text, drawCircle };
}
