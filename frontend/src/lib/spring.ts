/** Mola sem quique: arranca e para devagar, igual em qualquer taxa de quadros. */
export function spring(settle: number) {
  const omega = 2 / settle;
  let speed = 0;
  return (from: number, to: number, dt: number) => {
    const x = omega * dt;
    const fade = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const gap = from - to;
    const push = (speed + omega * gap) * dt;
    speed = (speed - omega * push) * fade;
    return to + (gap + push) * fade;
  };
}
