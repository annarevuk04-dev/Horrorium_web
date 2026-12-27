import { io } from "next/cache";
import { headers } from "next/headers";
import { auth, getUser } from "@/lib/auth";
import { AccountMenu } from "./AccountMenu";

/** Дізнається на сервері, хто на сайті, і передає це шапці та спискам. */
export async function Account() {
  if (!auth) return <AccountMenu user={null} enabled={false} />;
  const request = await headers();
  // Зʼєднання з базою бере випадкові числа, а під час підготовки сторінки наперед це помилка. Тож чекаємо на справжній запит.
  await io();
  const user = await getUser(request).catch((error: unknown) => {
    console.warn("База акаунтів недоступна:", error instanceof Error ? error.message : error);
    return "unavailable" as const;
  });
  return <AccountMenu user={user} enabled />;
}
