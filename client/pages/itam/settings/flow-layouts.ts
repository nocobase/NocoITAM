import { useEffect, useState } from 'react';

import type { FlowDiagramLayouts } from '#components/flow-layout';

/**
 * The flowcharts of 设置 → 流程, laid out ahead of time, one file per
 * language (2026-12-19). The five lifecycles are declared in source and
 * their labels come from the locale files, so every chart the page draws is
 * known before it opens. Laying them out in the browser downloaded ELK's
 * 1.6 MB worker on every visit; now the page reads the language's file, a
 * few kilobytes, and ELK loads only for a chart the file does not hold —
 * a label changed since the files were last generated.
 *
 * `tests/components/flow-layouts.test.tsx` renders every chart in every
 * language, lays each out with ELK and compares the result with these
 * files; `pnpm exec vitest run tests/components/flow-layouts.test.tsx -u`
 * writes them again after a lifecycle or one of its labels changes.
 */
const files = import.meta.glob<FlowDiagramLayouts>('./flow-layouts/*.json', {
  import: 'default',
});

const loaded = new Map<string, Promise<FlowDiagramLayouts>>();

/** The language's layouts; none when it has no file or the file fails to load. */
export function loadFlowLayouts(language: string): Promise<FlowDiagramLayouts> {
  let layouts = loaded.get(language);
  if (!layouts) {
    const file = files[`./flow-layouts/${language}.json`];
    layouts = file
      ? file().catch(() => {
          // A failed download is tried again next time the page opens.
          loaded.delete(language);
          return {};
        })
      : Promise.resolve({});
    loaded.set(language, layouts);
  }
  return layouts;
}

/** The language's layouts, undefined while they load. */
export function useFlowLayouts(
  language: string,
): FlowDiagramLayouts | undefined {
  const [state, setState] = useState<{
    language: string;
    layouts: FlowDiagramLayouts;
  }>();
  useEffect(() => {
    let active = true;
    void loadFlowLayouts(language).then((layouts) => {
      if (active) setState({ language, layouts });
    });
    return () => {
      active = false;
    };
  }, [language]);
  return state?.language === language ? state.layouts : undefined;
}
