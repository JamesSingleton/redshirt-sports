import { CachedFooterServer } from "@/components/footer";
import { CachedCombinedJsonLd } from "@/components/json-ld";
import { CachedNavbarServer } from "@/components/navbar";
import { resolveDynamicFetchOptions } from "@/lib/resolve-dynamic-fetch-options";

export async function DraftAwareNavbar() {
  const options = await resolveDynamicFetchOptions();
  return <CachedNavbarServer {...options} />;
}

export async function DraftAwareFooter() {
  const options = await resolveDynamicFetchOptions();
  return <CachedFooterServer {...options} />;
}

export async function DraftAwareJsonLd() {
  const options = await resolveDynamicFetchOptions();
  return <CachedCombinedJsonLd {...options} />;
}
