"use client";
import { setHideSeen, useLibrary } from "@/lib/library";

export function HideSeen() {
  const library = useLibrary();
  return (
    <label className="check">
      <input type="checkbox" checked={library?.hideSeen ?? false} onChange={(e) => setHideSeen(e.target.checked)} />
      Сховати переглянуті
    </label>
  );
}
