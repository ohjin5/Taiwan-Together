import type { Entry } from "./alpha";
export type Receipt = {
  id: string;
  rid: string;
  sender: string;
  recipient: string;
  amount: number;
  created: string;
};
export type Group = {
  votes: { rid: string; sid: string; voter: string }[];
  receipts: Receipt[];
  notes: {
    id: string;
    rid: string;
    tab: number;
    seen: boolean;
    created: string;
    body: string;
  }[];
};
function decimal(n: number) {
  const [v, e] = String(n).split("e");
  return [
    BigInt(v.replace(".", "")),
    BigInt((v.split(".")[1]?.length || 0) - Number(e || 0)),
  ];
}
export function krw(e: Entry) {
  if (!Number.isFinite(e.amount) || !Number.isFinite(e.rate)) return 0;
  const [a, x] = decimal(e.amount!),
    [b, y] = decimal(e.rate!),
    d = x + y;
  if (d <= 0) return Number(a * b * 10n ** -d);
  const unit = 10n ** d;
  return Number((a * b + unit / 2n) / unit);
}
export function settle(ids: string[], rows: Entry[], receipts: Receipt[]) {
  const net = new Map(ids.map((id) => [id, 0]));
  function add(id: string, n: number) {
    net.set(id, (net.get(id) || 0) + n);
  }
  let unresolved = 0;
  for (const e of rows) {
    const people = e.split,
      amount = krw(e);
    if (!e.payer || !Array.isArray(people) || !people.length || amount <= 0) {
      unresolved++;
      continue;
    }
    add(e.payer, amount);
    people.forEach((id, i) =>
      add(
        id,
        -(
          e.shares?.[i] ??
          Math.floor(amount / people.length) +
            Number(i < amount % people.length)
        ),
      ),
    );
  }
  for (const r of receipts) {
    add(r.sender, r.amount);
    add(r.recipient, -r.amount);
  }
  const side = (s: number) =>
    Array.from(net, ([id, n]) => ({ id, left: n * s }))
      .filter((r) => r.left > 0)
      .sort((a, b) => b.left - a.left);
  const debt = side(-1),
    credit = side(1),
    transfers = [];
  for (const a of debt)
    for (const b of credit) {
      const amount = Math.min(a.left, b.left);
      if (amount > 0) {
        transfers.push({ sender: a.id, recipient: b.id, amount });
        a.left -= amount;
        b.left -= amount;
      }
    }
  return { net, transfers, unresolved };
}
