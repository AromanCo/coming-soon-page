import "server-only";

import { cache } from "react";
import { PERFUME_CODE } from "@/lib/perfume/model";
import { readPerfume } from "@/lib/perfume/repository";

/** Read once for the title and the page. A code typed by hand may be lower case. */
export const findPerfume = cache(async (typed: string) => {
  const code = typed.toUpperCase();
  return PERFUME_CODE.test(code) ? readPerfume(code) : null;
});
