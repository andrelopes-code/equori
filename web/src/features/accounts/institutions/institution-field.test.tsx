import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { InstitutionField } from "@/features/accounts/institutions/institution-field";
import type { PendingInstitution } from "@/features/accounts/institutions/institution-field";
import { accountRoutes, nubankID } from "@/testing/account-api";
import { fakeApi, json } from "@/testing/fake-api";
import { renderWithProviders } from "@/testing/render-app";
import { findSettledOption } from "@/testing/settled-option";

const label = "Institution";

function Harness({ onPick }: { onPick: (id: string | null) => void }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <InstitutionField
      aria-label={label}
      value={value}
      onChange={(id) => {
        setValue(id);
        onPick(id);
      }}
    />
  );
}

function DeferredHarness({
  onPick,
}: {
  onPick: (id: string | null, pending: PendingInstitution | null) => void;
}) {
  const [value, setValue] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingInstitution | null>(null);
  return (
    <InstitutionField
      aria-label={label}
      deferred
      value={value}
      pending={pending}
      onChange={(id, _name, next) => {
        setValue(id);
        setPending(next ?? null);
        onPick(id, next ?? null);
      }}
    />
  );
}

function recordingPost(bodies: unknown[]) {
  return fakeApi(
    accountRoutes({
      "POST /api/v1/institutions": async (req) => {
        bodies.push(await req.json());
        return json(201, { id: "created" });
      },
    }),
  );
}

async function choose(text: string, option: RegExp) {
  const input = screen.getByRole("combobox", { name: label });
  await userEvent.click(input);
  await userEvent.type(input, text);
  await userEvent.click(await findSettledOption(option));
}

describe("InstitutionField", () => {
  it("offers the owner's institutions and picks one without a request", async () => {
    const sent: string[] = [];
    let picked: string | null = null;
    renderWithProviders(
      <Harness
        onPick={(id) => {
          picked = id;
        }}
      />,
      {
        fetch: fakeApi(
          accountRoutes({
            "POST /api/v1/institutions": () => {
              sent.push("POST");
              return json(201, {});
            },
          }),
        ),
      },
    );
    await choose("Nub", /^Nubank/);
    await waitFor(() => {
      expect(picked).toBe(nubankID);
    });
    expect(sent).toEqual([]);
  });

  it("creates a catalogue institution with its name, COMPE code and ISPB", async () => {
    const bodies: unknown[] = [];
    let picked: string | null = null;
    renderWithProviders(
      <Harness
        onPick={(id) => {
          picked = id;
        }}
      />,
      {
        fetch: fakeApi(
          accountRoutes({
            "POST /api/v1/institutions": async (req) => {
              const body: unknown = await req.json();
              bodies.push(body);
              return json(201, { id: "new-bb", ...(body as object) });
            },
          }),
        ),
      },
    );
    await choose("Banco do Bra", /^Banco do Brasil/);
    await waitFor(() => {
      expect(picked).toBe("new-bb");
    });
    expect(bodies).toEqual([
      {
        name: "Banco do Brasil",
        code: "001",
        identifier: { scheme: "br_ispb", identifier: "00000000" },
      },
    ]);
  });

  it("offers no Brazilian catalogue entry to a profile outside Brazil", async () => {
    renderWithProviders(<Harness onPick={() => undefined} />, {
      fetch: fakeApi(
        accountRoutes({
          "GET /api/v1/me": () =>
            json(200, {
              id: 1,
              email: "a@b.c",
              role: "admin",
              language: "en",
              region: "DE",
            }),
        }),
      ),
    });
    const input = screen.getByRole("combobox", { name: label });
    await userEvent.click(input);
    await userEvent.type(input, "Banco do Bra");
    await screen.findByRole("option", { name: /^Create institution/ });
    expect(
      screen.queryByRole("option", { name: /^Banco do Brasil/ }),
    ).toBeNull();
  });

  it("creates an institution outside the catalogue from what was typed", async () => {
    const bodies: unknown[] = [];
    renderWithProviders(<Harness onPick={() => undefined} />, {
      fetch: fakeApi(
        accountRoutes({
          "POST /api/v1/institutions": async (req) => {
            const body: unknown = await req.json();
            bodies.push(body);
            return json(201, { id: "new-x", ...(body as object) });
          },
        }),
      ),
    });
    await choose("Cooperativa Zeta", /Cooperativa Zeta/);
    await waitFor(() => {
      expect(bodies).toEqual([{ name: "Cooperativa Zeta" }]);
    });
  });

  it("draws a bank's logo on the white plate, not on a tinted avatar", async () => {
    renderWithProviders(<Harness onPick={() => undefined} />, {
      fetch: fakeApi(accountRoutes()),
    });
    const input = screen.getByRole("combobox", { name: label });
    await userEvent.click(input);
    await userEvent.type(input, "Banco do Brasil");
    const option = await screen.findByRole("option", {
      name: /^Banco do Brasil/,
    });
    // Owner review item 14: logos drawn for a white ground vanish on the avatar's dark tint.
    expect(option.querySelector('[data-ui="avatar"]')).toBeNull();
    expect(
      option.querySelector("img")?.closest('[aria-hidden="true"]'),
    ).not.toBeNull();
  });

  it("holds a catalogue institution as pending and creates nothing", async () => {
    const bodies: unknown[] = [];
    let picked: [string | null, PendingInstitution | null] = [null, null];
    renderWithProviders(
      <DeferredHarness
        onPick={(id, pending) => {
          picked = [id, pending];
        }}
      />,
      { fetch: recordingPost(bodies) },
    );
    await choose("Banco do Bra", /^Banco do Brasil/);
    await waitFor(() => {
      expect(picked).toEqual([
        null,
        {
          name: "Banco do Brasil",
          code: "001",
          identifier: { scheme: "br_ispb", identifier: "00000000" },
        },
      ]);
    });
    expect(screen.getByRole("combobox", { name: label })).toHaveValue(
      "Banco do Brasil",
    );
    expect(bodies).toEqual([]);
  });

  it("holds a typed institution as pending and creates nothing", async () => {
    const bodies: unknown[] = [];
    let picked: PendingInstitution | null = null;
    renderWithProviders(
      <DeferredHarness
        onPick={(_id, pending) => {
          picked = pending;
        }}
      />,
      { fetch: recordingPost(bodies) },
    );
    await choose("Cooperativa Zeta", /Cooperativa Zeta/);
    await waitFor(() => {
      expect(picked).toEqual({ name: "Cooperativa Zeta" });
    });
    expect(bodies).toEqual([]);
  });

  it("picks an existing institution without a pending one", async () => {
    let picked: [string | null, PendingInstitution | null] = [null, null];
    renderWithProviders(
      <DeferredHarness
        onPick={(id, pending) => {
          picked = [id, pending];
        }}
      />,
      { fetch: recordingPost([]) },
    );
    await choose("Nub", /^Nubank/);
    await waitFor(() => {
      expect(picked).toEqual([nubankID, null]);
    });
  });
});
