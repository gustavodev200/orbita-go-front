import { readFileSync } from "node:fs";

import { expect, test } from "./fixtures/test";

test.describe("Metas", () => {
  test("lista mostra tipo, resultado esperado e progresso", async ({ authedPage: page }) => {
    await page.goto("/metas");
    await expect(page.getByRole("link", { name: "Alcançar inglês B1", exact: true })).toBeVisible();
    await expect(page.getByText("Conversar 30 min sem travar")).toBeVisible();
    await expect(page.getByRole("link", { name: "Lista: 1 de 3 feitos" })).toBeVisible();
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
    expect(post?.body).toMatchObject({ title: "Correr 10 km", horizon: "short", area: "health", metric: "checklist", target: null, icon: "health_and_safety", expectedResult: "10 km abaixo de 60 min", kind: "sum", marks: [] });
    const items = apiCalls.find((c) => c.method === "POST" && c.pathname.endsWith("/milestones/batch"));
    expect(items?.body).toEqual({ items: [{ title: "Correr 3 km", url: null }, { title: "Correr 5 km", url: null }] });
    await expect(page.getByRole("link", { name: "Correr 10 km", exact: true })).toBeVisible();
  });

  test("lista abre a página da meta; voltar mantém a lista como estava", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/metas");
    await page.getByRole("button", { name: "Pessoal", exact: true }).click();
    const card = page.getByRole("article", { name: "Alcançar inglês B1" });
    await card.getByRole("link", { name: "Lista: 1 de 3 feitos" }).click();
    await expect(page).toHaveURL(/\/metas\/obj-1$/);
    await expect(page.getByRole("heading", { name: "Alcançar inglês B1" })).toBeVisible();
    const path = page.getByRole("navigation", { name: "Caminho" });
    await expect(path.locator("[aria-current=page]")).toHaveText("Alcançar inglês B1");

    await page.getByRole("checkbox", { name: "20 aulas de conversação" }).click();
    await expect.poll(() => apiCalls.some((c) => c.method === "PATCH" && c.pathname === "/objectives/obj-1/milestones/ms-2")).toBe(true);
    await expect(page.getByText("67%")).toBeVisible();
    await page.getByLabel("Novo item", { exact: true }).fill("Ver uma série sem legenda");
    await page.getByRole("button", { name: "Adicionar item" }).click();
    await expect(page.getByText("Ver uma série sem legenda")).toBeVisible();

    await page.getByRole("link", { name: "Voltar para metas" }).click();
    await expect(card.getByRole("link", { name: "Lista: 2 de 4 feitos" })).toBeInViewport();
    await expect(page.getByRole("article")).toHaveCount(1); // filtro "Pessoal" continua

    await card.getByRole("link", { name: "Alcançar inglês B1", exact: true }).click();
    await path.getByRole("link", { name: "Metas" }).click();
    await expect(card).toBeInViewport();
  });

  test("livros: salva a página em que parou e mostra no card", async ({ authedPage: page, apiCalls }, info) => {
    await page.goto("/metas");
    await page.getByRole("button", { name: "Nova meta" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome da meta").fill("Ler 2 livros");
    await dialog.getByRole("button", { name: "Livros", exact: true }).click();
    await dialog.getByLabel("Checklist inicial").fill("Nada Pode Me Ferir\nArrume a Sua Cama");
    await dialog.getByRole("button", { name: "Criar meta" }).click();
    await expect(dialog).toBeHidden();
    expect(apiCalls.find((c) => c.method === "POST" && c.pathname === "/objectives")?.body).toMatchObject({ area: "reading", icon: "menu_book" });

    const card = page.getByRole("article", { name: "Ler 2 livros" });
    await card.getByRole("link", { name: /^Lista:/ }).click();
    const field = page.getByLabel("Página em que parei: Nada Pode Me Ferir");
    await field.fill("45");
    await field.press("Enter");
    await expect(page.getByText("Página salva")).toBeVisible();
    expect(apiCalls.findLast((c) => c.method === "PATCH")?.body).toEqual({ page: 45 });

    await page.getByRole("button", { name: "Editar item Nada Pode Me Ferir" }).click();
    await dialog.getByLabel("Total de páginas").fill("40");
    await expect(dialog.getByText("Esse livro tem 40 páginas.")).toBeVisible();
    await dialog.getByLabel("Total de páginas").fill("320");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("de 320")).toBeVisible();
    await expect(field).toHaveValue("45");
    await page.screenshot({ path: `test-results/livros-${info.project.name}.png`, fullPage: true });

    await page.getByRole("link", { name: "Voltar para metas" }).click();
    await expect(card.getByText("pág. 45")).toBeVisible();
    await card.screenshot({ path: `test-results/livros-card-${info.project.name}.png` });
  });

  test("lista: nome próprio que abre o link", async ({ authedPage: page }) => {
    await page.goto("/metas/obj-1");
    await page.getByLabel("Novo item", { exact: true }).fill("teste");
    await page.getByLabel("Link do novo item").fill("isso não é link");
    await page.getByRole("button", { name: "Adicionar item" }).click();
    await expect(page.getByText("Esse link não parece válido. Ex.: teste.com")).toBeVisible();
    await page.getByLabel("Link do novo item").fill("test.com");
    await page.getByRole("button", { name: "Adicionar item" }).click();
    const link = page.getByRole("link", { name: "teste", exact: true });
    await expect(link).toHaveAttribute("href", "https://test.com/");
    await expect(link).toHaveAttribute("target", "_blank");

    await page.getByRole("button", { name: "Editar item Simulado B1" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Página em que parei")).toHaveCount(0);
    await dialog.getByLabel("Link do item").fill("www.exemplo.com/simulado");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("link", { name: "Simulado B1", exact: true })).toHaveAttribute("href", "https://www.exemplo.com/simulado");
  });

  test("página da meta: recarrega, registra, edita, exclui e avisa quando não existe", async ({ authedPage: page }) => {
    await page.goto("/metas/obj-2");
    await expect(page.getByRole("heading", { name: "Juntar 50k" })).toBeVisible();
    const dialog = page.getByRole("dialog");
    await page.getByRole("button", { name: "Registrar", exact: true }).click();
    await dialog.getByLabel("Quantidade").fill("125000");
    await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("R$ 1.250 de R$ 50.000")).toBeVisible();

    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await dialog.getByLabel("Nome da meta").fill("Juntar 60k");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("heading", { name: "Juntar 60k" })).toBeVisible();

    await page.getByRole("button", { name: "Excluir", exact: true }).click();
    await dialog.getByRole("button", { name: "Excluir" }).click();
    await expect(page).toHaveURL(/\/metas$/);
    await expect(page.getByRole("article")).toHaveCount(2);

    await page.goto("/metas/nao-existe");
    await expect(page.getByText("Meta não encontrada")).toBeVisible();
    await page.getByRole("button", { name: "Ver metas" }).click();
    await expect(page).toHaveURL(/\/metas$/);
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
    await page.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(card.getByText("R$ 0", { exact: true })).toBeVisible();
  });

  test("dias: data já contada sugere 0 e pede só o tempo; definir total corrige", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/metas");
    const card = page.getByRole("article", { name: "Estudar inglês 80 dias" });
    await expect(card.getByText("Próximo marco: 20 dias")).toBeVisible();
    await expect(card.getByText("Tempo: 1 h 3 min")).toBeVisible();
    await card.getByRole("button", { name: "+ Registrar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Quantidade")).toHaveValue("0");
    const submit = dialog.getByRole("button", { name: "Registrar", exact: true });
    await expect(submit).toBeDisabled();
    await dialog.getByLabel("Horas").fill("1");
    await dialog.getByLabel("Minutos").fill("30");
    await submit.click();
    await expect(dialog).toBeHidden();
    const posts = () => apiCalls.filter((c) => c.method === "POST" && c.pathname === "/objectives/obj-3/entries").map((c) => c.body);
    expect(posts()[0]).toMatchObject({ amount: 0, minutes: 90 });

    await card.getByRole("button", { name: "+ Registrar" }).click();
    await dialog.getByRole("radio", { name: "Definir total" }).click();
    await dialog.getByLabel("Quantidade").fill("20");
    await submit.click();
    await expect(page.getByText('Marco batido: 20 dias em "Estudar inglês 80 dias"')).toBeVisible();
    expect(posts()[1]).toMatchObject({ amount: 19 });
  });

  test("valor atual com marcos sugeridos", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/metas");
    await page.getByRole("button", { name: "Nova meta" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome da meta").fill("MRR de 10 mil");
    await dialog.getByRole("button", { name: "Finanças" }).click();
    await dialog.getByLabel("Alvo da meta").fill("1000000");
    await dialog.getByRole("radio", { name: "Valor atual" }).click();
    await dialog.getByRole("button", { name: "Sugerir" }).click();
    await expect(dialog.getByLabel("Marcos")).toHaveValue("1000; 3000; 6000");
    await dialog.getByRole("button", { name: "1 ano", exact: true }).click();
    await dialog.getByRole("button", { name: "Criar meta" }).click();
    await expect(dialog).toBeHidden();
    expect(apiCalls.find((c) => c.method === "POST" && c.pathname === "/objectives")?.body).toMatchObject({ metric: "money", kind: "level", target: 1000000, marks: [100000, 300000, 600000] });
    await page.getByRole("article", { name: "MRR de 10 mil" }).getByRole("button", { name: "+ Registrar" }).click();
    await expect(dialog.getByText("Valor atual", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("radio")).toHaveCount(0);
  });

  test("hoje, tabela e links na lista", async ({ authedPage: page }) => {
    await page.goto("/metas");
    const hoje = page.getByRole("region", { name: "Hoje" });
    await expect(hoje.getByText(/R\$ [\d.]+ neste mês/)).toBeVisible();
    await hoje.getByRole("button", { name: "Registrar: Juntar 50k" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Fechar" }).click();

    const card = page.getByRole("article", { name: "Juntar 50k" });
    await card.getByRole("link", { name: "+ Criar lista" }).click();
    await page.getByLabel("Novo item", { exact: true }).fill("Planilha: https://exemplo.com/planilha\nAbrir conta");
    await page.getByRole("button", { name: "Adicionar item" }).click();
    await expect(page.getByRole("link", { name: "Planilha" })).toHaveAttribute("href", "https://exemplo.com/planilha");
    await expect(page.getByText("2 itens guardados")).toBeVisible();
    await page.getByRole("link", { name: "Voltar para metas" }).click();

    await page.getByRole("button", { name: "Ver como tabela" }).click();
    await expect(page.getByRole("row", { name: /Juntar 50k/ })).toContainText("R$ 50.000");
    await expect(card).toBeHidden();
  });

  test("timer: estuda, finaliza e registra a sessão na meta", async ({ authedPage: page, apiCalls }) => {
    await page.clock.install();
    await page.goto("/metas");
    const timer = page.getByRole("region", { name: "Timer de estudo" });
    await timer.getByRole("combobox", { name: "Meta do timer" }).click();
    await page.getByRole("option", { name: "Estudar inglês 80 dias" }).click();
    await timer.getByRole("button", { name: "Iniciar" }).click();
    await expect(timer.getByText("Estudando", { exact: true })).toBeVisible();
    await page.clock.fastForward("30:00");
    await expect(timer.getByRole("timer")).toContainText("00:30:0");
    await timer.getByRole("button", { name: "Finalizar" }).click();
    await expect(timer.getByText("30 min esperando registro")).toBeVisible();
    await timer.getByRole("button", { name: "Registrar" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/Sessão de 30 min/)).toBeVisible();
    await expect(dialog.getByLabel("Minutos")).toHaveValue("30");
    await dialog.getByRole("button", { name: "Registrar", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(timer.getByRole("list", { name: "Sessões para registrar" })).toBeHidden();
    await expect.poll(() => (apiCalls.filter((c) => c.method === "PUT" && c.pathname === "/study-timer").at(-1)?.body as { sessions: unknown[] }).sessions).toEqual([]);
  });

  test("backup: baixa e restaura com confirmação", async ({ authedPage: page, apiCalls }) => {
    await page.goto("/metas");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Baixar backup" }).click();
    const path = await (await download).path();
    const input = page.getByLabel("Arquivo de backup");
    await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
    await expect(page.getByText("Esse arquivo não é um backup de metas.")).toBeVisible();
    await input.setInputFiles({ name: "metas.json", mimeType: "application/json", buffer: readFileSync(path) });
    await page.getByRole("dialog").getByRole("button", { name: "Restaurar" }).click();
    await expect(page.getByText("Backup restaurado")).toBeVisible();
    expect(apiCalls.find((c) => c.pathname === "/objectives/restore")?.body).toMatchObject({ mode: "replace", objectives: [{ id: "obj-1" }, { id: "obj-2" }, { id: "obj-3" }] });
  });

  test("cards do mesmo tamanho; menu edita e exclui", async ({ authedPage: page, apiCalls }) => {
    const mobile = page.viewportSize()!.width < 768;
    await page.goto("/metas");
    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(3);
    const heights = async () => new Set(await cards.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height))));
    if (!mobile) await expect.poll(async () => (await heights()).size).toBe(1);

    await page.getByRole("button", { name: "Opções de Juntar 50k" }).click();
    await page.getByRole("menuitem", { name: "Editar" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome da meta").fill("Juntar 60k");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("article", { name: "Juntar 60k" })).toBeVisible();

    await page.getByRole("button", { name: "Opções de Juntar 60k" }).click();
    await page.getByRole("menuitem", { name: "Excluir" }).click();
    expect(apiCalls.some((c) => c.method === "DELETE")).toBe(false);
    await dialog.getByRole("button", { name: "Excluir" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("article", { name: "Juntar 60k" })).toHaveCount(0);

    await page.getByRole("button", { name: "Ver como tabela" }).click();
    // A tabela rola por dentro; a página não pode alargar.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.getByRole("button", { name: "Opções de Estudar inglês 80 dias" }).click();
    await page.screenshot({ path: `test-results/tabela-${mobile ? "mobile" : "desktop"}.png` });
    await page.getByRole("menuitem", { name: "Editar" }).click();
    await expect(dialog.getByLabel("Nome da meta")).toHaveValue("Estudar inglês 80 dias");
  });

  test("painel completo sem rolagem horizontal em celular, tablet e desktop", async ({ authedPage: page }) => {
    for (const width of [360, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/metas");
      for (const name of ["Hoje", "Timer de estudo", "Revisão da semana", "Constância"]) await expect(page.getByRole("region", { name })).toBeVisible();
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

      await page.goto("/metas/obj-3");
      await expect(page.getByRole("heading", { name: "Estudar inglês 80 dias" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await page.screenshot({ path: `test-results/meta-${width}.png`, fullPage: true });
    }
  });
});
