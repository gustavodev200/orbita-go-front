import { describe, expect, it } from "vitest";

import { toLink } from "@/features/objectives/list-items";

describe("toLink", () => {
  it("completa o endereço sem https://", () => {
    expect(toLink("test.com")).toBe("https://test.com/");
    expect(toLink(" www.test.com/a?b=1 ")).toBe("https://www.test.com/a?b=1");
    expect(toLink("http://test.com:8080/x")).toBe("http://test.com:8080/x");
  });

  it("recusa o que não é endereço de site", () => {
    for (const bad of ["teste", "isso não é link", "javascript:alert(1)", "javascript://x.com/%0aalert(1)", "file:///c:/x", "mailto:a@b.com"]) expect(toLink(bad)).toBe("");
  });
});
