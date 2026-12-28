import { expect, test } from "./fixtures/test";

test.describe("Metas", () => {
  test("lista mostra tipo, resultado esperado e progresso", async ({ authedPage: page }) => {
    await page.goto("/metas");
    await expect(page.getByRole("button", { name: "Alcançar inglês B1" })).toBeVisible();
    await expect(page.getByText("Conversar 30 min sem travar")).toBeVisible();
    await expect(page.getByRole("button", { name: "Lista: 1 de 3 feitos" })).toBeVisible();
    await expect(page.getByRole("article", { name: "Alcançar inglês B1" }).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "33");
  });

  test("criar meta com prazo e checklist envia horizonte, tipo e itens", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/metas");
    await page.getByRole("button", { name: "Nova meta" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome da meta").fill("Correr 10 km");
    await dialog.getByRole("button", { name: "Saúde" }).click();
    await dialog.getByRole("button", { name: "3 meses", exact: true }).click();
    await dialog.getByLabel("Resultado esperado").fill("10 km abaixo de 60 min");
    await dialog.getByLabel("Checklist inicial").fill("Correr 3 km\nCorrer 5 km");
    await dialog.getByRole("button", { name: "Criar meta" }).click();
    await expect(dialog).toBeHidden();

    const post = apiCalls.find((c) => c.method === "POST" && c.pathname === "/objectives");
    expect(post?.body).toMatchObject({ title: "Correr 10 km", horizon: "short", area: "health", metric: "checklist", target: null, icon: "health_and_safety", expectedResult: "10 km abaixo de 60 min", milestones: ["Correr 3 km", "Correr 5 km"] });
    await expect(page.getByRole("button", { name: "Correr 10 km" })).toBeVisible();
  });

  test("marcar item no detalhe atualiza o progresso", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/metas");
    await page.getByRole("button", { name: "Alcançar inglês B1" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("checkbox", { name: "20 aulas de conversação" }).click();
    await expect
      .poll(() => apiCalls.some((c) => c.method === "PATCH" && c.pathname === "/objectives/obj-1/milestones/ms-2"))
      .toBe(true);
    await expect(dialog.getByText("67%")).toBeVisible();
  });

  test("checklist abre no próprio card", async ({ authedPage: page }) => {
    await page.goto("/metas");
    const card = page.getByRole("article", { name: "Alcançar inglês B1" });
    await card.getByRole("button", { name: "Lista: 1 de 3 feitos" }).click();
    await card.getByRole("checkbox", { name: "Simulado B1" }).click();
    await expect(card.getByRole("button", { name: "Lista: 2 de 3 feitos" })).toBeVisible();
    await card.getByLabel("Novo item").fill("Ver uma série sem legenda");
    await card.getByRole("button", { name: "Adicionar item" }).click();
    await expect(card.getByRole("button", { name: "Lista: 2 de 4 feitos" })).toBeVisible();
  });

  test("meta de dinheiro mostra quanto guardar e registra valor com data", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/metas");
    const card = page.getByRole("article", { name: "Juntar 50k" });
    await expect(card.getByText(/Guarde R\$ [\d.,]+ por dia/)).toBeVisible();
    await card.getByRole("button", { name: "+ Registrar" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Quantidade").fill("125000");
    await expect(dialog.getByLabel("Quantidade")).toHaveValue("1.250,00");
    await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await expect(dialog).toBeHidden();
    const post = apiCalls.find((c) => c.method === "POST" && c.pathname === "/objectives/obj-2/entries");
    expect(post?.body).toMatchObject({ amount: 125000, day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    await expect(card.getByText("R$ 1.250", { exact: true })).toBeVisible();

    await card.getByRole("button", { name: "Histórico" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Excluir registro/ }).click();
    await expect(page.getByRole("dialog").getByText("Nenhum registro ainda.")).toBeVisible();
  });

  test("painel completo sem rolagem horizontal em celular, tablet e desktop", async ({ authedPage: page }) => {
    for (const width of [360, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/metas");
      for (const name of ["Revisão da semana", "Constância"]) await expect(page.getByRole("region", { name })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Progresso geral × ritmo ideal" })).toBeVisible();
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll("main *")]
          .filter((el) => !el.closest(".overflow-x-auto, .sr-only") && el.getBoundingClientRect().right > window.innerWidth + 1)
          .map((el) => el.className)
          .slice(0, 5),
      );
      expect(await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth])).toEqual([width, width]);
      expect(overflow, `largura ${width}`).toEqual([]);
      await page.screenshot({ path: `test-results/metas-${width}.png`, fullPage: true });
    }
  });
});
