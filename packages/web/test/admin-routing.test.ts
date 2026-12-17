import { describe, it, expect } from "bun:test";
import { matchRoute, routePath, ROUTE_ROLE, type Route } from "../src/areas/admin/routing.js";

describe("the admin area's data list routes", () => {
  it("matches the overview and the detail path", () => {
    expect(matchRoute("/data-lists")).toEqual({ name: "dataLists" });
    expect(matchRoute("/data-lists/cost_centres")).toEqual({ name: "dataList", listKey: "cost_centres" });
  });

  it("decodes a list key carrying a reserved character", () => {
    expect(matchRoute("/data-lists/cost%20centres")).toEqual({ name: "dataList", listKey: "cost centres" });
  });

  it("round-trips both routes", () => {
    const routes: Route[] = [{ name: "dataLists" }, { name: "dataList", listKey: "cost centres" }];
    for (const route of routes) expect(matchRoute(routePath(route))).toEqual(route);
  });

  it("leaves a deeper path on the instances fallback rather than half-matching", () => {
    expect(matchRoute("/data-lists/a/b")).toEqual({ name: "instances" });
  });
});

describe("the admin area's groups route", () => {
  it("parses the processId query parameter out of the path string", () => {
    expect(matchRoute("/groups?processId=proc_123")).toEqual({ name: "groups", processId: "proc_123" });
  });

  it("matches the bare path with no filter", () => {
    expect(matchRoute("/groups")).toEqual({ name: "groups" });
  });

  it("round-trips both the filtered and unfiltered route", () => {
    const routes: Route[] = [{ name: "groups" }, { name: "groups", processId: "proc_123" }];
    for (const route of routes) expect(matchRoute(routePath(route))).toEqual(route);
  });
});

describe("the admin area's per-screen role gate", () => {
  const ROUTES: Route[] = [
    { name: "instances" },
    { name: "instance", instanceId: "inst_1" },
    { name: "outbox" },
    { name: "timers" },
    { name: "users" },
    { name: "migrations" },
    { name: "groups" },
    { name: "dataLists" },
    { name: "dataList", listKey: "cost_centres" },
    { name: "uiStrings" },
  ];

  it("names a role for every route, so no screen renders ungated", () => {
    for (const route of ROUTES) expect(ROUTE_ROLE[route.name]).toBeTruthy();
    expect(Object.keys(ROUTE_ROLE).sort()).toEqual(ROUTES.map((r) => r.name).sort());
  });

  it("keeps the operations screens behind system:admin", () => {
    const operations = ["instances", "instance", "outbox", "timers", "users", "migrations", "groups"] as const;
    for (const name of operations) expect(ROUTE_ROLE[name]).toBe("system:admin");
  });

  it("puts the data list screens behind system:datalists, not system:admin", () => {
    // The maintainers of a value list must not need the power to cancel instances.
    expect(ROUTE_ROLE.dataLists).toBe("system:datalists");
    expect(ROUTE_ROLE.dataList).toBe("system:datalists");
  });

  it("shows a maintainer their screens and no operations screen", () => {
    const roles = ["system:datalists"];
    const reachable = ROUTES.filter((r) => roles.includes(ROUTE_ROLE[r.name])).map((r) => r.name);
    expect(reachable).toEqual(["dataLists", "dataList"]);
  });

  it("shows an operator the operations screens and no data list screen", () => {
    const roles = ["system:admin"];
    const reachable = ROUTES.filter((r) => roles.includes(ROUTE_ROLE[r.name])).map((r) => r.name);
    expect(reachable).toEqual([
      "instances",
      "instance",
      "outbox",
      "timers",
      "users",
      "migrations",
      "groups",
      "uiStrings",
    ]);
  });
});

describe("the admin area's malformed address", () => {
  it("falls back to the instances list on a malformed escape", () => {
    expect(matchRoute("/instances/%E0%A4%A")).toEqual({ name: "instances" });
  });

  it("still decodes a valid escape", () => {
    expect(matchRoute("/instances/inst%201")).toEqual({ name: "instance", instanceId: "inst 1" });
  });
});

describe("the admin area's Users views", () => {
  it("maps /users to Accounts and /users/password-policy to the policy view", () => {
    expect(matchRoute("/users")).toEqual({ name: "users" });
    expect(matchRoute("/users/password-policy")).toEqual({ name: "users", view: "passwordPolicy" });
  });

  it("round-trips both views", () => {
    const routes: Route[] = [{ name: "users" }, { name: "users", view: "passwordPolicy" }];
    for (const route of routes) expect(matchRoute(routePath(route))).toEqual(route);
    expect(routePath({ name: "users", view: "passwordPolicy" })).toBe("/users/password-policy");
    expect(routePath({ name: "users" })).toBe("/users");
  });

  it("falls back to the instances list for an unknown view", () => {
    expect(matchRoute("/users/other")).toEqual({ name: "instances" });
  });
});
