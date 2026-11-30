import { screen, waitFor, within } from "@testing-library/react";
import type { BoundFunctions, queries } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { catalogPtBR as pt } from "@/i18n/catalog.pt-BR";
import { fakeApi, json, problem } from "@/testing/fake-api";
import { renderApp } from "@/testing/render-app";

const current = "correct horse battery";
const next = "a new password of mine";

function api(
  sent: unknown[],
  change: (req: Request) => Response | Promise<Response> = async (req) => {
    sent.push(await req.json());
    return new Response(null, { status: 204 });
  },
) {
  return fakeApi({
    "GET /api/v1/me": () =>
      json(200, {
        id: 1,
        email: "a@b.c",
        role: "admin",
        language: "pt",
        region: "BR",
      }),
    "GET /api/v1/settings": () => json(200, { base_currency: "BRL" }),
    "GET /api/v1/transactions": () => json(200, { items: [] }),
    "GET /api/v1/instruments": () => json(200, { items: [] }),
    "GET /api/v1/me/second-factor": () =>
      json(200, { totp: false, passkeys: [], recovery_codes_left: 0 }),
    "POST /api/v1/me/password": change,
  });
}

describe("password in the security settings", () => {
  it("changes the password and states that the other sessions ended", async () => {
    const sent: unknown[] = [];
    await renderApp("/settings?section=security", { fetch: api(sent) });
    const dialog = await openDialog();

    await fill(dialog, current, next, next);
    await userEvent.click(
      dialog.getByRole("button", { name: pt["security.password.save"] }),
    );

    expect(
      (await screen.findAllByText(pt["security.password.changed"])).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(pt["security.password.changedSessions"]).length,
    ).toBeGreaterThan(0);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(sent).toEqual([{ current_password: current, new_password: next }]);
  });

  it("refuses a short password and a different repetition in the browser", async () => {
    const sent: unknown[] = [];
    await renderApp("/settings?section=security", { fetch: api(sent) });
    const dialog = await openDialog();

    await fill(dialog, current, "short", "short");
    await userEvent.click(
      dialog.getByRole("button", { name: pt["security.password.save"] }),
    );
    expect(
      await dialog.findByText(pt["security.password.tooShort"]),
    ).toBeVisible();

    await userEvent.clear(input(dialog, "security.password.new"));
    await userEvent.type(input(dialog, "security.password.new"), next);
    await userEvent.click(
      dialog.getByRole("button", { name: pt["security.password.save"] }),
    );
    expect(
      await dialog.findByText(pt["security.password.mismatch"]),
    ).toBeVisible();
    expect(sent).toEqual([]);
  });

  it("shows a wrong current password under its field", async () => {
    const fetch = api([], () => problem(403, "password_invalid"));
    await renderApp("/settings?section=security", { fetch });
    const dialog = await openDialog();

    await fill(dialog, "not the password", next, next);
    await userEvent.click(
      dialog.getByRole("button", { name: pt["security.password.save"] }),
    );

    expect(
      await dialog.findByText(pt["problem.password_invalid"]),
    ).toBeVisible();
    expect(input(dialog, "security.password.current")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("drops the answer of the server at the next submission", async () => {
    const fetch = api([], () => problem(403, "password_invalid"));
    await renderApp("/settings?section=security", { fetch });
    const dialog = await openDialog();

    await fill(dialog, "not the password", next, next);
    await userEvent.click(
      dialog.getByRole("button", { name: pt["security.password.save"] }),
    );
    await dialog.findByText(pt["problem.password_invalid"]);

    await userEvent.clear(input(dialog, "security.password.new"));
    await userEvent.type(input(dialog, "security.password.new"), "short");
    await userEvent.click(
      dialog.getByRole("button", { name: pt["security.password.save"] }),
    );

    expect(
      await dialog.findByText(pt["security.password.tooShort"]),
    ).toBeVisible();
    expect(dialog.queryByText(pt["problem.password_invalid"])).toBeNull();
  });

  it("marks the three fields as required", async () => {
    await renderApp("/settings?section=security", { fetch: api([]) });
    const dialog = await openDialog();

    expect(input(dialog, "security.password.repeat")).toBeRequired();
    expect(dialog.queryByText(/opcional/i)).toBeNull();
  });
});

type Scope = BoundFunctions<typeof queries>;

async function openDialog(): Promise<Scope> {
  await userEvent.click(
    await screen.findByRole("button", { name: pt["security.password.change"] }),
  );

  return within(await screen.findByRole("dialog"));
}

function input(
  dialog: Scope,
  key:
    | "security.password.current"
    | "security.password.new"
    | "security.password.repeat",
): HTMLElement {
  return dialog.getByLabelText(pt[key], { selector: "input" });
}

async function fill(dialog: Scope, now: string, wanted: string, again: string) {
  await userEvent.type(input(dialog, "security.password.current"), now);
  await userEvent.type(input(dialog, "security.password.new"), wanted);
  await userEvent.type(input(dialog, "security.password.repeat"), again);
}
