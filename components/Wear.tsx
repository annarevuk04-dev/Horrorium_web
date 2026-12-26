/** Число 0..1 з цілих, щоб сервер і будь-який браузер порахували однаково. */
const pick = (seed: number, i: number) => (((seed % 9973) + 1) * (i * 31 + 17)) % 101 / 101;

/** Потертості картонної коробки: сколи на кутах і краях та кілька подряпин. У кожного фільму свої, але завжди ті самі. */
export function Wear({ seed }: { seed: number }) {
  const at = (i: number, from: number, to: number) => (from + pick(seed, i) * (to - from)).toFixed(1);
  return (
    <svg className="wear" viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0 0h${at(1, 2.5, 5)}l-1.2.7-1.3.5-.8 1.4-.7 1z`} />
      <path d={`M100 0v${at(2, 3, 6)}l-.8-1.3-.8-1.5-1.8-1-1.4-1.2z`} />
      <path d={`M100 150v-${at(3, 4, 8)}l-1 1.8-.7 1.8-2 1.4-2.6 1z`} />
      <path d={`M0 150v-${at(4, 2, 5)}l1 1.5 1.3 1 1.6.8z`} />
      <path d={`M0 ${at(5, 30, 60)}l1.3 2-.6 4 .8 5-1.5 3z`} />
      <path d={`M100 ${at(6, 85, 120)}l-1.2 3 .5 4-1 4 1.7 3z`} />
      <path d={`M${at(7, 25, 70)} 0l3 .9 5-.4 4 .5 3-1z`} />
      <path className="scratch" d={`M${at(8, 10, 40)} ${at(9, 100, 130)}l${at(10, 8, 22)}-${at(11, 4, 14)}`} />
      <path className="scratch" d={`M${at(12, 60, 80)} ${at(13, 20, 50)}l${at(14, 6, 14)} ${at(15, 8, 20)}`} />
    </svg>
  );
}
