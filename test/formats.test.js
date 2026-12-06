import assert from "node:assert/strict";
import test from "node:test";
import { FORMATS, formatMarker } from "../src/formats.js";

test("formats the original number instead of restarting each sequence at one", () => {
    assert.equal(formatMarker(4, "lower-letter").text, "d.");
    assert.equal(formatMarker(5, "upper-roman").text, "V.");
    assert.equal(formatMarker(19, "parentheses").text, "(19)");
    assert.equal(formatMarker(20, "brackets").text, "[20]");
    assert.equal(FORMATS.parentheses.pattern, "(%n)");
    assert.equal(FORMATS.brackets.pattern, "[%n]");
    assert.equal(formatMarker(11, "chinese").text, "十一.");
    assert.equal(formatMarker(101, "chinese").text, "一百〇一.");
});

test("matches Word's repeated letters and preserves the circled-number cutoff", () => {
    assert.deepEqual([26, 27, 28, 52, 53].map((number) => formatMarker(number, "lower-letter").text),
        ["z.", "aa.", "bb.", "zz.", "aaa."]);
    assert.deepEqual(formatMarker(20, "circle", true), { text: "⑳", drawCircle: false });
    assert.deepEqual(formatMarker(21, "circle", false), { text: "21", drawCircle: false });
    assert.deepEqual(formatMarker(21, "circle", true), { text: "21", drawCircle: true });
});
