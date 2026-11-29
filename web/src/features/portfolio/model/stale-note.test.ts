import { describe, expect, it } from "vitest";

import { catalogEn } from "@/i18n/catalog.en";
import { catalogPtBR } from "@/i18n/catalog.pt-BR";
import type { TFunction } from "@/i18n/i18n-provider";

import { staleNote } from "@/features/portfolio/model/stale-note";

const t: TFunction = (key, params) =>
  catalogEn[key].replace(/\{(\w+)\}/gu, (_, name: string) =>
    String(params?.[name]),
  );

const tPtBR: TFunction = (key, params) =>
  catalogPtBR[key].replace(/\{(\w+)\}/gu, (_, name: string) =>
    String(params?.[name]),
  );

function stale(instrument: string) {
  return { instrument, valued_on: "2026-02-10", priced_on: "2026-01-06" };
}

describe("staleNote", () => {
  it("RR7: is absent without an old price", () => {
    expect(staleNote([], t, "en")).toBeUndefined();
  });

  it("RR7: names one asset", () => {
    expect(staleNote([stale("MXRF11")], t, "en")).toBe(
      "Approximate return: the quote of MXRF11 was more than 7 days old on some date of the period.",
    );
  });

  it("RR7: names several assets as a list, in Portuguese", () => {
    expect(
      staleNote(
        [stale("HGLG11"), stale("MXRF11"), stale("PETR4")],
        tPtBR,
        "pt-BR",
      ),
    ).toBe(
      "Rendimento aproximado: as cotações de HGLG11, MXRF11 e PETR4 tinham mais de 7 dias em alguma data do período.",
    );
  });
});
