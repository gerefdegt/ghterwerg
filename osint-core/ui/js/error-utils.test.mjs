import assert from "node:assert/strict";
import test from "node:test";
import { toUserMessage } from "./error-utils.js";

test("foreign file shows rust message when rejected", () => {
  const err = new Error("Файл не является проектом OSINT Graph Studio или создан в несовместимой версии.");
  assert.equal(
    toUserMessage(err, "fallback"),
    "Файл не является проектом OSINT Graph Studio или создан в несовместимой версии.",
  );
});

test("tampered file shows rust message when rejected", () => {
  const err = new Error("Файл повреждён или был изменён. Открытие невозможно.");
  assert.equal(
    toUserMessage(err, "fallback"),
    "Файл повреждён или был изменён. Открытие невозможно.",
  );
});

test("empty rejection falls back to generic toast message", () => {
  assert.equal(toUserMessage("", "Ошибка открытия: {err}"), "Ошибка открытия: {err}");
});
