import { PageHeading, Paragraph } from "@retrojb/ui";
import { useState } from "react";
import { SidePanel } from "./components/SidePanel";
import { LeonidaMap } from "./map/LeonidaMap";

const App = () => {
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border bg-surface px-4 py-3">
        <PageHeading>GTA VI Tracker</PageHeading>
        <Paragraph>Vice City and the State of Leonida</Paragraph>
      </header>
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <SidePanel adding={adding} onToggleAdding={() => setAdding((a) => !a)} />
        <main className="relative min-h-0 flex-1" aria-label="Map of Leonida">
          <LeonidaMap adding={adding} onAddingDone={() => setAdding(false)} />
        </main>
      </div>
    </div>
  );
};

export default App;
