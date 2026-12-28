import { expect, test } from "./fixtures/test";

test.describe("Melhorias e bugs", () => {
  test("reportar, mudar status e excluir o próprio", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/melhorias");
    await expect(page.getByText("Calendário corta no iPhone")).toBeVisible();
    await expect(page.getByRole("button", { name: "Excluir Calendário corta no iPhone" })).toHaveCount(0);

    await page.getByRole("button", { name: "Reportar" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: "Bug" }).click();
    await dialog.getByLabel("Título").fill("Botão salvar não responde");
    await dialog.getByRole("button", { name: "Enviar" }).click();
    await expect(dialog).toBeHidden();
    expect(apiCalls.find((c) => c.method === "POST" && c.pathname === "/feedback")?.body).toMatchObject({ kind: "bug", title: "Botão salvar não responde" });

    const card = page.getByRole("article", { name: "Botão salvar não responde" });
    await card.getByRole("radio", { name: "Em progresso" }).click();
    await expect(page.getByRole("region", { name: "Em progresso" }).getByText("Botão salvar não responde")).toBeVisible();
    await page.screenshot({ path: `test-results/melhorias-${page.viewportSize()?.width}.png`, fullPage: true });

    await page.getByRole("button", { name: "Excluir Botão salvar não responde" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
    await expect(page.getByText("Botão salvar não responde")).toHaveCount(0);
  });
});
