import { expect, test } from "./fixtures/test";
import { stubPush } from "./fixtures/push-stub";

test.describe("Agenda", () => {
  test("mostra o calendário, os lembretes e redireciona /lembretes", async ({ authedPage: page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto("/lembretes");
    await expect(page).toHaveURL(/\/agenda$/);
    await expect(page.locator(".orbita-calendar")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Meus lembretes" })).toBeVisible();
    await expect(page.getByText("Pagar o aluguel").first()).toBeVisible();
    expect(errors, `console errors: ${errors.join("\n")}`).toEqual([]);
  });

  test("texto livre preenche o lembrete e criar envia o POST certo", async ({ authedPage: page, apiCalls }) => {
    await stubPush(page);
    await page.goto("/agenda");
    await page.getByRole("button", { name: "Lembrete", exact: true }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Descreva o lembrete").fill("me lembra de pagar o aluguel todo dia 5 às 9h");
    await dialog.getByRole("button", { name: "Preencher" }).click();
    await expect(dialog.getByLabel("Título do lembrete")).toHaveValue("Pagar o aluguel");

    await dialog.getByRole("button", { name: "Criar lembrete" }).click();
    await expect(dialog).toBeHidden();

    const post = apiCalls.find((c) => c.method === "POST" && c.pathname === "/reminders");
    expect(post?.body).toMatchObject({ title: "Pagar o aluguel", kind: "finance", time: "09:00", repeat: "monthly", dayOfMonth: 5 });
    // Criar um lembrete já garante a inscrição de push neste aparelho.
    await expect.poll(() => apiCalls.some((c) => c.method === "POST" && c.pathname === "/push/subscribe")).toBe(true);
  });

  test("ativar notificações e enviar teste", async ({ authedPage: page, apiCalls }) => {
    await stubPush(page);
    await page.goto("/agenda");
    await page.getByRole("button", { name: "Ativar notificações" }).click();
    await expect(page.getByText("Notificações ativas")).toBeVisible();

    const patchMe = apiCalls.find((c) => c.method === "PATCH" && c.pathname === "/me");
    expect(patchMe?.body).toMatchObject({ notificationsEnabled: true });

    await page.getByRole("button", { name: "Enviar teste" }).click();
    await expect.poll(() => apiCalls.some((c) => c.method === "POST" && c.pathname === "/push/test")).toBe(true);
  });

  test("abre na visão Dia; tocar num horário abre lembrete naquela hora", async ({ authedPage: page }) => {
    await page.goto("/agenda");
    await expect(page.getByRole("tab", { name: "Ver dia" })).toHaveAttribute("aria-selected", "true");
    // Amanhã: 10:00 de hoje pode já ter passado (horário passado não cria lembrete).
    await page.getByRole("button", { name: /próximo/i }).click();
    const calendar = page.locator(".orbita-calendar");
    // Duas células por horário: rótulo e faixa — a faixa é a última.
    const slot = calendar.locator('[data-time="10:00:00"]').last();
    await expect(slot).toBeVisible();
    // A coluna do dia fica por cima da faixa (é ela que recebe o toque real):
    // clica pela coordenada, como o dedo do usuário.
    await slot.scrollIntoViewIfNeeded();
    const box = await slot.boundingBox();
    if (!box) throw new Error("faixa das 10:00 sem caixa");
    await page.mouse.click(box.x + box.width / 2, box.y + 6);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Novo lembrete");
    await expect(dialog.getByLabel("Horário do lembrete")).toHaveValue("10:00");
  });

  test("editar lembrete: corrige texto e horário sem mexer no dia", async ({ authedPage: page, apiCalls }) => {
    await stubPush(page);
    await page.goto("/agenda");
    // O calendário carrega depois e empurra a lista: espera para o menu abrir no lugar.
    await expect(page.locator(".orbita-calendar [data-time]").first()).toBeVisible();
    await page.getByRole("button", { name: "Opções do lembrete" }).click();
    await page.getByRole("menuitem", { name: "Editar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Editar lembrete");
    await expect(dialog.getByLabel("Descreva o lembrete")).toHaveCount(0);
    await expect(dialog.getByLabel("Título do lembrete")).toHaveValue("Pagar o aluguel");
    await dialog.getByLabel("Título do lembrete").fill("Pagar o condomínio");
    await dialog.getByLabel("Horário do lembrete").fill("10:30");
    await dialog.getByRole("button", { name: "Salvar lembrete" }).click();
    await expect(dialog).toBeHidden();
    const patches = () => apiCalls.filter((c) => c.method === "PATCH" && c.pathname === "/reminders/rem-1").map((c) => c.body);
    expect(patches()[0]).toEqual({ title: "Pagar o condomínio", kind: "finance", time: "10:30" });

    // Toque na linha também abre; trocar a repetição envia o dia.
    await page.getByRole("button", { name: "Editar Pagar o condomínio" }).click();
    await dialog.getByRole("button", { name: "Todo dia", exact: true }).click();
    await dialog.getByRole("button", { name: "Salvar lembrete" }).click();
    await expect(dialog).toBeHidden();
    expect(patches()[1]).toMatchObject({ repeat: "daily", dayOfMonth: null, date: null });
    // Agora ocorre hoje: dá para editar pelo painel do dia e pelo calendário.
    await page.locator(".orbita-calendar").getByText("Pagar o condomínio").click();
    await expect(dialog.getByLabel("Horário do lembrete")).toHaveValue("10:30");
  });

  test("selecionar lembretes e excluir em lote", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/agenda");
    await page.getByRole("button", { name: "Selecionar" }).click();
    await page.getByRole("button", { name: "Selecionar todos" }).click();
    await page.getByRole("button", { name: "Excluir (1)" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();

    await expect
      .poll(() => apiCalls.find((c) => c.method === "POST" && c.pathname === "/reminders/bulk-delete")?.body)
      .toEqual({ ids: ["rem-1"] });
  });

  test("trocar para Dia mantém o dia escolhido no mês", async ({ authedPage: page }) => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const base = new Date(`${today}T12:00:00Z`);
    const shifted = new Date(base);
    shifted.setUTCDate(base.getUTCDate() + 2);
    if (shifted.getUTCMonth() !== base.getUTCMonth()) shifted.setUTCDate(base.getUTCDate() - 2);
    const target = shifted.toISOString().slice(0, 10);
    const dm = `${target.slice(8, 10)}/${target.slice(5, 7)}`;

    await page.goto("/agenda");
    // Agenda abre no Dia: vai pro Mês pra escolher o dia.
    await page.getByRole("tab", { name: "Ver mês" }).click();
    const calendar = page.locator(".orbita-calendar");
    const cell = calendar.locator(`[data-date="${target}"]`).first();
    const box = await cell.boundingBox();
    if (!box) throw new Error("célula do dia sem caixa");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 6);
    await expect(page.getByRole("heading", { level: 2 }).filter({ hasText: dm })).toBeVisible();

    await page.getByRole("tab", { name: "Ver dia" }).click();
    await expect(calendar.locator(`[data-date="${target}"]`).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 2 }).filter({ hasText: dm })).toBeVisible();
  });
});
