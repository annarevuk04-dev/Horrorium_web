import type { Metadata } from "next";
import { Lists } from "@/components/Lists";
import { getFilm } from "@/lib/catalog";

export const metadata: Metadata = { title: "Мої списки" };

/**
 * Добірки для того, у кого списки ще порожні. Дібрано вручну: за самими голосами й тегами
 * сюди потрапляють продовження, новинки без відгуків і некомедійні «комедії».
 */
const STARTERS = [
  {
    name: "Їх бачили майже всі",
    about: "Найвідоміші фільми архіву. Почни з них, якщо щось уже знайоме.",
    ids: ["tt1396484", "tt0081505", "tt0078748", "tt5052448", "tt0073195", "tt0054215"],
  },
  {
    name: "Страшно, але весело",
    about: "Комедійні жахи: добрий вибір, якщо цей жанр для тебе новий.",
    ids: ["tt1156398", "tt0087363", "tt1465522", "tt5308322", "tt3416742", "tt0365748"],
  },
  {
    name: "Мало хто бачив",
    about: "Високий рейтинг, але небагато голосів.",
    ids: ["tt0058430", "tt0058279", "tt8239946", "tt0063633", "tt8173728", "tt0066993"],
  },
];

export default function ListsPage() {
  // Каталог час від часу перезбирається, тож фільм може з нього зникнути: тоді полиця просто коротша.
  const starters = STARTERS.map(({ ids, ...shelf }) => ({ ...shelf, films: ids.flatMap((id) => getFilm(id) ?? []) }));
  return <><h1>Мої списки</h1><Lists starters={starters} /></>;
}
