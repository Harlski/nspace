/** `@nspace/i18n` with every language in memory: for the server, and pages that do not wait for one. */
import { addCatalog } from "./catalogs.js";
import es from "./locales/es.js";
import fil from "./locales/fil.js";
import ptBR from "./locales/pt-BR.js";
import tr from "./locales/tr.js";
import vi from "./locales/vi.js";

addCatalog("tr", tr);
addCatalog("pt-BR", ptBR);
addCatalog("vi", vi);
addCatalog("es", es);
addCatalog("fil", fil);

export * from "./index.js";
