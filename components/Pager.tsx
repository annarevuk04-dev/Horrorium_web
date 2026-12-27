import Form from "next/form";
import Link from "next/link";
import { formatNumber } from "@/lib/labels";

/** Перша, остання й сусідні сторінки. null: пропуск, на його місці три крапки. */
function visiblePages(page: number, pages: number) {
  // Біля країв вікно зсуваємо, щоб номерів завжди було порівну
  const middle = Math.min(Math.max(page, 3), pages - 2);
  const shown = [1, middle - 1, middle, middle + 1, pages].filter((n, i, all) => n >= 1 && n <= pages && all.indexOf(n) === i);
  return shown.flatMap((n, i) => {
    const gap = n - (shown[i - 1] ?? 0);
    return gap === 2 ? [n - 1, n] : gap > 2 ? [null, n] : [n];
  });
}

/** Сторінки архіву. hrefFor зберігає в адресі чинні фільтри. */
export function Pager({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (page: number) => string }) {
  const numbers = visiblePages(page, pages);
  const link = (n: number) => `${hrefFor(n)}#films`; // відкриваємо одразу список фільмів, а не верх сторінки
  const filters = [...new URLSearchParams(hrefFor(1).split("?")[1])];
  return (
    <nav className="pager" aria-label="Сторінки">
      {page > 1 && <Link className="button" href={link(page - 1)}>Назад</Link>}
      <ul>
        {numbers.map((n, i) => (
          <li key={n ?? `gap-${i}`}>
            {n ? (
              <Link href={link(n)} aria-label={`Сторінка ${n}`} aria-current={n === page ? "page" : undefined}>{formatNumber(n)}</Link>
            ) : "…"}
          </li>
        ))}
      </ul>
      {page < pages && <Link className="button primary" href={link(page + 1)}>Далі</Link>}
      {numbers.includes(null) && (
        <Form key={page} action="/#films" className="pager-jump">
          {filters.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          <label htmlFor="page">До сторінки</label>
          <input id="page" type="number" name="page" min={1} max={pages} required />
          <button type="submit" className="button">Перейти</button>
        </Form>
      )}
    </nav>
  );
}
