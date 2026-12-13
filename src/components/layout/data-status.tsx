import { dataThrough } from "@/lib/data/compute";
import { getDataset } from "@/lib/data/load";

/** "Sample data through Dec 10, 2026" or "Data through ..."; shared per request with the page's own dataset read. */
export async function DataStatus() {
  const ds = await getDataset();
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={ds.isSample ? "size-2 rounded-full bg-amber-500" : "live-dot size-2 rounded-full bg-emerald-500"} />
      {ds.isSample ? "Sample data" : "Data"} through {dataThrough(ds)}
    </span>
  );
}
