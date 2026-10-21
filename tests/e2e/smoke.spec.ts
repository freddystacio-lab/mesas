import { expect, test } from "@playwright/test";

test("la portada carga sin errores de consola", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  expect(errors).toEqual([]);
});
