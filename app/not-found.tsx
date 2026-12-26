import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty">
      <h1>Цієї касети немає на полиці</h1>
      <p>Можливо, адреса з помилкою або в фільму ще немає рейтингу на IMDb.</p>
      <Link href="/" className="button primary">До архіву</Link>
    </div>
  );
}
