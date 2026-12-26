import type { Metadata } from "next";
import { Lists } from "@/components/Lists";

export const metadata: Metadata = { title: "Мої списки" };

export default function ListsPage() {
  return <><h1>Мої списки</h1><Lists /></>;
}
