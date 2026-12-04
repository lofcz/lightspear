import React, { useCallback, useEffect, useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import TypesafeI18n from "./i18n/i18n-react";
import { resolveInitialLocale, type Locales } from "./i18n/locale";
import { LightspearWorkbench } from "./ui/LightspearWorkbench";

const STORAGE_KEY = "lightspear:locale";
const engineBaseUrl = new URL("./engine/webSimple", document.baseURI).href;

export function App() {
  const [locale, setLocale] = useState<Locales>(() => resolveInitialLocale());

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const handleLocaleChange = useCallback((nextLocale: Locales) => {
    setLocale(nextLocale);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLocale);
    } catch {
      // Ignore storage access errors in restricted/sandboxed contexts
    }
  }, []);

  return (
    <TypesafeI18n locale={locale}>
      <Tooltip.Provider delayDuration={250}>
        <LightspearWorkbench
          assetBaseUrl={engineBaseUrl}
          locale={locale}
          onLocaleChange={handleLocaleChange}
        />
      </Tooltip.Provider>
    </TypesafeI18n>
  );
}
