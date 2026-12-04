import { useQueries, useQuery } from "@tanstack/react-query";

import { useApi } from "@/api/api-context";
import type { components } from "@/api/schema.gen";
import { logoIndexQuery, logoOf } from "@/features/accounts";
import { institutionsQuery } from "@/features/setup";
import { loadLogoTraits } from "@/ui/card-face/use-logo-traits";

type Account = components["schemas"]["Account"];

// Whether the reads that set the colour of these accounts' faces have settled: their
// institutions, the logo index and the traits of each logo. A screen that animates the faces
// on arrival waits for it, so no face changes colour while it moves. A failed read settles.
export function useFacesReady(accounts: Account[]): boolean {
  const api = useApi();
  const institutions = useQuery(institutionsQuery(api));
  const logos = useQuery(logoIndexQuery);

  const urls = accounts.flatMap((account) => {
    const institution = institutions.data?.find(
      (i) => i.id === account.institution_id,
    );
    const logo = logoOf(institution?.identifier, logos.data);

    return logo === undefined ? [] : [logo];
  });
  const traits = useQueries({
    queries: urls.map((url) => ({
      queryKey: ["logo-traits", url],
      queryFn: async () => (await loadLogoTraits(url)) ?? null,
      staleTime: Infinity,
    })),
  });

  return (
    !institutions.isPending &&
    !logos.isPending &&
    traits.every((query) => !query.isPending)
  );
}
