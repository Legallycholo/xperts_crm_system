import { dataThrough } from "@/lib/data/compute";
import { getDataset } from "@/lib/data/load";

/** "Sample data through Dec 10, 2026" or "Data through ..."; shared per request with the page's own dataset read. */
export async function DataStatus() {
  const ds = await getDataset();
  return (
    <>
      {ds.isSample ? "Sample data" : "Data"} through {dataThrough(ds)}
    </>
  );
}
