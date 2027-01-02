import { beforeEach, expect, test } from "bun:test";
import { createPageAddress } from "../src/loader/page-address.ts";

let hash: string;
let page: ReturnType<typeof createPageAddress>;

beforeEach(() => {
  hash = "#/dashboard";
  page = createPageAddress({
    get hash() {
      return hash;
    },
    open: (wanted) => void (hash = wanted),
    replace: (wanted) => void (hash = wanted),
  });
});

test("a view replaces its own address", () => {
  page.replace("dashboard", "board-1");
  expect(hash).toBe("#/dashboard/board-1");
  expect(page.address.value).toEqual({ plugin: "dashboard", path: "board-1" });
});

test("a view that the user has just left does not replace the address of where the user went", () => {
  // The browser tells about it a little later.
  hash = "#/admin/roles";
  page.replace("dashboard", "board-1");
  expect(hash).toBe("#/admin/roles");
  expect(page.address.value).toEqual({ plugin: "admin", path: "roles" });
  page.read();
  page.replace("admin", "roles/guest");
  expect(hash).toBe("#/admin/roles/guest");
});
